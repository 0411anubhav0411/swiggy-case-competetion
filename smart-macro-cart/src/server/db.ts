import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { type MenuItemNutrition,type UserGoal,type DailyLog,defaultGoal,calculateRemaining } from '../shared/models';
export const openDb=(filename=process.env.DB_PATH??resolve('data/macro-cart.sqlite'))=>{
  const db=new DatabaseSync(filename);
  db.exec(readFileSync(resolve('data/schema.sql'),'utf8'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
  return db;
};
export class Repository {
  constructor(public db:DatabaseSync){}
  upsertMenu(items:MenuItemNutrition[]){
    const stmt=this.db.prepare('INSERT INTO menu_item_nutrition VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET restaurant_id=excluded.restaurant_id,active=excluded.active,restaurant_active=excluded.restaurant_active,confidence=excluded.confidence,source=excluded.source,updated_at=excluded.updated_at,payload_json=excluded.payload_json');
    this.db.exec('BEGIN');
    try{
      // Full batch snapshot: removed/unscorable entries must not linger as available.
      this.db.exec('DELETE FROM menu_item_nutrition');
      for(const i of items)stmt.run(i.id,i.restaurantId,+i.active,+i.restaurantActive,i.confidence,i.source,i.updatedAt,JSON.stringify(i));this.db.exec('COMMIT');}
    catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  getMenu():MenuItemNutrition[]{return this.db.prepare('SELECT payload_json FROM menu_item_nutrition').all().map(r=>JSON.parse(String(r.payload_json)));}
  getGoal(userId:string):UserGoal{
    const r=this.db.prepare('SELECT * FROM user_goal WHERE user_id=?').get(userId);
    return r?{userId,targets:JSON.parse(String(r.targets_json)),allocation:JSON.parse(String(r.allocation_json))}:defaultGoal(userId);
  }
  putGoal(g:UserGoal){this.db.prepare('INSERT INTO user_goal VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET targets_json=excluded.targets_json,allocation_json=excluded.allocation_json').run(g.userId,JSON.stringify(g.targets),JSON.stringify(g.allocation));return g;}
  batchLogs(logs:DailyLog[]){
    const stmt=this.db.prepare('INSERT INTO daily_log VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET log_date=excluded.log_date,meal=excluded.meal,name=excluded.name,nutrients_json=excluded.nutrients_json,source=excluded.source');
    this.db.exec('BEGIN');
    try{for(const l of logs)stmt.run(l.userId,l.id,l.date,l.meal,l.name,JSON.stringify(l.nutrients),l.source);this.db.exec('COMMIT');}
    catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  getLogs(userId:string,date:string):DailyLog[]{return this.db.prepare('SELECT * FROM daily_log WHERE user_id=? AND log_date=? ORDER BY rowid').all(userId,date).map(r=>({id:String(r.id),userId,date,meal:r.meal as DailyLog['meal'],name:String(r.name),nutrients:JSON.parse(String(r.nutrients_json)),source:r.source as DailyLog['source']}));}
  remaining(userId:string,date:string){return calculateRemaining(this.getGoal(userId),this.getLogs(userId,date));}
  telemetry(event:string,payload:Record<string,unknown>){this.db.prepare('INSERT INTO telemetry(event,created_at,payload_json) VALUES(?,?,?)').run(event,new Date().toISOString(),JSON.stringify(payload));}
}
