const $=s=>document.getElementById(s),sheet=$('sheet')
const data=[
 ['Rajma rice bowl',0,109,515,19,81,13,12,1],
 ['Paneer tikka',1,149,340,25,13,22,3,1],
 ['Chicken tikka rice',1,169,540,36,62,16,4,0],
 ['Moong dal chilla',2,99,320,20,42,8,8,1],
 ['Idli & sambar',2,79,315,11,56,5,6,1],
 ['Paneer kathi roll',1,139,455,22,48,20,5,1],
 ['Plain dahi',0,29,94,6,7,4,0,1],
 ['Masala eggs',1,39,148,13,1,10,0,0],
 ['Sprout chaat',2,49,124,9,18,2,6,1]]
const kitchens=['Rajma House','Tandoor Club','The Chilla Co.'],fees=[20,25,15],labels=['Calories','Protein','Carbs','Fat','Fibre'],colors=['#fa6627','#158258','#e4a226','#8971c6','#5186c1']
const meals=[['Mess breakfast · paratha & curd',440,14,62,15,5],['Mess lunch · dal, rice & roti',650,23,103,16,12],['Canteen snack · sandwich',360,13,43,15,4],['Mess lunch · rajma & rice',520,18,82,13,11],['Evening snack · samosa & tea',300,7,39,13,3]]
let goal,limit,log,lines,veg,protein,side,cheap,timer
const sum=rows=>labels.map((_,k)=>rows.reduce((a,row)=>a+row[k],0)),mac=i=>data[i].slice(3,8),total=ids=>sum(ids.map(mac)),point=ids=>total(ids)[0],upper=ids=>ids.reduce((a,i)=>a+Math.ceil(data[i][3]*1.12),0),left=()=>goal.map((v,k)=>Math.max(0,v-sum(log.map(l=>l.slice(1)))[k])),price=ids=>ids.reduce((s,i)=>s+data[i][2],0)+[...new Set(ids.map(i=>data[i][1]))].reduce((s,i)=>s+fees[i],0)
const valid=ids=>price(ids)<=limit&&upper(ids)<=left()[0]&&ids.every(i=>!veg||data[i][8])
const shot=i=>'style="--x:'+([.5,50,99.5][i%3])+'%;--y:'+([.5,50,99.5][Math.floor(i/3)])+'%"'
const note=s=>{clearTimeout(timer);$('toast').textContent=s;$('toast').className='show';timer=setTimeout(()=>$('toast').className='',2300)}
function resetDemo(){goal=[2300,86,290,78,32];limit=200;log=meals.slice(0,3);lines=[];veg=protein=side=cheap=false;render()}
function openPanel(title,body,cancel='sheet.close()'){
 $('inner').innerHTML='<div class="row head"><h2>'+title+'</h2><button class="close" aria-label="Close" onclick="'+cancel+'">×</button></div>'+body
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0
}
function change(i,by,inCart=false){
 if(by>0){if(!valid([...lines,i]))return;lines.push(i)}else if(lines.includes(i))lines.splice(lines.indexOf(i),1)
 if(by>0&&!inCart&&i<6&&[6,7,8].some(j=>valid([...lines,j])&&data[j][1]===data[i][1])){render();cart();return}
 render();if(inCart)cart();else if(by>0)note(data[i][0]+' added · ₹'+price(lines)+' total')
}
function step(i,inCart=false){
 const n=lines.filter(x=>x===i).length
 return n?'<div class="step"><button aria-label="Remove one '+data[i][0]+'" onclick="change('+i+',-1,'+inCart+')">−</button><span>'+n+'</span><button aria-label="Add another '+data[i][0]+'" '+(!valid([...lines,i])?'disabled':'')+' onclick="change('+i+',1,'+inCart+')">+</button></div>':'<button class="add" onclick="change('+i+',1,'+inCart+')">Add ＋</button>'
}
function fit(i){const a=mac(i),r=left().map((v,k)=>Math.max(0,v-total(lines)[k]));return [.4,.2,.2,.2].reduce((s,w,k)=>s+w*Math.abs(a[k+1]-r[k+1])/Math.max(1,r[k+1]),0)}
function render(){
 const r=left(),cost=price(lines),reserved=upper(lines),money=limit-cost
 $('bag').textContent='Cart ('+lines.length+')'+(lines.length?' · ₹'+cost:'')
 $('bar').innerHTML='<div class="meter"><div class="budget"><div class="row"><span class="label">Order budget</span><button class="link" onclick="budget()">Edit</button></div><b>₹'+limit+'</b><small>'+(lines.length?(money<0?'₹'+(-money)+' over budget':'₹'+money+' left after cart'):'Includes all fees')+'</small></div><div class="energy"><div class="row"><span class="label">Left today</span><button class="link" onclick="goals()">Goals</button></div><b>'+r[0]+' <span>kcal</span></b><small>'+(lines.length?'Up to '+reserved+' kcal in cart':log.length+' meals logged')+'</small></div><div class="macros">'+r.slice(1).map((n,k)=>'<div class="macro"><span class="label">'+labels[k+1]+'</span><b>'+n+'g</b><div class="track"><i style="background:'+colors[k+1]+';width:'+Math.min(100,100*(goal[k+1]-n)/Math.max(1,goal[k+1]))+'%"></i></div><small>left of '+goal[k+1]+'g</small></div>').join('')+'</div></div>'
 $('filters').innerHTML=[['Meals',!side,'side=false'],['Sides',side,'side=true'],['Veg only',veg,'veg=!veg'],['20g+ protein',protein,'protein=!protein']].map(([name,on,fn])=>'<button class="chip '+(on?'selected':'')+'" aria-pressed="'+on+'" onclick="'+fn+';render()">'+name+'</button>').join('')
 $('sort').textContent=cheap?'⇅  Lowest price':'⇅  Best macro fit'
 let ids=data.map((_,i)=>i).filter(i=>(i>=6)===side&&valid([...lines,i])&&(!protein||data[i][4]>=20))
 const inc=i=>price([...lines,i])-cost
 ids.sort((a,b)=>cheap?inc(a)-inc(b):fit(a)-fit(b))
 $('menu').innerHTML=ids.map(i=>{
  const [name,k,p,c,pr,,,f,v]=data[i]
  return '<article class="dish"><button aria-label="Details for '+name+'" class="photo" '+shot(i)+' onclick="details('+i+')"><span class="stamp"><i class="veg '+(v?'':'nv')+'"></i>'+(v?'Veg':'Non-veg')+'</span></button><div class="info"><h3>'+name+'</h3><small>'+kitchens[k]+' · '+(i<6?'1 serving':'1 side')+'</small><div class="meta"><span class="protein">'+pr+'g protein</span><span>~'+c+' kcal</span><button class="link" onclick="details('+i+')">Details</button></div><div class="row line"><div><b class="price">'+(lines.length?'+':'')+'₹'+inc(i)+'</b><small>'+(lines.length?'Added cost':'Delivered')+' · ₹'+p+(inc(i)>p?' + ₹'+(inc(i)-p)+' fees':' · no extra fee')+'</small></div>'+step(i)+'</div></div></article>'
 }).join('')||'<div class="panel empty"><h3>'+(valid(lines)?'No matching '+(side?'sides':'meals'):'Your cart needs a change')+'</h3><p>'+(valid(lines)?(lines.length?'Check your cart or try a different filter.':'Try another filter or edit your order budget.'):'Review the budget, vegetarian filter or calorie estimate before adding more.')+'</p><button class="light" onclick="budget()">Edit budget</button> '+(lines.length?'<button class="dark" onclick="cart()">Review cart</button>':'')+'</div>'
}
function details(i){
 const [name,k,p,c]=data[i],a=price([...lines,i]),m=total([...lines,i])
 openPanel(name,'<div class="photo" '+shot(i)+'></div><p>'+kitchens[k]+' · ₹'+p+' per serving</p><div class="totals">'+mac(i).map((x,j)=>'<div class="row"><span>'+labels[j]+'</span><b>'+x+(j?' g':' kcal')+'</b></div>').join('')+'</div><small>Illustrative estimate of '+Math.floor(c*.88)+'–'+Math.ceil(c*1.12)+' kcal. The demo uses the upper estimate for matching. Confirm ingredients and allergens directly with the restaurant.</small><h3>With this serving</h3><p>₹'+a+' including fees · '+m[1]+'g protein · up to '+upper([...lines,i])+' kcal in your cart.</p><button class="primary wide" onclick="sheet.close();change('+i+',1)">Add to cart</button>')
}
function field(name,value,id,min=0,max=10000){return '<label class="field">'+name+'<input required type="number" min="'+min+'" max="'+max+'" value="'+value+'" id="'+id+'"></label>'}
function budget(){openPanel('Order budget','<p>Set the most you want to pay, including delivery, packaging and taxes.</p><div class="chips">'+[120,150,180,200,250].map(n=>'<button class="chip" onclick="document.getElementById(\'rupees\').value='+n+'">₹'+n+'</button>').join('')+'</div><form onsubmit="event.preventDefault();limit=Number(rupees.value);sheet.close();render()">'+field('Maximum total (₹)',limit,'rupees',1)+'<small>In this demo, each kitchen has one flat fee for the full order.</small><button class="primary wide">Apply budget</button></form>')}
function goals(){openPanel('Daily goals','<p>Sample targets for this demo. Use the fictional profile when testing on campus.</p><form id="gform"><div class="pair">'+goal.map((v,i)=>field(labels[i]+(i?' (g)':' (kcal)'),v,'g'+i,1)).join('')+'</div><button class="primary wide">Save goals</button></form>');$('gform').onsubmit=e=>{e.preventDefault();goal=goal.map((_,i)=>+$('g'+i).value);sheet.close();render()}}
function logs(){openPanel('Today’s meal log','<small>Sample day at PEC Chandigarh · '+sum(log.map(a=>a.slice(1)))[0]+' kcal logged</small>'+log.map((l,i)=>'<div class="row item"><div><b>'+l[0]+'</b><small>'+l[1]+' kcal · '+l[2]+'g protein</small></div><button onclick="log.splice('+i+',1);render();logs()">Remove</button></div>').join('')+'<h3>Log a meal</h3><form id="lform"><select aria-label="Meal" id="meal">'+meals.map((m,i)=>'<option value="'+i+'">'+m[0]+'</option>').join('')+'<option value="-1">Other meal</option></select><div class="pair">'+labels.map((n,i)=>field(n+(i?' (g)':' (kcal)'),meals[0][i+1],'l'+i)).join('')+'</div><small>Editable examples only. These portions and values are unverified. Your meal log resets on refresh.</small><button class="primary wide">Log meal</button></form>')
 $('meal').onchange=()=>labels.forEach((_,i)=>$('l'+i).value=meals[+$('meal').value]?.[i+1]??0)
 $('lform').onsubmit=e=>{e.preventDefault();log.push([meals[+$('meal').value]?.[0]||'Other meal',...labels.map((_,i)=>+$('l'+i).value)]);render();sheet.close();note('Meal logged and dinner picks updated')}}
