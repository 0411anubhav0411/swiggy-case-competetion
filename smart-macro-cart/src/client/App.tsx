import React,{useEffect,useMemo,useRef,useState} from 'react';
import { type MenuItemNutrition,type Remaining,type DailyLog,type CartLine,type Diet,type Meal,type RecommendationQuery,type RecommendationResponse,type ScoredDish,type UserGoal,type Macros,NUTRIENTS,MEALS,calculateRemaining,defaultGoal,zero,clamp,subtract } from '../shared/models';
import { cartTotals,hardFilter,variant } from '../shared/scoring';
import { api,telemetry } from './api';
import { Progress,DishCard,Cart,LogEditor,GoalEditor,Filters } from './components';
const userId='demo';
const date=(()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');})();
const initial=calculateRemaining(defaultGoal(userId),[]);
export function App(){
 const [saved,setSaved]=useState<Remaining>(initial),[pending,setPending]=useState<DailyLog[]>([]),[menu,setMenu]=useState<MenuItemNutrition[]>([]),[lines,setLines]=useState<CartLine[]>([]);
 const [meal,setMeal]=useState<Meal>('Lunch'),[scope,setScope]=useState<RecommendationQuery['scope']>('meal'),[mode,setMode]=useState<RecommendationQuery['mode']>('single'),[diets,setDiets]=useState<Diet[]>([]),[allergens,setAllergens]=useState<string[]>([]),[exactOnly,setExactOnly]=useState(false),[search,setSearch]=useState(''),[proteinFloor,setProteinFloor]=useState(15);
 const [results,setResults]=useState<RecommendationResponse>(),[loading,setLoading]=useState(true),[error,setError]=useState(''),[goalOpen,setGoalOpen]=useState(false),[saving,setSaving]=useState(false),[notice,setNotice]=useState(''),[ready,setReady]=useState(false),[view,setView]=useState<'browse'|'log'>('browse');
 const lastTelemetry=useRef('');
 const [nowDate]=useState(()=>new Date(date+'T12:00:00').toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'}));
 const refresh=async()=>{const r=await api<Remaining>(`/goals/remaining?userId=${userId}&date=${date}`);setSaved(r);return r;};
 useEffect(()=>{Promise.all([refresh(),api<MenuItemNutrition[]>('/menu')]).then(([,m])=>{setMenu(m);setReady(true);telemetry('macro_cart_open');}).catch(e=>{setError(e.message);setLoading(false);});},[]);
 const day=useMemo(()=>calculateRemaining(saved.goal,[...new Map([...saved.logs,...pending].map(l=>[l.id,l])).values()]),[saved,pending]);
 const byId=useMemo(()=>new Map(menu.map(m=>[m.id,m])),[menu]);
 const cart=useMemo(()=>{try{return cartTotals(byId,lines);}catch{return {nutrients:zero(),bounds:{min:zero(),max:zero()},price:0};}},[byId,lines]);
 const cap=useMemo(()=>scope==='meal'?Object.fromEntries(NUTRIENTS.map(k=>[k,Math.min(day.remaining[k],day.mealRemaining[meal][k])])) as Macros:day.remaining,[scope,day,meal]);
 const rem=useMemo(()=>clamp(subtract(cap,{...cart.bounds.max,protein:cart.bounds.min.protein,fiber:cart.bounds.min.fiber})),[cap,cart]);
 const q=useMemo<RecommendationQuery>(()=>({userId,date,meal,scope,mode,diets,excludeAllergens:allergens,exactOnly,cart:lines,proteinFloor,search}),[meal,scope,mode,diets,allergens,exactOnly,lines,proteinFloor,search]);
 const invalidCart=lines.some(l=>{const i=byId.get(l.itemId);return !i||!hardFilter(i,variant(i,l.modifierIds),q,{...cap,kcal:Infinity});});
 useEffect(()=>{
  if(!ready)return;
  const controller=new AbortController();setLoading(true);setError('');
  const timer=setTimeout(()=>{api<RecommendationResponse>('/recommendations/score','POST',{...q,pendingLogs:pending},controller.signal).then(r=>{setResults(r);setLoading(false);const event=r.items.length?'recommendation_viewed':'no_match';const key=meal+'|'+mode+'|'+event;if(lastTelemetry.current!==key){lastTelemetry.current=key;telemetry(event,{mode,count:r.items.length});}}).catch(e=>{if(e.name!=='AbortError'){setError(e.message);setLoading(false);}});},180);
  return()=>{clearTimeout(timer);controller.abort();};
 },[q,pending,saved.goal,ready]);
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),4000);return()=>clearTimeout(timer);},[notice]);
 function add(dish:ScoredDish){
  if(!hardFilter(dish.item,variant(dish.item,dish.modifierIds),q,rem)||invalidCart){setNotice('This dish no longer fits the selected budget or filters.');return;}
  const existing=lines.findIndex(l=>l.itemId===dish.item.id&&l.modifierIds.join()===dish.modifierIds.join());
  if(existing>=0&&lines[existing].quantity>=20){setNotice('Maximum quantity reached');return;}
  setLines(existing>=0?lines.map((l,i)=>i===existing?{...l,quantity:l.quantity+1}:l):[...lines,{itemId:dish.item.id,modifierIds:dish.modifierIds,quantity:1}]);
  setNotice(dish.item.name+' added to cart');telemetry(mode==='swap'?'swap_applied':mode==='completion'?'completion_added':'dish_added',{mode});
 }
 async function saveLogs(){
  if(!pending.length)return;const batch=pending;setSaving(true);
  try{await api('/logs/batch','POST',{logs:batch});await refresh();const ids=new Set(batch.map(l=>l.id));setPending(old=>old.filter(l=>!ids.has(l.id)));setNotice('Daily log saved');telemetry('manual_log_saved',{count:batch.length});}catch(e){setNotice((e as Error).message);}finally{setSaving(false);}
 }
 async function saveGoal(goal:UserGoal){await api('/goals','PUT',goal);await refresh();telemetry('goal_saved');setNotice('Goals updated');}
 function logCart(){
  if(invalidCart||cart.bounds.max.kcal>cap.kcal||!lines.length)return;
  setPending(p=>[...p,{id:crypto.randomUUID(),userId,date,meal,name:'Cart · '+lines.map(l=>byId.get(l.itemId)?.name).join(', ').slice(0,80),nutrients:cart.nutrients,source:'cart'}]);setLines([]);setView('log');setNotice('Cart added to draft daily log');telemetry('cart_logged');
 }
 return <>
 <header className="topbar"><div className="topbar-inner"><div className="brand"><div className="brand-mark">M<span>.</span></div><div><b>Macro Cart</b><small>Campus food prototype</small></div></div><nav aria-label="Main navigation"><button className={view==='browse'?'nav-active':''} onClick={()=>setView('browse')}>Discover</button><button className={view==='log'?'nav-active':''} onClick={()=>setView('log')}>Daily log {pending.length>0&&<span className="nav-dot">{pending.length}</span>}</button></nav><button className="secondary settings" onClick={()=>setGoalOpen(true)}>Edit goals</button></div></header>
 <main className="shell"><div className="welcome"><div><h1>Find food that fits.</h1><p>Explore campus favourites based on your remaining nutrition targets.</p></div><span className="calendar">{nowDate} · Demo account</span></div>
 <Progress day={day} cart={cart}/>
 <div className="layout"><section className="workspace">
 {view==='browse'?<>
 <div className="section-top browse-head"><div><h2>Find your next meal</h2><p className="muted">Available dishes, ranked by macro proximity.</p></div><span className="tag">{loading?'Finding matches':(results?.items.length??0)+((results?.items.length??0)===1?' match':' matches')}</span></div>
 <section className="panel filter-panel"><div className="meal-row"><div className="chips meal-tabs">{MEALS.map(m=><button key={m} className={'chip '+(meal===m?'selected':'')} onClick={()=>setMeal(m)}>{m}</button>)}</div><label className="scope-label">Budget<select value={scope} onChange={e=>setScope(e.target.value as typeof scope)}><option value="meal">Meal + daily cap</option><option value="daily">Daily cap</option></select></label></div>
 <div className="budget-banner"><div><small>{scope==='meal'?meal+' budget':'Daily budget'} after cart</small><b>{Math.round(rem.kcal)} kcal</b></div><div className="budget-macros"><span><b>{Math.round(rem.protein)}g</b> Protein</span><span><b>{Math.round(rem.carbs)}g</b> Carbs</span><span><b>{Math.round(rem.fat)}g</b> Fat</span><span><b>{Math.round(rem.fiber)}g</b> Fiber</span></div></div>
 <input className="search-input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search dishes, cuisines, restaurants…" aria-label="Search dishes"/>
 <Filters diets={diets} onDiets={setDiets} allergens={allergens} onAllergens={setAllergens} exactOnly={exactOnly} onExact={setExactOnly}/>
 </section>
 <div className="mode-tabs" role="group" aria-label="Recommendation mode">{([['single','Single dish'],['swap','Lighter swaps'],['completion','Protein add-on']] as const).map(([value,label])=><button key={value} className={mode===value?'active':''} onClick={()=>setMode(value)}>{label}</button>)}</div>
 {mode==='completion'&&<label className="floor-label">Additional protein floor (g) <input type="number" min="0" max="200" value={proteinFloor} onChange={e=>setProteinFloor(Math.min(200,Math.max(0,Number(e.target.value))))}/></label>}
 {error&&<div className="status error" role="alert">{error} · Ensure setup and API are running.</div>}
 {invalidCart&&<div className="status">Your cart conflicts with a selected filter. Adjust or remove the item.</div>}
 {!loading&&results?.issue&&<div className="status">{results.issue}</div>}
 {loading&&<p className="note" aria-live="polite">Finding matches…</p>}
 <div className="result-list">{results?.items.map(d=><DishCard key={d.item.id+d.modifierIds.join()} dish={d} disabled={loading||invalidCart||!hardFilter(d.item,variant(d.item,d.modifierIds),q,rem)} onAdd={()=>add(d)}/>)}</div>
 {!loading&&!error&&!results?.items.length&&!results?.issue&&<div className="empty-results"><h3>No matching dishes</h3><p>Try changing the meal budget or search. Your dietary and allergen exclusions will never be relaxed automatically.</p></div>}
 <p className="note">Nutrition figures and prices are synthetic demonstration data; not verified restaurant lab values. Estimated calories use upper bounds for eligibility. Availability is from the local menu cache.</p>
 </>:<><LogEditor userId={userId} date={date} meal={meal} pending={pending.length} onAdd={l=>{setPending(p=>[...p,l]);setNotice('Meal added to draft log');}} onSave={saveLogs} saving={saving}/>
 <section className="panel log-history"><div className="section-top"><h2>Today's meals</h2><span className="tag">{day.logs.length}</span></div>{!day.logs.length?<p className="muted">No meals logged yet.</p>:day.logs.map(l=><div className="history-row" key={l.id}><div><b>{l.name}</b><small>{l.meal} · {pending.some(p=>p.id===l.id)?'Draft':'Saved'}</small></div><b>{Math.round(l.nutrients.kcal)} kcal</b>{pending.some(p=>p.id===l.id)&&<button className="text-button" onClick={()=>setPending(p=>p.filter(x=>x.id!==l.id))}>Remove</button>}</div>)}</section></>}
 </section><aside><Cart cart={cart} menu={byId} lines={lines} remaining={rem} cap={cap.kcal} scope={scope==='meal'?meal:'Daily'} blocked={invalidCart} onChange={setLines} onComplete={()=>{setView('browse');setMode('completion');}} onLog={logCart}/><section className="panel trust-panel"><h3>How matching works</h3><p>We exclude unavailable dishes, dietary conflicts and dishes over your calorie budget, then rank what remains using protein, carbs, fat and fiber.</p><div><span className="confidence exact">Exact · demo</span> fixed sample serving</div><div><span className="confidence mapped">Mapped</span> mapped from reference serving</div><div><span className="confidence estimated">Estimated</span> wider uncertainty range</div></section></aside></div>
 </main><footer>Smart Macro & Calorie Cart · independent demonstration, not an official Swiggy product.</footer>
 {goalOpen&&<GoalEditor goal={saved.goal} onSave={saveGoal} onClose={()=>setGoalOpen(false)}/>}
 {lines.length>0&&<button className="mobile-cart" onClick={()=>document.getElementById('cart-panel')?.scrollIntoView({behavior:'smooth',block:'start'})}><span>Cart · {lines.reduce((s,l)=>s+l.quantity,0)} {lines.reduce((s,l)=>s+l.quantity,0)===1?'item':'items'} · {Math.round(cart.nutrients.kcal)} kcal</span><b>₹{Math.round(cart.price)} · View cart</b></button>}{notice&&<div className="toast" role="status">{notice}</div>}
 </>;
}
