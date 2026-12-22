import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type MenuItemNutrition,type Macros,type RecommendationQuery,type DailyLog,calculateRemaining,defaultGoal } from '../src/shared/models';
import { scoreMenu,macroScore,cartTotals,variant } from '../src/shared/scoring';
import { MockNutritionProvider,buildNutrition,type RawMenu } from '../src/offline/provider';
import { TtlCache,cachedLookup } from '../src/server/cache';
import { openDb,Repository } from '../src/server/db';
import { readFileSync } from 'node:fs';
const target:Macros={kcal:600,protein:40,carbs:55,fat:18,fiber:8};
const goal={...defaultGoal('u'),targets:target};
const day=calculateRemaining(goal,[]);
const q:RecommendationQuery={userId:'u',date:'2026-12-22',meal:'Lunch',scope:'daily',diets:[],excludeAllergens:[],exactOnly:false,mode:'single',cart:[]};
const item=(id:string,nums:Macros,extra:Partial<MenuItemNutrition>={}):MenuItemNutrition=>({
 id,restaurantId:'r',restaurant:'Mock kitchen',name:id,description:'test',active:true,restaurantActive:true,veg:true,jain:true,allergens:[],allergensKnown:true,price:100,serving:'1',nutrients:nums,bounds:{min:nums,max:nums},confidence:'exact',source:'fixture',updatedAt:'2026-12-22',modifiers:[],category:'test',...extra
});
const under=item('under',{kcal:450,protein:25,carbs:40,fat:12,fiber:5});
const exact=item('exact',target);
test('under-target dish is eligible; exact macro fit ranks first',()=>{
 const r=scoreMenu([under,exact],day,q);assert.equal(r.items.length,2);assert.equal(r.items[0].item.id,'exact');assert.equal(macroScore(target,target),100);
 assert.ok(r.items[1].score<100);
});
test('over-budget item and estimated upper-bound overage excluded',()=>{
 const high=item('high',{...target,kcal:601});
 const uncertain=item('uncertain',{...target,kcal:590},{confidence:'estimated',bounds:{min:{...target,kcal:500},max:{...target,kcal:650}}});
 assert.equal(scoreMenu([high,uncertain],day,q).items.length,0);
});
test('hard allergy/diet exclusions and unknown ingredient metadata never relaxed',()=>{
 const milk=item('milk',target,{allergens:['milk']}),unsafe=item('unknown',target,{allergensKnown:false}),nonveg=item('nonveg',target,{veg:false,jain:false}),nonjain=item('nonjain',target,{jain:false}),inactive=item('inactive',target,{restaurantActive:false});
 const r=scoreMenu([milk,unsafe,nonveg,nonjain,inactive,under],day,{...q,diets:['Veg','Jain'],excludeAllergens:['milk']});
 assert.deepEqual(r.items.map(d=>d.item.id),['under']);
});
test('high-protein and low-carb hard filters use conservative bounds',()=>{
 const candidate=item('uncertain', {...target,carbs:24,protein:25},{confidence:'mapped',bounds:{min:{...target,carbs:20,protein:19},max:{...target,carbs:31,protein:30}}});
 assert.equal(scoreMenu([candidate],day,{...q,diets:['High-Protein','Low-Carb']}).items.length,0);
});
test('offline fallback tagged estimated; unscorable item omitted, exact-only excludes mapped estimates',async()=>{
 const menu=JSON.parse(readFileSync('data/sample-menu.json','utf8')) as RawMenu[];
 const rows=await buildNutrition(menu.filter(i=>['poha','unknown-special'].includes(i.id)),new MockNutritionProvider());
 assert.equal(rows.length,1);assert.equal(rows[0].confidence,'estimated');assert.ok(rows[0].bounds.max.kcal>rows[0].nutrients.kcal);
 assert.equal(scoreMenu(rows,day,{...q,exactOnly:true}).items.length,0);
});
test('cart-completion prioritizes protein floor while enforcing remaining kcal',()=>{
 const main=item('main',{kcal:450,protein:20,carbs:40,fat:12,fiber:5});
 const add=item('add',{kcal:140,protein:20,carbs:3,fat:4,fiber:1});
 const over=item('over',{kcal:151,protein:35,carbs:0,fat:1,fiber:0});
 const weak=item('weak',{kcal:80,protein:4,carbs:4,fat:3,fiber:1});
 const r=scoreMenu([main,add,over,weak],day,{...q,cart:[{itemId:'main',modifierIds:[],quantity:1}],mode:'completion',proteinFloor:20});
 assert.equal(r.remaining.kcal,150);assert.deepEqual(r.items.map(d=>d.item.id),['add']);
});
test('completion relaxes only soft floor and explains it',()=>{
 const weak=item('weak',{kcal:80,protein:4,carbs:4,fat:3,fiber:1});
 const r=scoreMenu([weak],day,{...q,mode:'completion',proteinFloor:20});
 assert.equal(r.items.length,1);assert.match(r.issue!,/No add-on reaches/);
});
test('estimated modifier changes cart totals and invalidates exact-only even with exact base',()=>{
 const delta={kcal:-100,protein:-5,carbs:-10,fat:-4,fiber:-1};
 const m={id:'half',label:'Smaller portion',group:'portion',priceDelta:-10,delta,bounds:{min:{...delta,kcal:-120},max:{...delta,kcal:-80}},addedAllergens:[],veg:true,jain:true};
 const i=item('large',{...target,kcal:650},{modifiers:[m]});
 const r=scoreMenu([i],day,{...q,mode:'swap'});
 assert.equal(r.items.length,1);assert.equal(r.items[0].confidence,'estimated');assert.equal(r.items[0].bounds.max.kcal,570);
 assert.equal(scoreMenu([i],day,{...q,mode:'swap',exactOnly:true}).items.length,0);
 const t=cartTotals(new Map([[i.id,i]]),[{itemId:i.id,modifierIds:['half'],quantity:2}]);assert.equal(t.bounds.max.kcal,1140);assert.equal(t.price,180);
 assert.throws(()=>variant(i,['half','half']),/conflicting/);
});
test('meal cap also honors daily budget and logs clamp exhausted goals',()=>{
 const log:DailyLog={id:'a',userId:'u',date:q.date,meal:'Breakfast',name:'Outside',source:'manual',nutrients:{...target,kcal:580}};
 const state=calculateRemaining(goal,[log]);assert.equal(state.remaining.kcal,20);
 assert.equal(scoreMenu([under],state,{...q,scope:'meal'}).items.length,0);
});
test('invalid existing cart prevents recommendations, never relaxes allergies',()=>{
 const milk=item('milk',{...target,kcal:100},{allergens:['milk']});
 const result=scoreMenu([milk,under],day,{...q,excludeAllergens:['milk'],cart:[{itemId:'milk',modifierIds:[],quantity:1}]});
 assert.equal(result.items.length,0);assert.match(result.issue!,/Cart conflicts/);
});
test('TTL cache reads local database after expiry; stale data fails closed on DB error',()=>{
 let now=0,reads=0;const cache=new TtlCache<number>(()=>now);
 const get=()=>cachedLookup(cache,'k',100,()=>++reads);
 assert.equal(get(),1);now=99;assert.equal(get(),1);now=100;assert.equal(get(),2);
 now=201;assert.throws(()=>cachedLookup(cache,'k',100,()=>{throw Error('unavailable');}),/unavailable/);
});
test('SQLite batch writes idempotently with user/date scope',()=>{
 const db=openDb(':memory:'),repo=new Repository(db);
 const l:DailyLog={id:'a',userId:'u',date:q.date,meal:'Lunch',name:'Meal',nutrients:target,source:'manual'};
 repo.batchLogs([l]);repo.batchLogs([l]);assert.equal(repo.getLogs('u',q.date).length,1);
 assert.equal(repo.getLogs('another',q.date).length,0);repo.putGoal(goal);assert.equal(repo.remaining('u',q.date).remaining.kcal,0);db.close();
});
