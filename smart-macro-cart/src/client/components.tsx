import React,{useState} from 'react';
import { type CartLine,type CartTotals,type DailyLog,type Diet,type Macros,type Meal,type MenuItemNutrition,type Remaining,type ScoredDish,type UserGoal,MEALS,NUTRIENTS,zero } from '../shared/models';
import { variant } from '../shared/scoring';
export const INR=(n:number)=>'₹'+Math.round(n);
const fmt=(n:number)=>Math.round(n).toLocaleString('en-IN');
export const nutrientLabels={kcal:'Calories',protein:'Protein',carbs:'Carbs',fat:'Fat',fiber:'Fiber'};
const colors={kcal:'#f46a2a',protein:'#168762',carbs:'#d68d24',fat:'#7955ad',fiber:'#2e83a9'};
export function Progress({day,cart}:{day:Remaining;cart:CartTotals}){
 const consumed=day.consumed,goal=day.goal.targets;
 return <section className="panel progress-panel">
  <div className="section-top"><div><span className="eyebrow">YOUR DAILY TRACKER</span><h2>Remaining today</h2></div><span className="tag green">Daily goals</span></div>
  <div className="calorie-summary"><div><strong>{fmt(day.remaining.kcal)}</strong> <span>kcal left</span></div><span>{fmt(consumed.kcal)} / {fmt(goal.kcal)} kcal logged</span></div>
  <div className="track calories"><div style={{width:Math.min(100,consumed.kcal/Math.max(1,goal.kcal)*100)+'%',background:colors.kcal}}/></div>
  <div className="macro-grid">{NUTRIENTS.slice(1).map(k=><div key={k} className="macro"><div><span>{nutrientLabels[k]}</span><b>{fmt(day.remaining[k])}g left</b></div><div className="track"><div style={{width:Math.min(100,consumed[k]/Math.max(1,goal[k])*100)+'%',background:colors[k]}}/></div><small>{fmt(consumed[k])} / {fmt(goal[k])}g</small></div>)}</div>
  {cart.nutrients.kcal>0&&<p className="note">Cart reserved separately: up to {fmt(cart.bounds.max.kcal)} kcal. Only logged meals count as consumed.</p>}
 </section>;
}
export function DishCard({dish,onAdd,disabled}:{dish:ScoredDish;onAdd:()=>void;disabled:boolean}){
 const {item,nutrients,bounds,confidence}=dish;
 return <article className="dish"><div className="dish-main"><div className="dish-head"><span className={'diet-dot '+(item.veg?'veg':'nonveg')} aria-label={item.veg?'Vegetarian':'Non-vegetarian'}><i/></span><span>{item.restaurant}</span><span className={'confidence '+confidence}>{confidence==='exact'?'Exact · demo':confidence==='mapped'?'Mapped':'Estimated'}</span></div>
 <h3>{item.name}</h3><p className="dish-description">{item.description} · {item.serving}</p>
 {dish.modifierLabels.length>0&&<div className="swap-label">↳ {dish.modifierLabels.join(', ')}</div>}
 <div className="nutrient-badges"><b>{fmt(nutrients.kcal)} kcal</b><span>P {fmt(nutrients.protein)}g</span><span>C {fmt(nutrients.carbs)}g</span><span>F {fmt(nutrients.fat)}g</span><span>Fi {fmt(nutrients.fiber)}g</span></div>
 {confidence!=='exact'&&<small className="range">Range: {fmt(bounds.min.kcal)}–{fmt(bounds.max.kcal)} kcal · {fmt(bounds.min.protein)}–{fmt(bounds.max.protein)}g protein</small>}
 <div className="match">{dish.badges.slice(0,3).join(' • ')}</div><details className="nutrition-details"><summary>Nutrition source & ranges</summary><small>{item.source}. {dish.modifierIds.length?'Modifier values include synthetic portion estimates.':'Per listed serving.'}</small><div className="range-grid">{NUTRIENTS.map(k=><span key={k}>{nutrientLabels[k]}: {Math.round(bounds.min[k])}–{Math.round(bounds.max[k])}{k==='kcal'?' kcal':'g'}</span>)}</div></details>
 </div><div className="dish-buy"><strong>{INR(dish.price)}</strong><button className="add" onClick={onAdd} disabled={disabled}>ADD <span>+</span></button><span className="fit-score">{Math.round(dish.score)} fit</span></div></article>;
}
export function Cart({cart,menu,lines,remaining,cap,scope,blocked,onChange,onComplete,onLog}:{blocked:boolean;cart:CartTotals;menu:Map<string,MenuItemNutrition>;lines:CartLine[];remaining:Macros;cap:number;scope:string;onChange:(lines:CartLine[])=>void;onComplete:()=>void;onLog:()=>void}){
 const over=cart.bounds.max.kcal>cap;
 return <section className="panel cart-panel" id="cart-panel"><div className="section-top"><div><span className="eyebrow">FIT TO REMAINING GOALS</span><h2>Your cart</h2></div><span className="cart-count">{lines.reduce((sum,l)=>sum+l.quantity,0)}</span></div>
 {lines.length===0?<div className="empty-cart"><div className="empty-icon">＋</div><h3>Build your meal</h3><p>Add a dish to see how the meal fits your goals.</p></div>:<>
 <div className="cart-lines">{lines.map((l,index)=>{const item=menu.get(l.itemId);if(!item)return null;let v;try{v=variant(item,l.modifierIds);}catch{return null;}
 return <div className="cart-line" key={index}><div className="line-top"><div><b>{item.name}</b><small>{fmt(v.nutrients.kcal*l.quantity)} kcal · {INR(v.price*l.quantity)}</small></div><div className="stepper"><button aria-label={'Remove one '+item.name} onClick={()=>onChange(lines.flatMap((x,i)=>i!==index?[x]:x.quantity>1?[{...x,quantity:x.quantity-1}]:[]))}>−</button><span>{l.quantity}</span><button aria-label={'Add one '+item.name} disabled={l.quantity>=20} onClick={()=>onChange(lines.map((x,i)=>i===index?{...x,quantity:x.quantity+1}:x))}>+</button></div></div>
 {Array.from(new Set(item.modifiers.map(m=>m.group))).map(group=><label className="modifier" key={group}>{group}<select value={l.modifierIds.find(id=>item.modifiers.find(m=>m.id===id)?.group===group)??''} onChange={e=>{const kept=l.modifierIds.filter(id=>item.modifiers.find(m=>m.id===id)?.group!==group);onChange(lines.map((x,i)=>i===index?{...x,modifierIds:e.target.value?[...kept,e.target.value]:kept}:x));}}><option value="">Standard</option>{item.modifiers.filter(m=>m.group===group).map(m=><option value={m.id} key={m.id}>{m.label}</option>)}</select></label>)}</div>;})}</div>
 <div className="cart-total"><span>Estimated cart</span><strong>{INR(cart.price)}</strong></div><div className="nutrient-badges"><b>{fmt(cart.nutrients.kcal)} kcal</b><span>P {fmt(cart.nutrients.protein)}g</span><span>C {fmt(cart.nutrients.carbs)}g</span><span>F {fmt(cart.nutrients.fat)}g</span><span>Fi {fmt(cart.nutrients.fiber)}g</span></div>
 <div className={'budget-box '+(over?'warn':'')}><b>{over?'Exceeds selected budget':'Within selected budget'}</b><span>Conservative kcal: {fmt(cart.bounds.max.kcal)} / {fmt(cap)} · {scope}</span><span>{fmt(remaining.kcal)} kcal left after cart</span></div>
 <button className="secondary full" onClick={onComplete} disabled={over||blocked}>Find a protein add-on</button><button className="primary full" onClick={onLog} disabled={over||blocked}>Log cart as eaten</button><small className="note">Demo only • no purchase or payment</small></>}
 </section>;
}
export function MacroFields({values,onChange}:{values:Macros;onChange:(v:Macros)=>void}){
 return <div className="input-grid">{NUTRIENTS.map(k=><label key={k}>{nutrientLabels[k]} ({k==='kcal'?'kcal':'g'})<input type="number" min="0" max="20000" step="any" required value={values[k]} onChange={e=>onChange({...values,[k]:Number(e.target.value)})}/></label>)}</div>;
}
export function LogEditor({userId,date,meal,pending,onAdd,onSave,saving}:{userId:string;date:string;meal:Meal;pending:number;onAdd:(l:DailyLog)=>void;onSave:()=>void;saving:boolean}){
 const [name,setName]=useState(''),[values,setValues]=useState<Macros>(zero()),[selected,setSelected]=useState<Meal>(meal);
 return <section className="panel log-panel"><div className="section-top"><div><span className="eyebrow">OUTSIDE SWIGGY</span><h2>Log a meal</h2></div>{pending>0&&<span className="tag orange">{pending} unsaved</span>}</div>
 <form onSubmit={e=>{e.preventDefault();if(!name.trim())return;onAdd({id:crypto.randomUUID(),userId,date,meal:selected,name:name.trim(),nutrients:values,source:'manual'});setName('');setValues(zero());}}>
 <label>Meal name<input type="text" maxLength={100} required placeholder="e.g. Hostel dal & rice" value={name} onChange={e=>setName(e.target.value)}/></label>
 <label>Meal<select value={selected} onChange={e=>setSelected(e.target.value as Meal)}>{MEALS.map(m=><option key={m}>{m}</option>)}</select></label><MacroFields values={values} onChange={setValues}/>
 <div className="form-actions"><button className="secondary" type="submit">Add to daily log</button><button className="primary" type="button" onClick={onSave} disabled={!pending||saving}>{saving?'Saving…':'Save batch'}</button></div>
 </form><button className="text-button" onClick={()=>{setName('Sample hostel breakfast');setSelected('Breakfast');setValues({kcal:420,protein:18,carbs:55,fat:15,fiber:6});}}>Fill sample meal</button><p className="note">Figures are user-entered or demo estimates. Draft logs update remaining goals immediately; save together when ready.</p>
 </section>;
}
export function GoalEditor({goal,onSave,onClose}:{goal:UserGoal;onSave:(g:UserGoal)=>Promise<void>;onClose:()=>void}){
 const [targets,setTargets]=useState(goal.targets),[alloc,setAlloc]=useState(Object.fromEntries(MEALS.map(m=>[m,goal.allocation[m]*100])) as Record<Meal,number>),[err,setErr]=useState(''),[saving,setSaving]=useState(false);
 const [age,setAge]=useState(21),[height,setHeight]=useState(170),[weight,setWeight]=useState(65),[coeff,setCoeff]=useState('5'),[activity,setActivity]=useState(1.4);
 const total=Object.values(alloc).reduce((a,b)=>a+b,0);
 return <div className="modal-backdrop" onClick={onClose}><div className="modal panel" role="dialog" aria-modal="true" aria-label="Edit daily goals" onClick={e=>e.stopPropagation()}><div className="section-top"><h2>Daily goals</h2><button className="secondary" onClick={onClose}>Close</button></div><p className="note">Enter your own targets. Demo values are illustrative, not personalized nutrition guidance.</p>
 <form onSubmit={async e=>{e.preventDefault();if(Math.abs(total-100)>.001){setErr('Meal allocation must total 100%.');return;}setSaving(true);try{await onSave({...goal,targets,allocation:Object.fromEntries(MEALS.map(m=>[m,alloc[m]/100])) as UserGoal['allocation']});onClose();}catch(e){setErr((e as Error).message);}finally{setSaving(false);}}}>
 <MacroFields values={targets} onChange={setTargets}/><h3>Meal allocation</h3><div className="input-grid">{MEALS.map(m=><label key={m}>{m} (%)<input min="0" max="100" required type="number" value={alloc[m]} onChange={e=>setAlloc({...alloc,[m]:Number(e.target.value)})}/></label>)}</div><small>Total: {total}%</small>
 <details><summary>Optional adult maintenance estimate</summary><p className="note">Mifflin–St Jeor resting-energy estimate × selected activity factor; rough maintenance estimate only. Not for under-19s, pregnancy, or medical use. No weight-loss target is generated. Inputs stay on this device.</p>
 <div className="input-grid"><label>Age (19–78)<input type="number" min="19" max="78" value={age} onChange={e=>setAge(+e.target.value)}/></label><label>Height (cm)<input type="number" min="100" max="230" value={height} onChange={e=>setHeight(+e.target.value)}/></label><label>Weight (kg)<input type="number" min="30" max="250" value={weight} onChange={e=>setWeight(+e.target.value)}/></label><label>Equation coefficient<select value={coeff} onChange={e=>setCoeff(e.target.value)}><option value="5">Male coefficient (+5)</option><option value="-161">Female coefficient (−161)</option></select></label><label>Activity factor<select value={activity} onChange={e=>setActivity(+e.target.value)}><option value="1.2">1.2 (low)</option><option value="1.4">1.4 (light)</option><option value="1.6">1.6 (moderate)</option><option value="1.8">1.8 (higher)</option></select></label></div>
 <button type="button" className="secondary" disabled={age<19||age>78||height<100||height>230||weight<30||weight>250} onClick={()=>setTargets({...targets,kcal:Math.round((10*weight+6.25*height-5*age+Number(coeff))*activity)})}>Use maintenance estimate for kcal</button></details>
 {err&&<p className="error">{err}</p>}<button className="primary full" disabled={saving||targets.kcal<=0}>{saving?'Saving…':'Save goals'}</button></form></div></div>;
}
export function Filters({diets,onDiets,allergens,onAllergens,exactOnly,onExact}:{diets:Diet[];onDiets:(d:Diet[])=>void;allergens:string[];onAllergens:(a:string[])=>void;exactOnly:boolean;onExact:(v:boolean)=>void}){
 const dietOptions:Diet[]=['Veg','Jain','High-Protein','Low-Carb'];
 return <div className="filters"><div className="chips">{dietOptions.map(d=><button className={'chip '+(diets.includes(d)?'selected':'')} onClick={()=>onDiets(diets.includes(d)?diets.filter(x=>x!==d):[...diets,d])} aria-pressed={diets.includes(d)} key={d}>{d}</button>)}<label className="check"><input type="checkbox" checked={exactOnly} onChange={e=>onExact(e.target.checked)}/> Exact only</label></div><details><summary>Allergen exclusions {allergens.length?'('+allergens.length+')':''}</summary><div className="chips">{['milk','wheat','egg','soy','peanut','mustard','tree nut','fish','shellfish','sesame'].map(a=><button className={'chip '+(allergens.includes(a)?'selected':'')} key={a} onClick={()=>onAllergens(allergens.includes(a)?allergens.filter(x=>x!==a):[...allergens,a])} aria-pressed={allergens.includes(a)}>{a}</button>)}</div><small className="note">Demo ingredients only; real allergy safety requires restaurant confirmation and cross-contact controls.</small></details></div>;
}
