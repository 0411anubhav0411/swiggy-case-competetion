import { readFileSync } from 'node:fs';
import { openDb,Repository } from '../server/db';
import { buildNutrition, MockNutritionProvider,type RawMenu } from './provider';
const raw=JSON.parse(readFileSync('data/sample-menu.json','utf8')) as RawMenu[];
const items=await buildNutrition(raw,new MockNutritionProvider());
const db=openDb();new Repository(db).upsertMenu(items);db.close();
console.log(`Ingested ${items.length}/${raw.length} menu items into local SQLite. No external API calls.`);
