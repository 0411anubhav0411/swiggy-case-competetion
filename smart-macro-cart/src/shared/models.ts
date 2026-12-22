export const NUTRIENTS = ['kcal','protein','carbs','fat','fiber'] as const;
export type Nutrient = typeof NUTRIENTS[number];
export type Macros = Record<Nutrient, number>;
export type Bounds = { min: Macros; max: Macros };
export type Confidence = 'exact' | 'mapped' | 'estimated';
export type Meal = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
export const MEALS: Meal[] = ['Breakfast','Lunch','Dinner','Snack'];
export type Diet = 'Veg' | 'Jain' | 'High-Protein' | 'Low-Carb';
export type UserGoal = {
  userId: string;
  targets: Macros;
  allocation: Record<Meal, number>; // fraction of daily target, sums to 1
};
export type DailyLog = { id: string; userId: string; date: string; meal: Meal; name: string; nutrients: Macros; source: 'manual' | 'cart' };
export type Modifier = {
  id: string; label: string; group: string; priceDelta: number;
  delta: Macros; bounds: Bounds; addedAllergens: string[];
  veg: boolean; jain: boolean;
};
export type MenuItemNutrition = {
  id: string; restaurantId: string; restaurant: string; name: string; description: string;
  active: boolean; restaurantActive: boolean; veg: boolean; jain: boolean;
  allergens: string[]; allergensKnown: boolean;
  price: number; serving: string; nutrients: Macros; bounds: Bounds;
  confidence: Confidence; source: string; updatedAt: string; modifiers: Modifier[];
  category: string;
};
export type CartLine = { itemId: string; modifierIds: string[]; quantity: number };
export type Remaining = { goal: UserGoal; consumed: Macros; remaining: Macros; mealConsumed: Record<Meal,Macros>; mealRemaining: Record<Meal,Macros>; logs: DailyLog[] };
export type RecommendationQuery = {
  userId: string; date: string; meal: Meal;
  scope: 'daily' | 'meal';
  diets: Diet[]; excludeAllergens: string[]; exactOnly: boolean;
  mode: 'single' | 'swap' | 'completion'; cart: CartLine[];
  proteinFloor?: number; search?: string; limit?: number;
};
export type ScoredDish = {
  item: MenuItemNutrition; modifierIds: string[]; modifierLabels: string[]; nutrients: Macros;
  bounds: Bounds; confidence: Confidence; price: number; score: number; badges: string[];
};
export type CartTotals = { nutrients: Macros; bounds: Bounds; price: number };
export type RecommendationResponse = {
  items: ScoredDish[]; remaining: Macros; cart: CartTotals; issue?: string;
  coverage: { menuItems: number; exact: number; mapped: number; estimated: number };
};
export const zero = (): Macros => ({ kcal:0,protein:0,carbs:0,fat:0,fiber:0 });
export const combine = (a: Macros, b: Macros, factor=1): Macros =>
  Object.fromEntries(NUTRIENTS.map(k=>[k,Math.round((a[k]+b[k]*factor)*100)/100])) as Macros;
export const subtract = (a: Macros,b: Macros): Macros => combine(a,b,-1);
export const clamp = (a: Macros): Macros => Object.fromEntries(NUTRIENTS.map(k=>[k,Math.max(0,a[k])])) as Macros;
export const scale = (a: Macros, factor: number): Macros => combine(zero(),a,factor);
export const defaultGoal = (userId='demo'): UserGoal => ({
  userId, targets:{kcal:2200,protein:100,carbs:275,fat:73,fiber:28},
  allocation:{Breakfast:.25,Lunch:.35,Dinner:.30,Snack:.10}
});
export function calculateRemaining(goal: UserGoal, logs: DailyLog[]): Remaining {
  const mealConsumed=Object.fromEntries(MEALS.map(m=>[m,zero()])) as Record<Meal,Macros>;
  let consumed=zero();
  for(const log of logs){ consumed=combine(consumed,log.nutrients); mealConsumed[log.meal]=combine(mealConsumed[log.meal],log.nutrients); }
  const mealRemaining=Object.fromEntries(MEALS.map(m=>[m,clamp(subtract(scale(goal.targets,goal.allocation[m]), mealConsumed[m]))])) as Record<Meal,Macros>;
  return { goal, consumed, remaining:clamp(subtract(goal.targets,consumed)),mealConsumed,mealRemaining,logs };
}
