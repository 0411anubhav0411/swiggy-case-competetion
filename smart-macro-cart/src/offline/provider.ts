import { type Bounds,type Macros,type MenuItemNutrition,type Confidence,NUTRIENTS } from '../shared/models';
export type RawMenu=Omit<MenuItemNutrition,'nutrients'|'bounds'|'updatedAt'|'source'> & {nutrition?:Macros;fallbackNutrition?:Macros};
export interface ProviderResult { nutrients:Macros; bounds:Bounds; confidence:Confidence; source:string }
export interface NutritionProvider { readonly name:string; lookup(item:RawMenu):Promise<ProviderResult|null> }
// All provider access belongs in offline jobs. A real adapter maps the licensed
// source's portion/unit convention to a single restaurant serving.
export class MockNutritionProvider implements NutritionProvider {
 readonly name='mock-offline-provider';
 async lookup(item:RawMenu):Promise<ProviderResult|null>{
  const nutrients=item.nutrition??item.fallbackNutrition;
  if(!nutrients)return null;
  const confidence=item.nutrition?item.confidence:'estimated';
  const uncertainty=confidence==='exact'?0:confidence==='mapped'?.12:.25;
  const min={} as Macros,max={} as Macros;
  for(const k of NUTRIENTS){min[k]=Math.max(0,Math.floor(nutrients[k]*(1-uncertainty)));max[k]=Math.ceil(nutrients[k]*(1+uncertainty));}
  return {nutrients,bounds:{min,max},confidence,source:item.nutrition?'Synthetic menu fixture (not verified)':'Offline dish-category estimate (synthetic)'};
 }
}
// Serial rate limiter + exponential backoff. Real HTTP adapter must classify 429,
// 5xx, Retry-After as retryable and reject unauthorized/permanent errors.
export async function lookupWithRetry(provider:NutritionProvider,item:RawMenu,delay=Math.max(25,Number(process.env.PROVIDER_MIN_INTERVAL_MS)||25),retries=3){
 for(let attempt=0;;attempt++){
  await new Promise(r=>setTimeout(r,delay));
  try{return await provider.lookup(item);}
  catch(error){if(attempt>=retries||!(error as {retryable?:boolean}).retryable)throw error;const retryAfter=(error as {retryAfterMs?:number}).retryAfterMs??0;await new Promise(r=>setTimeout(r,Math.max(250*2**attempt,Math.min(retryAfter,60000))));}
 }
}
export async function buildNutrition(raw:RawMenu[],provider:NutritionProvider):Promise<MenuItemNutrition[]>{
 const items:MenuItemNutrition[]=[];
 for(const item of raw){
  const result=await lookupWithRetry(provider,item);
  if(!result){console.warn('Unscorable; no offline estimate:',item.id);continue;}
  const {nutrition:_n,fallbackNutrition:_f,...metadata}=item;
  items.push({...metadata,...result,updatedAt:new Date().toISOString()});
 }
 return items;
}