function cart(){
 if(!lines.length)return openPanel('Your cart','<p>Add a meal to see the total with fees and matching sides.</p><button class="dark wide" onclick="sheet.close()">Browse picks</button>')
 const p=price(lines),a=total(lines),ok=valid(lines),base=lines.reduce((s,i)=>s+data[i][2],0)
 let sides=[6,7,8].filter(i=>lines.some(j=>data[j][1]===data[i][1])&&valid([...lines,i])&&!lines.includes(i)).sort((i,j)=>data[j][4]-data[i][4])
 const entry=(i,extra)=>'<div class="row item"><div class="plate"><div class="thumb" '+shot(i)+'></div><div><b>'+data[i][0]+'</b><small>₹'+data[i][2]+' · '+data[i][4]+'g protein each</small></div></div>'+step(i,true)+'</div>'
 openPanel('Your cart',[...new Set(lines)].map(i=>entry(i)).join('')+'<div class="totals"><div class="row"><span>Food</span><span>₹'+base+'</span></div><div class="row"><span>All fees</span><span>₹'+(p-base)+'</span></div><div class="row"><b>Total</b><b>₹'+p+' of ₹'+limit+'</b></div></div><p>About '+a[0]+' kcal · '+a[1]+'g protein · '+a[2]+'g carbs · '+a[3]+'g fat · '+a[4]+'g fibre</p><small>Up to '+upper(lines)+' kcal including estimated portion variation.</small>'+(ok?'':'<p class="warn">This cart exceeds your budget or calorie limit, or conflicts with Veg only. Remove an item or review your settings.</p>')+(sides.length?'<h3>Fits your remaining ₹'+(limit-p)+'</h3><small>Same kitchen, no extra delivery fee</small>'+sides.map(i=>entry(i)).join(''):'')+'<button class="primary wide" '+(ok?'':'disabled')+' onclick="finish()">Confirm demo order · ₹'+p+'</button><button class="light wide" onclick="sheet.close()">Keep browsing</button>')
}
function finish(){if(!valid(lines)||!lines.length)return;openPanel('Demo order confirmed','<div class="hint">₹'+price(lines)+' total · ₹'+(limit-price(lines))+' under budget</div><p>No real order was sent. Log the meal only after eating it.</p><button class="primary wide" onclick="log.push([\'Demo dinner\',...total(lines)]);lines=[];render();sheet.close();note(\'Dinner logged\')">Mark as eaten</button><button class="light wide" onclick="lines=[];render();sheet.close()">Finish without logging</button>')}
resetDemo()
let records=[],trial=null
try{records=JSON.parse(localStorage.getItem('pec-macrofit-test-v1')||'[]')}catch{}
function research(){
 trial=null
 openPanel('PEC campus test','<p>Compare two ways to find dinner. Each person tries a regular menu and MacroFit with different sample budgets. The order alternates between participants.</p><small>For an in-person session, use the same device for all participants. Both menus are simulations. The test uses fictional meal goals.</small><label class="field">In the past seven days, did the final price or nutrition information change what you ordered?<select id="reason"><option value="">Choose an answer</option><option>Price only</option><option>Nutrition only</option><option>Both</option><option>Neither</option><option>Did not order</option><option>Prefer not to say</option></select></label><label class="check"><input type="checkbox" id="consent">I agree to record my answer, task choices, completion times and preference anonymously in this browser. I can quit before saving.</label><button class="primary wide" id="start" disabled>Start two tasks</button><button class="light wide" onclick="results()">View results ('+records.length+')</button>')
 $('reason').onchange=$('consent').onchange=()=>$('start').disabled=!($('reason').value&&$('consent').checked)
 $('start').onclick=()=>{trial={answer:$('reason').value,rounds:[]};round()}
}
function round(){
 const n=records.length,j=trial.rounds.length,smart=(n+j)%2===1,task=(Math.floor(n/2)+j)%2,cap=task?145:180,need=task?18:24
 const match=i=>price([i])<=cap&&data[i][4]>=need
 let ids=[0,1,2,3,4,5]
 if(smart)ids=ids.filter(match).sort((a,b)=>price([a])-price([b]))
 openPanel((smart?'MacroFit':'Regular menu')+' · '+(j+1)+'/2','<div class="hint">Pick one dinner for <b>₹'+cap+' or less including fees</b>, with at least <b>'+need+'g protein</b>.</div><div class="options">'+ids.map(i=>'<button data-id="'+i+'"><b>'+data[i][0]+'</b><small>'+(smart?'₹'+price([i])+' delivered':'₹'+data[i][2]+' + ₹'+fees[data[i][1]]+' fees')+' · '+data[i][4]+'g protein</small></button>').join('')+'<button data-id="-1">I couldn’t find one</button></div><small>Closing the test discards this session.</small>')
 const start=performance.now()
 document.querySelectorAll('[data-id]').forEach(el=>el.onclick=()=>{
  const i=+el.dataset.id
  trial.rounds.push({mode:smart?'MacroFit':'Regular',cap,need,choice:i<0?'No selection':data[i][0],success:i>=0&&match(i),seconds:Math.round((performance.now()-start)/100)/10})
  if(j===0)openPanel('One task left','<p>The budget and protein requirement change for the second task.</p><button class="dark wide" onclick="round()">Start task 2</button>')
  else openPanel('Which menu would you use?','<p>Your answers are saved only when you choose an option below.</p><div class="options">'+['Regular menu','MacroFit','No preference','Neither'].map(x=>'<button onclick="saveTrial(this.textContent)">'+x+'</button>').join('')+'</div><button class="light wide" onclick="research()">Discard this session</button>')
 })
}
function persist(){try{localStorage.setItem('pec-macrofit-test-v1',JSON.stringify(records));return true}catch{return false}}
function saveTrial(pref){if(!trial)return;records.push({...trial,preference:pref});trial=null;const saved=persist();openPanel('Thank you','<p>'+(saved?'Your response is stored on this device.':'Browser storage is unavailable. Export results before leaving this page.')+'</p><button class="dark wide" onclick="research()">Next participant</button><button class="light wide" onclick="results()">View results</button>')}
function results(){
 let body='<p>'+records.length+' completed sessions in this browser. No names or personal meal logs are collected.</p>'
 if(records.length){for(const mode of ['Regular','MacroFit']){
  const a=records.flatMap(r=>r.rounds).filter(r=>r.mode===mode),good=a.filter(t=>t.success),times=good.map(t=>t.seconds).sort((a,b)=>a-b),k=times.length
  body+='<div class="totals"><b>'+mode+'</b><div class="row"><span>Correct choices</span><b>'+k+' / '+a.length+'</b></div><div class="row"><span>Median time when correct</span><b>'+(k?((times[Math.floor(k/2)]+times[Math.floor((k-1)/2)])/2).toFixed(1)+' s':'—')+'</b></div></div>'
 }
 body+='<p>'+records.filter(r=>r.answer==='Both').length+' reported both price and nutrition affected an order. '+records.filter(r=>r.preference==='MacroFit').length+' preferred MacroFit.</p><small>Exploratory usability results only. The tasks use simplified simulated menus. Export before clearing the browser.</small><button class="primary wide" onclick="downloadResults()">Export anonymous results (JSON)</button><button class="light wide" onclick="clearResults()">Clear results</button>'
 }else body+='<p>No completed tests yet.</p>'
 openPanel('Campus results',body+'<button class="light wide" onclick="research()">Back to test</button>')
}
function clearResults(){openPanel('Delete local results?','<p>This removes all saved test sessions from this browser.</p><button class="primary wide" onclick="records=[];persist();results()">Delete all sessions</button><button class="light wide" onclick="results()">Cancel</button>')}
function downloadResults(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(records,null,2)],{type:'application/json'}));a.download='PEC-MacroFit-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
