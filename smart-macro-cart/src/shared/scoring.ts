import { type MenuItemNutrition,type CartLine,type CartTotals,type RecommendationQuery,type RecommendationResponse,type ScoredDish,type Macros,type Bounds,type Remaining,NUTRIENTS,zero,combine,clamp,subtract } from './models';
const emptyBounds=():Bounds=>({min:zero(),max:zero()});
export function variant(item: MenuItemNutrition, ids: string[]) {
  const result={ nutrients:{...item.nutrients}, bounds:{min:{...item.bounds.min},max:{...item.bounds.max}},price:item.price,
    confidence:item.confidence, allergens:[...item.allergens], veg:item.veg,jain:item.jain, labels:[] as string[] };
  const groups=new Set<string>();
  for (const id of ids) {
    const m=item.modifiers.find(m=>m.id===id);
    if(!m || groups.has(m.group))throw new Error('Invalid or conflicting modifier');
    groups.add(m.group);
    result.nutrients=combine(result.nutrients,m.delta);
    result.bounds.min=combine(result.bounds.min,m.bounds.min);
    result.bounds.max=combine(result.bounds.max,m.bounds.max);
    result.price+=m.priceDelta; result.allergens.push(...m.addedAllergens);
    if(NUTRIENTS.some(k=>m.bounds.min[k]!==m.bounds.max[k]))result.confidence='estimated';
    result.veg &&=m.veg; result.jain &&=m.jain; result.labels.push(m.label);
  }
  result.nutrients=clamp(result.nutrients);
  result.bounds.min=clamp(result.bounds.min); result.bounds.max=clamp(result.bounds.max);
  // Conservatively include the central estimate even if a provider supplied inconsistent deltas.
  for(const k of NUTRIENTS){result.bounds.min[k]=Math.min(result.bounds.min[k],result.nutrients[k]);result.bounds.max[k]=Math.max(result.bounds.max[k],result.nutrients[k]);}
  result.price=Math.max(0,result.price);
  return result;
}
export function cartTotals(items:Map<string,MenuItemNutrition>, lines:CartLine[]):CartTotals {
  let nutrients=zero(),bounds=emptyBounds(),price=0;
  for(const line of lines){
    const item=items.get(line.itemId);
    if(!item||!item.active||!item.restaurantActive)throw new Error('Cart contains an unavailable item');
    if(!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>20)throw new Error('Invalid quantity');
    const v=variant(item,line.modifierIds); nutrients=combine(nutrients,v.nutrients,line.quantity);
    bounds.min=combine(bounds.min,v.bounds.min,line.quantity);bounds.max=combine(bounds.max,v.bounds.max,line.quantity);
    price+=v.price*line.quantity;
  }
  return {nutrients,bounds,price};
}
export function hardFilter(item:MenuItemNutrition, v:ReturnType<typeof variant>, q:RecommendationQuery, remaining:Macros):boolean{
  if(!item.active||!item.restaurantActive||!Number.isFinite(v.bounds.max.kcal)||v.bounds.max.kcal>remaining.kcal+1e-8)return false;
  if(q.exactOnly && v.confidence!=='exact')return false;
  if(q.excludeAllergens.length && (!item.allergensKnown||q.excludeAllergens.some(a=>v.allergens.includes(a))))return false;
  if(q.diets.includes('Veg')&&!v.veg || q.diets.includes('Jain')&&!v.jain)return false;
  // Demo dish-level filters; not nutrition prescriptions. Use conservative bounds.
  if(q.diets.includes('High-Protein')&&v.bounds.min.protein<20)return false;
  if(q.diets.includes('Low-Carb')&&v.bounds.max.carbs>30)return false;
  return true;
}
// O(1) per dish: favour closing the protein/fiber gap, then carbs/fat.
// Excess macros are penalised 1.5x; zero target is guarded with denominator 1.
// Calories are a hard ceiling, not an objective to maximize.
export const WEIGHTS={protein:.40,carbs:.20,fat:.20,fiber:.20} as const;
export function macroScore(v:Macros, target:Macros):number{
  let loss=0;
  for(const k of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]){
    const diff=v[k]-target[k];
    loss+=WEIGHTS[k]*Math.abs(diff)/Math.max(target[k],1)*(diff>0?1.5:1);
  }
  return Math.round(100/(1+loss)*100)/100;
}
const badges=(v:ReturnType<typeof variant>,r:Macros, item:MenuItemNutrition)=>{
  const result=[`Fits ${Math.floor(r.kcal)} kcal remaining`,`${Math.round(v.nutrients.protein)}g protein`];
  if(v.bounds.max.fat<=r.fat)result.push('Within fat target');
  if(v.confidence!=='exact')result.push(`${Math.round(v.bounds.min.kcal)}–${Math.round(v.bounds.max.kcal)} kcal range`);
  return result;
};
// Bounded top K (maximum 25), insertion O(K); overall O(n) for fixed K.
// At most 12 explicit modifier options per dish. No combinatorial optimizer.
export function scoreMenu(menu:MenuItemNutrition[], day:Remaining,q:RecommendationQuery):RecommendationResponse{
  const byId=new Map(menu.map(m=>[m.id,m]));
  const cart=cartTotals(byId,q.cart);
  const cap=q.scope==='meal'?Object.fromEntries(NUTRIENTS.map(k=>[k,Math.min(day.remaining[k],day.mealRemaining[q.meal][k])])) as Macros:day.remaining;
  // Reserve upper bounds against kcal/carb/fat and lower against protein/fiber.
  const counted={...cart.bounds.max,protein:cart.bounds.min.protein,fiber:cart.bounds.min.fiber};
  const remaining=clamp(subtract(cap,counted));
  const coverage={menuItems:menu.length,exact:0,mapped:0,estimated:0};
  for(const i of menu) coverage[i.confidence]++;
  const reply:RecommendationResponse={items:[],remaining,cart,coverage};
  // A filter change can invalidate an existing cart. Do not recommend completion until fixed.
  const invalidCart=q.cart.some(l=>!hardFilter(byId.get(l.itemId)!,variant(byId.get(l.itemId)!,l.modifierIds),q,{...cap,kcal:Infinity}));
  if(invalidCart||cart.bounds.max.kcal>cap.kcal){return {...reply,issue:'Cart conflicts with your filters or calorie budget. Remove or adjust items first.'};}
  const floor=q.proteinFloor??Math.min(20,remaining.protein);
  const limit=Math.min(25,Math.max(1,q.limit??12));
  const term=q.search?.trim().toLowerCase();
  const offer=(item:MenuItemNutrition,ids:string[])=>{
    const v=variant(item,ids);
    if(!hardFilter(item,v,q,remaining))return;
    // Completion is specifically a compact add-on. The requested floor is incremental.
    // If none reaches it, a second pass below will relax this soft requirement.
    const score=macroScore(v.nutrients,remaining);
    const result:ScoredDish={item,modifierIds:ids,modifierLabels:v.labels,nutrients:v.nutrients,bounds:v.bounds,confidence:v.confidence,price:v.price,score,badges:badges(v,remaining,item)};
    if(q.mode==='completion')result.score=Math.round((score*.65+35*Math.min(1,v.bounds.min.protein/Math.max(floor,1)))*100)/100;
    reply.items.push(result);
    reply.items.sort((a,b)=>(q.mode==='completion'?Number(b.bounds.min.protein>=floor)-Number(a.bounds.min.protein>=floor):0)||b.score-a.score||a.item.id.localeCompare(b.item.id)||a.modifierIds.join().localeCompare(b.modifierIds.join()));
    if(reply.items.length>limit)reply.items.pop();
  };
  for(const item of menu){
    if(term&&!`${item.name} ${item.restaurant} ${item.category}`.toLowerCase().includes(term))continue;
    if(q.mode==='swap'){
      const base=variant(item,[]);
      if(base.bounds.max.kcal>remaining.kcal){
        for(const m of item.modifiers.slice(0,12)) if(m.delta.kcal<0)offer(item,[m.id]);
      }
    }else if(q.mode==='completion'){
      const v=variant(item,[]);
      if(v.bounds.max.kcal<=Math.min(250,remaining.kcal)&&v.bounds.min.protein>0)offer(item,[]);
    }else offer(item,[]);
  }
  if(q.mode==='completion'){
    const hitting=reply.items.filter(i=>i.bounds.min.protein>=floor);
    if(hitting.length)reply.items=hitting;
    else if(reply.items.length)reply.issue='No add-on reaches the requested protein floor. Showing closest safe options.';
  }
  if(!reply.items.length&&!reply.issue)reply.issue='No safe match. Try daily budget, another meal, or clear the search. Dietary and allergen exclusions stay in place.';
  return reply;
}
