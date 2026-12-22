import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const folder=mkdtempSync(join(tmpdir(),'macro-api-test-'));
const env={...process.env,DB_PATH:join(folder,'test.sqlite'),PORT:'39147'};
const setup=spawnSync(process.execPath,['--import','tsx','src/offline/ingest.ts'],{env,stdio:'inherit'});
if(setup.status!==0)process.exit(1);
const child=spawn(process.execPath,['--import','tsx','src/server/index.ts'],{env,stdio:'inherit'});
const base='http://127.0.0.1:39147/api';
async function call(path,method='GET',body,status=200){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 assert.equal(r.status,status);return r.json();
}
try{
 let health;for(let i=0;i<40;i++){try{health=await call('/health');break;}catch{await new Promise(r=>setTimeout(r,100));}}
 assert.equal(health?.menuItems,18);
 const date='2026-12-22',userId='smoke';
 const day=await call('/goals/remaining?userId='+userId+'&date='+date);
 assert.equal(day.remaining.kcal,2200);
 await call('/goals','PUT',{...day.goal,targets:{kcal:2100,protein:100,carbs:250,fat:70,fiber:30}});
 const log={id:'idempotent',userId,date,meal:'Breakfast',name:'Demo breakfast',nutrients:{kcal:400,protein:15,carbs:50,fat:10,fiber:5},source:'manual'};
 await call('/logs/batch','POST',{logs:[log]});await call('/logs/batch','POST',{logs:[log]});
 const updated=await call('/goals/remaining?userId='+userId+'&date='+date);
 assert.equal(updated.remaining.kcal,1700);assert.equal(updated.logs.length,1);
 const q={userId,date,meal:'Lunch',scope:'daily',mode:'single',diets:['Veg'],excludeAllergens:['milk'],exactOnly:false,cart:[]};
 const scored=await call('/recommendations/score','POST',q);
 assert.ok(scored.items.length);assert.ok(scored.items.every(i=>i.item.veg&&!i.item.allergens.includes('milk')&&i.bounds.max.kcal<=1700));
 const draft={...log,id:'draft',nutrients:{...log.nutrients,kcal:100}};
 const withDraft=await call('/recommendations/score','POST',{...q,pendingLogs:[draft]});
 assert.equal(withDraft.remaining.kcal,1600);
 assert.equal((await call('/goals/remaining?userId='+userId+'&date='+date)).remaining.kcal,1700);
 await call('/recommendations/score','POST',{...q,cart:[{itemId:'poha',modifierIds:['not-valid'],quantity:1}]},400);
 await call('/logs/batch','POST',{logs:[{...log,nutrients:{...log.nutrients,kcal:-1}}]},400);
 await call('/telemetry','POST',{event:'cart_logged'},202);
 console.log('API smoke test passed: health, goals, batch idempotency, draft preview, recommendation filtering, validation, telemetry.');
}finally{child.kill();await new Promise(r=>child.once('exit',r));rmSync(folder,{recursive:true,force:true});}
