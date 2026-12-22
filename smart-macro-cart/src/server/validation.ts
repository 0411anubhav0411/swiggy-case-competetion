import { z } from 'zod';
const number=z.number().finite().nonnegative().max(20000);
export const macros=z.object({kcal:number,protein:number,carbs:number,fat:number,fiber:number});
export const userId=z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(d=>{const v=new Date(d+'T00:00:00Z');return Number.isFinite(v.getTime())&&v.toISOString().slice(0,10)===d;},'Invalid date');
export const meal=z.enum(['Breakfast','Lunch','Dinner','Snack']);
export const allocation=z.object({Breakfast:z.number().min(0).max(1),Lunch:z.number().min(0).max(1),Dinner:z.number().min(0).max(1),Snack:z.number().min(0).max(1)}).refine(a=>Math.abs(Object.values(a).reduce((s,v)=>s+v,0)-1)<.00001,'Meal allocations should sum to 100%');
export const goalSchema=z.object({userId,targets:macros.refine(m=>m.kcal>0,'Enter a positive calorie goal'),allocation});
export const logSchema=z.object({id:z.string().min(1).max(100),userId,date,meal,name:z.string().trim().min(1).max(100),nutrients:macros,source:z.enum(['manual','cart'])});
export const cartLine=z.object({itemId:z.string().min(1).max(100),modifierIds:z.array(z.string().max(100)).max(12),quantity:z.number().int().min(1).max(20)});
export const querySchema=z.object({
 userId,date,meal,scope:z.enum(['daily','meal']),diets:z.array(z.enum(['Veg','Jain','High-Protein','Low-Carb'])).max(4),
 excludeAllergens:z.array(z.string().trim().toLowerCase().min(1).max(32)).max(16),
 exactOnly:z.boolean(),mode:z.enum(['single','swap','completion']),cart:z.array(cartLine).max(30),
 proteinFloor:z.number().finite().min(0).max(200).optional(),search:z.string().max(100).optional(),limit:z.number().int().min(1).max(25).optional(),
 pendingLogs:z.array(logSchema).max(100).optional()
});
