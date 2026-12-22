import { createServer,type IncomingMessage,type ServerResponse } from 'node:http';
import { existsSync,readFileSync,statSync } from 'node:fs';
import { resolve,extname,sep } from 'node:path';
import { z,ZodError } from 'zod';
import { Repository,openDb } from './db';
import { cachedLookup,TtlCache } from './cache';
import { scoreMenu } from '../shared/scoring';
import { calculateRemaining,type MenuItemNutrition } from '../shared/models';
import { date,goalSchema,logSchema,querySchema,userId } from './validation';
const repo=new Repository(openDb());
const cache=new TtlCache<MenuItemNutrition[]>();
const loadMenu=()=>cachedLookup(cache,'menu:v1',30_000,()=>repo.getMenu());
const send=(res:ServerResponse,status:number,data:unknown)=>{
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));
};
async function body(req:IncomingMessage){
 let raw='';for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>150_000)throw new Error('Request too large');}
 try{return JSON.parse(raw);}catch{throw new Error('Invalid JSON');}
}
const point=z.object({userId,date});
const types:Record<string,string>={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const dist=resolve('dist');
const server=createServer(async(req,res)=>{
 const url=new URL(req.url??'/','http://localhost');
 try{
  if(url.pathname==='/api/health'&&req.method==='GET'){return send(res,200,{ok:true,menuItems:loadMenu().length});}
  if(url.pathname==='/api/goals/remaining'&&req.method==='GET'){
   const q=point.parse({userId:url.searchParams.get('userId'),date:url.searchParams.get('date')});return send(res,200,repo.remaining(q.userId,q.date));
  }
  if(url.pathname==='/api/goals'&&req.method==='PUT'){return send(res,200,repo.putGoal(goalSchema.parse(await body(req))));}
  if(url.pathname==='/api/logs/batch'&&req.method==='POST'){
   const q=z.object({logs:z.array(logSchema).min(1).max(100)}).parse(await body(req));repo.batchLogs(q.logs);return send(res,200,{persisted:q.logs.length});
  }
  if(url.pathname==='/api/menu'&&req.method==='GET'){return send(res,200,loadMenu());}
  if(url.pathname==='/api/recommendations/score'&&req.method==='POST'){
   const q=querySchema.parse(await body(req));
   const persisted=repo.getLogs(q.userId,q.date);
   const merged=new Map(persisted.map(l=>[l.id,l]));
   for(const l of q.pendingLogs??[]){if(l.userId!==q.userId||l.date!==q.date)throw new Error('Pending log belongs to another user/date');merged.set(l.id,l);}
   const day=calculateRemaining(repo.getGoal(q.userId),[...merged.values()]);
   const result=scoreMenu(loadMenu(),day,q);
   return send(res,200,result);
  }
  if(url.pathname==='/api/telemetry'&&req.method==='POST'){
   const event=z.object({event:z.enum(['macro_cart_open','recommendation_viewed','dish_added','swap_applied','completion_added','manual_log_saved','goal_saved','cart_logged','no_match']),mode:z.enum(['single','swap','completion']).optional(),count:z.number().int().min(0).max(100).optional()}).parse(await body(req));
   // No user identifier, goals, allergens, measurements, search terms or nutrition logs.
   repo.telemetry(event.event,{mode:event.mode,count:event.count});return send(res,202,{accepted:true});
  }
  if(url.pathname.startsWith('/api/'))return send(res,404,{error:'Unknown endpoint'});
  if(req.method==='GET'&&existsSync(dist)){
   const file=resolve(dist,'.'+decodeURIComponent(url.pathname));
   const target=(file.startsWith(dist+sep)&&existsSync(file)&&statSync(file).isFile())?file:resolve(dist,'index.html');
   res.writeHead(200,{'Content-Type':types[extname(target)]??'application/octet-stream','X-Content-Type-Options':'nosniff'});return res.end(readFileSync(target));
  }
  send(res,404,{error:'Run npm run dev or npm run build first.'});
 }catch(e){
  if(e instanceof ZodError)return send(res,400,{error:'Invalid request',details:e.issues.map(i=>i.path.join('.')+': '+i.message)});
  const message=e instanceof Error?e.message:'Unexpected error';
  if(/Invalid|Cart contains|Pending log|Request too large/.test(message))return send(res,400,{error:message});
  console.error('API failure',e);return send(res,503,{error:'Local data unavailable. Please retry.'});
 }
});
const port=Number(process.env.PORT??3001);
server.listen(port,process.env.HOST??'127.0.0.1',()=>console.log(`Smart Macro Cart API: http://127.0.0.1:${port} (${loadMenu().length} menu rows)`));
