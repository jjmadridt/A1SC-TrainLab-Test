/* A1SC Unified History — individual record management. */
(function(){
'use strict';
const SOURCES={total:'fitclimb-v1',cycle:'a1sc-cycle-activity-log-v05',run:'a1sc-run-activities-v1',swim:'a1sc-swim-activity-history-v01',triathlon:'a1sc-triathlon-activity-log-v01',triSets:'a1sc-triathlon-strength-sets-v01'};
const tr=(en,es)=>document.getElementById('language-toggle')?.value==='es'?es:en;
const read=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return value===null?fallback:value;}catch(e){return fallback;}};
const array=v=>Array.isArray(v)?v:[];
const str=v=>v==null?'':String(v);
const weekdayLabel=v=>{const en=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];const es=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];const i=en.indexOf(str(v));return i<0?str(v):tr(en[i],es[i]);};
const safeDate=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d:null;};
const dateOf=(v,fallback)=>safeDate(v)||safeDate(fallback);
const formatDuration=seconds=>{const n=Number(seconds);if(!Number.isFinite(n)||n<0)return '';const m=Math.floor(n/60),s=Math.round(n%60);return m+'m'+(s?' '+s+'s':'');};
function totalDetail(s,tb){
 const name=str(s.name),minutes=Number(s.count);
 if(name==='Stationary bike'){
 const u=tb?.distanceUnits?.[name]==='mi'?'mi':'km',factor=u==='mi'?1.609344:1;
 const types={spinning:tr('Spinning','Spinning'),endurance:tr('Endurance','Resistencia aeróbica'),intervals:tr('Intervals','Intervalos'),power:tr('Power / Resistance','Potencia / Resistencia'),recovery:tr('Recovery','Recuperación'),mixed:tr('Mixed','Mixto')};
 return [tr('Stationary bike','Bicicleta estática'),formatDuration(minutes*60),s.bikeDistanceKm!=null?Number((s.bikeDistanceKm/factor).toFixed(2))+' '+u:'',s.bikeDistanceKm!=null&&minutes>0?Number((s.bikeDistanceKm/factor*60/minutes).toFixed(1))+' '+(u==='mi'?'mph':'km/h'):'',types[s.bikeType],s.bikeRpe!=null?'RPE '+s.bikeRpe+'/10':''].filter(Boolean).join(' · ');
 }
 if(name==='Outdoor ride'){
  const unit=tb?.distanceUnits?.[name]==='mi'?'mi':'km';
  const km=Number(s.weight),distance=Number.isFinite(km)?Number((unit==='mi'?km/1.609344:km).toFixed(2)):null;
  const duration=Number.isFinite(minutes)?Math.floor(minutes/60)+'h '+Math.round(minutes%60)+'m':'';
  const extras=[];
  if(s.elevationGainM!=null)extras.push('↑'+Number((unit==='mi'?s.elevationGainM/0.3048:s.elevationGainM).toFixed(unit==='mi'?0:1))+' '+(unit==='mi'?'ft':'m'));
  const avg=s.rideSpeedManual&&s.averageSpeedKmh!=null?Number(s.averageSpeedKmh):Number.isFinite(km)&&km>=0&&Number.isFinite(minutes)&&minutes>0?km/(minutes/60):(s.averageSpeedKmh!=null?Number(s.averageSpeedKmh):null);
  if(avg!=null&&Number.isFinite(avg))extras.push(Number((unit==='mi'?avg/1.609344:avg).toFixed(1))+' '+(unit==='mi'?'mph':'km/h'));
  return tr('Outdoor ride','Rodada al aire libre')+' · '+[duration,distance!==null?distance+' '+unit:'',...extras,s.rideRpe!=null?'RPE '+s.rideRpe+'/10':''].filter(Boolean).join(' · ');
 }
 if(name==='Elliptical warm-up'){
  const km=Number(s.weight),unit=tb?.distanceUnits?.[name]==='mi'?'mi':'km';
  const distance=Number.isFinite(km)&&km>0?(unit==='mi'?km/1.609344:km):null;
  const distanceText=distance===null?'':Number(distance.toFixed(2))+' '+unit;
  return name+' · '+[Number.isFinite(minutes)?formatDuration(minutes*60):'',distanceText].filter(Boolean).join(' · ');
 }
 const unit=str(s.unit);const load=Number(s.weight);const kg=tb?.settings?.unit==='kg';
 return name+' · '+(load>0?Number((kg?load/2.2046226218:load).toFixed(2))+' '+(kg?'kg':'lb')+' × ':'')+str(s.count)+' '+unit;
}
// Read-only, interval-bounded BLE heart-rate statistics. Never attribute a full day's HR to one exercise.
const HR_JOURNAL_KEY='a1sc-trainlab-hr-journal-v01';
function hrForRecord(record){
 const all=array(read(HR_JOURNAL_KEY,[]));
 const aliases={total:['total body'],cycle:['cycle','indoor cycle'],run:['run'],swim:['swim'],triathlon:['triathlon']}[record.discipline]||[];
 const start=Number(record.hrStart),end=Number(record.hrEnd);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<=0||end<=start||end-start>86400000)return {lines:[],note:tr('Precise exercise timing unavailable; HR cannot be reliably attributed.','Sin horario preciso del ejercicio; no es posible atribuir la FC con fiabilidad.')};
 const samples=all.filter(x=>x&&x.type==='sample'&&Number(x.at)>=start&&Number(x.at)<=end&&aliases.some(a=>str(x.module).toLowerCase().includes(a))&&Number.isFinite(x.bpm)&&x.bpm>=30&&x.bpm<=250);
 if(!samples.length)return {lines:[],note:tr('No HR samples recorded during this exercise.','Sin muestras de FC durante este ejercicio.')};
 const vals=samples.map(x=>x.bpm);
 return {lines:[tr('Average HR: ','FC promedio: ')+Math.round(vals.reduce((a,b)=>a+b,0)/vals.length)+' BPM',tr('Maximum HR: ','FC máxima: ')+Math.max(...vals)+' BPM',tr('Samples: ','Muestras: ')+vals.length],note:tr('Based only on BLE samples within the recorded exercise interval.','Solo muestras BLE dentro del intervalo registrado del ejercicio.')};
}
// Session volume calculated from the same saved Total Body resistance-set records.
function weightMoved(sets,tb){
 let pounds=0,count=0;
 for(const x of sets){
  const unit=str(x.unit).trim().toLowerCase();
  const name=str(x.name).trim().toLowerCase();
  const w=Number(x.weight);
  // A completed Farmer carry counts its saved total load exactly once per set.
  // Ignore its time, distance and equipment label; do not infer a per-hand multiplier.
  if(name==='farmer carry'||name==='caminata del granjero'){
   if(Number.isFinite(w)&&w>0){pounds+=w;count++;}
   continue;
  }
  // All other resistance work uses recorded repetitions only.
  if(!['reps','per side','per leg'].includes(unit))continue;
  const r=Number(x.count);
  if(!Number.isFinite(w)||!Number.isFinite(r)||w<=0||r<=0)continue;
  // Saved dumbbell weight already represents the logged load. Do not double it
  // simply because the equipment label says "weight per hand".
  // A per-side/per-leg count explicitly represents repetitions on each side.
  const sides=(unit==='per side'||unit==='per leg')?2:1;
  pounds+=w*r*sides;count++;
 }
 const unit=tb?.settings?.unit==='kg'?'kg':'lb';
 const value=unit==='kg'?pounds/2.2046226218:pounds;
 const locale=document.documentElement.lang==='es'?'es-MX':'en-US';
 return {label:tr('Total Weight Moved','Peso total movido'),value:new Intl.NumberFormat(locale,{minimumFractionDigits:0,maximumFractionDigits:1}).format(value)+' '+unit,count};
}
// Exact storage snapshots guard against stale index operations, including duplicate legacy records.
const ref=(source,index,raw,label='',nested=null)=>({source,index,raw,label,nested,snapshot:localStorage.getItem(SOURCES[source]),mirror:source==='triathlon'&&nested!==null?localStorage.getItem(SOURCES.triSets):null});
const entryOf=x=>x.nested===null?x.raw:x.raw.sets[x.nested];
const excluded=x=>entryOf(x)?.excludedFromProgress===true;
const triSetDetail=x=>str(x.exercise)+' · '+(x.exercise==='Side plank'?str(x.reps)+' s':str(x.weightLb)+' lb × '+str(x.reps));
function strictRead(raw,fallback){return raw===null?fallback:JSON.parse(raw);}
function mutateHistory(x,operation,patch){
 const key=SOURCES[x.source],original=localStorage.getItem(key);
 if(original!==x.snapshot)throw Error('stale');
 const parsed=strictRead(original,x.source==='total'?{}:[]),list=x.source==='total'?parsed.logs:parsed;
 if(!Array.isArray(list)||JSON.stringify(list[x.index])!==JSON.stringify(x.raw))throw Error('stale');
 const next=list.slice(),r=list[x.index],old=entryOf(x);
 const change=v=>operation==='delete'?null:operation==='exclude'?{...v,excludedFromProgress:!excluded(x)}:{...v,...patch,historyCorrected:true};
 let mirrorNext=null,mirrorRaw=null;
 if(x.nested!==null){
  const sets=r.sets.slice(),v=change(old);if(v===null)sets.splice(x.nested,1);else sets[x.nested]=v;
  next[x.index]={...r,sets};
  mirrorRaw=localStorage.getItem(SOURCES.triSets);if(mirrorRaw!==x.mirror)throw Error('stale');
  const mirror=strictRead(mirrorRaw,[]);if(!Array.isArray(mirror))throw Error('invalid');
  if(old.id){if(list.flatMap(a=>array(a?.sets)).filter(a=>a?.id===old.id).length!==1)throw Error('ambiguous');const matches=mirror.map((m,i)=>m?.id===old.id?i:-1).filter(i=>i>=0);if(matches.length>1)throw Error('ambiguous');
   if(matches.length){mirrorNext=mirror.slice();const i=matches[0],v=change(mirror[i]);if(v===null)mirrorNext.splice(i,1);else mirrorNext[i]=v;}}
 }else{const v=change(r);if(v===null)next.splice(x.index,1);else next[x.index]=v;}
 const output=x.source==='total'?{...parsed,logs:next}:next;
 // Do not discard completed session metadata, body measurements, plans, or HR journal.
 // A mirrored Triathlon set is changed in both stores; roll back the first write if the second fails.
 if(mirrorNext!==null){localStorage.setItem(SOURCES.triSets,JSON.stringify(mirrorNext));try{localStorage.setItem(key,JSON.stringify(output));}catch(e){try{if(mirrorRaw===null)localStorage.removeItem(SOURCES.triSets);else localStorage.setItem(SOURCES.triSets,mirrorRaw);}catch(rollback){throw Error('rollback');}throw e;}}
 else localStorage.setItem(key,JSON.stringify(output));
 if(x.source==='total')window.TrainLabHistoryReloadTotal(output);
 if(x.source==='cycle')window.TrainLabHistoryReloadCycle(next);
 if(x.source==='run')window.TrainLabHistoryReloadRun(next);
 if(x.source==='triathlon'||x.source==='triSets')window.TrainLabHistoryClearTriUndo();
}
function correctionSpec(x){
 const r=entryOf(x),fields=[];const add=(key,en,es,value,min=0,integer=false,max=1e7)=>fields.push({key,label:tr(en,es),value,min:integer?Math.ceil(min):min,integer,max});
 const t=x.source;
 if(t==='total'){
  if(r.name==='Stationary bike'){if(r.bikeDistanceKm!=null)add('bikeDistanceKm','Distance (km)','Distancia (km)',r.bikeDistanceKm);if(r.bikeRpe!=null)add('bikeRpe','Effort (RPE 1–10)','Esfuerzo (RPE 1–10)',r.bikeRpe,1,true,10);}
  if(r.name!=='Stationary bike'&&r.name!=='Side plank')add('weight',r.unit==='minutes'?'Distance (km)':'Weight (lb)',r.unit==='minutes'?'Distancia (km)':'Peso (lb)',r.weight);
  add('count',r.unit==='minutes'?'Duration (minutes)':r.unit?.includes('seconds')?'Duration (seconds)':'Repetitions',r.unit==='minutes'?'Duración (minutos)':r.unit?.includes('seconds')?'Duración (segundos)':'Repeticiones',r.count,0.01,r.unit!=='minutes');
  if(r.name==='Outdoor ride'&&r.rideRpe!=null)add('rideRpe','Effort (RPE 1–10)','Esfuerzo (RPE 1–10)',r.rideRpe,1,true,10);
  if(r.name==='Outdoor ride'&&r.rideSpeedManual)add('averageSpeedKmh','Reported average speed (km/h)','Velocidad promedio reportada (km/h)',r.averageSpeedKmh,0.01);
  if(r.name==='Outdoor ride'&&r.elevationGainM!=null)add('elevationGainM','Elevation gain (m)','Desnivel (m)',r.elevationGainM);
 }else if(t==='cycle'){add('actualSeconds','Duration (minutes)','Duración (minutos)',Number(r.actualSeconds??Number(r.actualMinutes)*60)/60,0.01,false,1440);if(r.rpe!=null)add('rpe','Effort (RPE 1–10)','Esfuerzo (RPE 1–10)',r.rpe,1,true,10);}
 else if(t==='swim'){add('distance','Distance ('+str(r.unit)+')','Distancia ('+str(r.unit)+')',r.distance,0,true);add('completedSets','Completed sets','Series completadas',r.completedSets,0,true);add('durationSeconds','Duration (minutes)','Duración (minutos)',Number(r.durationSeconds)/60,0,false,1440);}
 else if(t==='run'){
  const labels={minutes:['Duration (minutes)','Duración (minutos)'],distance:['Distance ('+str(r.data?.unit||r.unit||'km')+')','Distancia ('+str(r.data?.unit||r.unit||'km')+')'],incline:['Incline (%)','Inclinación (%)'],cycles:['Cycles','Ciclos'],peak:['Peak (seconds)','Pico (segundos)'],recovery:['Recovery (seconds)','Recuperación (segundos)'],sets:['Sets','Series'],seconds:['Seconds per set','Segundos por serie'],reps:['Repetitions','Repeticiones'],weight:['Weight (kg)','Peso (kg)'],completedSeconds:['Timer elapsed (seconds)','Tiempo registrado (segundos)']};
  for(const [k,v] of Object.entries(r.data||{})){if(!labels[k]||v===''||v==null||(k==='completedSeconds'&&(r.kind==='run'||(!r.kind&&r.data?.minutes!=null))))continue;add(k,...labels[k],v,['minutes','cycles','peak','recovery','sets','seconds','reps'].includes(k)?0.01:0,['cycles','sets','reps'].includes(k));}
 }else if(t==='triSets'||x.nested!==null){if(r.exercise!=='Side plank')add('weightLb','Weight (lb)','Peso (lb)',r.weightLb);add('reps',r.exercise==='Side plank'?'Seconds per side':'Repetitions',r.exercise==='Side plank'?'Segundos por lado':'Repeticiones',r.reps,1,true);}
 else if(t==='triathlon'){const d=r.details||{};if(d.distance!==''&&d.distance!=null)add('distance','Distance ('+str(d.distanceUnit)+')','Distancia ('+str(d.distanceUnit)+')',d.distance);if(d.durationMin!==''&&d.durationMin!=null)add('durationMin','Duration (minutes)','Duración (minutos)',d.durationMin);if(d.rpe!==''&&d.rpe!=null)add('rpe','Effort (RPE 1–10)','Esfuerzo (RPE 1–10)',d.rpe,1,true,10);}
 return fields;
}
function correctionPatch(x,values){
 const r=entryOf(x),t=x.source;
 if(t==='total'){if(r.name==='Outdoor ride'&&!r.rideSpeedManual)values.averageSpeedKmh=(values.weight??r.weight)/((values.count??r.count)/60);if(r.timerRecordedSeconds!=null&&values.count!==r.count)values.timerRecordedSeconds=null;return values;}
 if(t==='cycle'){values.actualSeconds=Math.round(values.actualSeconds*60);values.actualMinutes=Math.floor(values.actualSeconds/60);return values;}
 if(t==='swim'){values.durationSeconds=Math.round(values.durationSeconds*60);if(!values.distance&&!values.completedSets&&!values.durationSeconds)throw Error('invalid');return values;}
 if(t==='run'){const data={...r.data};for(const [k,v] of Object.entries(values))data[k]=String(v);let duration=r.durationSeconds,distance=r.distance,pace=r.pace;if(r.kind==='run'||(!r.kind&&data.minutes!=null)){if(values.minutes!=null&&Number(values.minutes)!==Number(r.data?.minutes))duration=Math.round(Number(data.minutes)*60);else if(values.completedSeconds!=null&&Number(values.completedSeconds)!==Number(r.data?.completedSeconds))duration=Number(values.completedSeconds);else if(!Number.isFinite(Number(duration))||Number(duration)<=0)duration=Math.round(Number(data.minutes)*60);distance=Number(data.distance)||0;const km=distance*(data.unit==='mi'?1.609344:1);const seconds=km>0?Math.round(duration/km):0;pace=seconds?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} /km`:'';}else if(values.completedSeconds!=null)duration=values.completedSeconds;return {data,durationSeconds:duration,distance,pace};}
 if(t==='triathlon'&&x.nested===null){const details={...r.details};for(const [k,v] of Object.entries(values))details[k]=String(v);if(!Number(details.distance)&&!Number(details.durationMin))throw Error('invalid');return {details};}
 return values;
}
function manageRow(x,refresh){
 const row=document.createElement('div');row.className='uh-manage';row.style.cssText='border:1px solid #36536b;border-radius:10px;padding:10px;margin:8px 0;display:grid;gap:8px';
 const title=document.createElement('strong');title.textContent=x.label||tr('Manage this activity','Administrar esta actividad');row.append(title);
 if(excluded(x)){const label=document.createElement('small');label.textContent=tr('Excluded from progress','Excluido del progreso');label.style.color='#f5c87e';row.append(label);}
 const menu=document.createElement('details');const summary=document.createElement('summary');summary.textContent=tr('Manage record','Administrar registro');menu.append(summary);row.append(menu);
 const controls=document.createElement('div');controls.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin-top:8px';menu.append(controls);
 const btn=(text,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;b.style.minHeight='40px';return b;};
 const msg=document.createElement('p');msg.setAttribute('role','status');msg.style.margin='0';row.append(msg);
 const apply=(op,patch)=>{try{mutateHistory(x,op,patch);refresh();}catch(e){msg.textContent=e.message==='rollback'?tr('Storage error. Check your records before continuing.','Error de almacenamiento. Revisa tus registros antes de continuar.'):tr('No change saved. Reopen History and try again.','No se guardó el cambio. Abre Historial de nuevo e inténtalo.');}};
 const spec=correctionSpec(x);if(spec.length)controls.append(btn(tr('Correct entry','Corregir registro'),()=>{
  if(menu.querySelector('form'))return;const form=document.createElement('form');form.style.cssText='display:grid;gap:8px;margin-top:10px';
  const fields=spec.map(f=>{const l=document.createElement('label');l.textContent=f.label;const input=document.createElement('input');input.type='number';input.required=true;input.min=String(f.min);input.max=String(f.max);input.step=f.integer?'1':'any';input.value=Number.isFinite(Number(f.value))?String(f.value):'';l.append(input);form.append(l);return [f,input];});
  const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap';const save=btn(tr('Save correction','Guardar corrección'),()=>{});save.type='submit';actions.append(save,btn(tr('Cancel','Cancelar'),()=>form.remove()));form.append(actions);
  form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const values={};for(const [f,input] of fields){const v=Number(input.value);if(input.value===''||!Number.isFinite(v)||v<f.min||v>f.max||(f.integer&&!Number.isInteger(v)))return;values[f.key]=v;}try{apply('correct',correctionPatch(x,values));}catch(e){msg.textContent=tr('Check the entered values.','Revisa los valores ingresados.');}};menu.append(form);
 }));
 controls.append(btn(excluded(x)?tr('Include in progress','Incluir en progreso'):tr('Exclude from progress','Excluir del progreso'),()=>apply('exclude')));
 const del=btn(tr('Delete entry','Eliminar registro'),async()=>{if(await window.TrainLabConfirmDelete(tr('Permanently delete this one entry? This cannot be undone.','¿Eliminar permanentemente este registro? No se puede deshacer.')))apply('delete');});del.style.color='#ff92a9';controls.append(del);return row;
}

// Empty completed sessions are metadata, not exercise records. Delete only the
// selected metadata row, with the same stale-data guard as individual entries.
function isEmptyTriStrength(r){
 return r?.discipline==='Strength'&&(r.sets==null||(Array.isArray(r.sets)&&r.sets.length===0));
}
function deleteEmptySession(x){
 if(x.source==='triathlon'){
  if(!isEmptyTriStrength(x.raw))throw Error('invalid');
  mutateHistory(x,'delete');return;
 }
 if(x.source!=='total')throw Error('invalid');
 const key=SOURCES.total,raw=localStorage.getItem(key);
 if(raw!==x.snapshot)throw Error('stale');
 const db=strictRead(raw,{});
 if(!Array.isArray(db.completed)||!Array.isArray(db.logs)||JSON.stringify(db.completed[x.index])!==JSON.stringify(x.raw))throw Error('stale');
 if(db.logs.some(r=>r&&str(r.day)===str(x.raw.day)&&str(r.session)===str(x.raw.session)))throw Error('not empty');
 const next={...db,completed:db.completed.filter((_,i)=>i!==x.index)};
 localStorage.setItem(key,JSON.stringify(next));
 window.TrainLabHistoryReloadTotal(next);
}
function deleteSession(r){
 if(r.discipline==='total'){
  const x=r.sessionRef||r.manage?.[0],raw=localStorage.getItem(SOURCES.total);
  if(!x||raw!==x.snapshot)throw Error('stale');
  const db=strictRead(raw,{});if(!Array.isArray(db.logs))throw Error('invalid');
  const match=v=>v&&str(v.day)+'|'+str(v.session)===r.sourceSessionKey;
  const next={...db,logs:db.logs.filter(v=>!match(v)),completed:array(db.completed).filter(v=>!match(v))};
  localStorage.setItem(SOURCES.total,JSON.stringify(next));window.TrainLabHistoryReloadTotal(next);return;
 }
 const x=r.wholeRef||r.manage?.[0];if(!x)throw Error('invalid');
 if(x.source==='triathlon'&&x.raw.discipline==='Strength'){
  const key=SOURCES.triathlon,raw=localStorage.getItem(key),mirrorRaw=localStorage.getItem(SOURCES.triSets);
  if(raw!==x.snapshot||mirrorRaw!==r.mirrorSnapshot)throw Error('stale');
  const list=strictRead(raw,[]),mirror=strictRead(mirrorRaw,[]);
  if(!Array.isArray(list)||!Array.isArray(mirror)||JSON.stringify(list[x.index])!==JSON.stringify(x.raw))throw Error('stale');
  const ids=array(x.raw.sets).map(v=>v?.id).filter(Boolean);
  if(new Set(ids).size!==ids.length||ids.some(id=>list.flatMap(v=>array(v?.sets)).filter(v=>v?.id===id).length!==1||mirror.filter(v=>v?.id===id).length>1))throw Error('ambiguous');
  // Refuse ambiguous legacy mirrors rather than delete unrelated sets.
  if(array(x.raw.sets).some(v=>!v?.id)&&mirror.length)throw Error('ambiguous');
  const next=mirror.filter(v=>!ids.includes(v?.id));
  localStorage.setItem(SOURCES.triSets,JSON.stringify(next));
  try{localStorage.setItem(key,JSON.stringify(list.filter((_,i)=>i!==x.index)));}catch(e){if(mirrorRaw===null)localStorage.removeItem(SOURCES.triSets);else localStorage.setItem(SOURCES.triSets,mirrorRaw);throw e;}
  window.TrainLabHistoryClearTriUndo();return;
 }
 mutateHistory(x,'delete');
}
function sessionDeleteControl(r,refresh){
 const wrap=document.createElement('div'),b=document.createElement('button'),msg=document.createElement('p');
 b.type='button';b.className='full';b.style.cssText='min-height:44px;color:#ff92a9';b.textContent=tr('Delete session','Eliminar sesión');msg.setAttribute('role','status');
 b.onclick=async()=>{b.disabled=true;try{if(await window.TrainLabConfirmDelete(tr('Permanently delete this session and all its recorded entries? This cannot be undone.','¿Eliminar permanentemente esta sesión y todos sus registros? No se puede deshacer.'))){deleteSession(r);refresh();}}catch(e){msg.textContent=tr('Could not delete safely. Reopen History and try again.','No se pudo eliminar de forma segura. Abre Historial e inténtalo de nuevo.');}finally{b.disabled=false;}};wrap.append(b,msg);return wrap;
}
function addHistoricalEntry(x,record){
 const key=SOURCES.total,raw=localStorage.getItem(key),db=strictRead(raw,{});
 if(raw!==x.snapshot||!Array.isArray(db.completed)||!Array.isArray(db.logs)||JSON.stringify(db.completed[x.index])!==JSON.stringify(x.raw))throw Error('stale');
 const c=db.completed[x.index],d=safeDate(c.finishedAt);if(!d)throw Error('invalid');
 const next={...db,logs:[...db.logs,{...record,date:d.toISOString().slice(0,10),day:c.day,session:c.session,historyCorrected:true}]};
 localStorage.setItem(key,JSON.stringify(next));window.TrainLabHistoryReloadTotal(next);
}
function addEntryControl(x,refresh){
 const form=document.createElement('form');form.style.cssText='display:grid;gap:8px;margin:12px 0';
 const catalog=window.TrainLabHistoryCatalog();const select=document.createElement('select');
 for(const e of catalog){const o=document.createElement('option');o.value=e[0];o.textContent=e[3];select.append(o);}
 const label=document.createElement('label');label.textContent=tr('Add missing exercise','Añadir ejercicio faltante');label.append(select);form.append(label);
 const fields=document.createElement('div');fields.style.cssText='display:grid;gap:8px';form.append(fields);
 let inputs={};const field=(key,label,min,required=true)=>{const l=document.createElement('label');l.textContent=label;const i=document.createElement('input');i.type='number';i.step='any';i.min=String(min);i.required=required;l.append(i);fields.append(l);inputs[key]=i;};
 function rebuild(){fields.replaceChildren();inputs={};const e=catalog.find(e=>e[0]===select.value),cardio=e[2]==='minutes';field('count',cardio?tr('Duration (minutes)','Duración (minutos)'):e[2].includes('seconds')?tr('Seconds','Segundos'):tr('Repetitions','Repeticiones'),0.01);if(e[0]!=='Side plank')field('weight',cardio?tr('Distance (km)','Distancia (km)'):tr('Weight (lb; 0 for bodyweight)','Peso (lb; 0 para peso corporal)'),0,e[0]!=='Stationary bike'&&e[0]!=='Elliptical warm-up');if(e[0]==='Outdoor ride')field('elevation',tr('Elevation gain (m, optional)','Desnivel (m, opcional)'),0,false);}
 select.onchange=rebuild;rebuild();const save=document.createElement('button');save.type='submit';save.textContent=tr('Save entry','Guardar registro');form.append(save);const msg=document.createElement('small');msg.setAttribute('role','status');form.append(msg);
 form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;const def=catalog.find(e=>e[0]===select.value),[name,equipment,unit]=def,count=Number(inputs.count.value),weight=Number(inputs.weight?.value||0);if(!Number.isFinite(count)||count<=0||!Number.isFinite(weight)||weight<0||(unit!=='minutes'&&!Number.isInteger(count))||(name==='Outdoor ride'&&weight<=0)){msg.textContent=tr('Check values.','Revisa los valores.');return;}const record={name,equipment,unit,count,weight:name==='Stationary bike'?0:weight};if(name==='Stationary bike')Object.assign(record,{bikeDistanceKm:inputs.weight.value===''?null:weight,bikeRpe:null,bikeType:null});if(name==='Outdoor ride'){record.averageSpeedKmh=weight/(count/60);record.rideSpeedManual=false;if(inputs.elevation.value!=='')record.elevationGainM=Number(inputs.elevation.value);}if(!confirm(tr('Add this entry to the original session?','¿Añadir este registro a la sesión original?')))return;try{addHistoricalEntry(x,record);refresh();}catch(e){msg.textContent=tr('No change saved. Reopen History.','No se guardó el cambio. Abre Historial de nuevo.');}};return form;
}
function emptySessionControl(x,refresh){
 const row=document.createElement('div');row.className='uh-empty-session';row.style.cssText='display:grid;gap:8px;margin:8px 0';
 const b=document.createElement('button');b.type='button';b.textContent=tr('Delete empty session','Eliminar sesión vacía');b.style.cssText='min-height:44px;color:#ff92a9';
 const msg=document.createElement('p');msg.setAttribute('role','status');msg.style.margin='0';
 b.onclick=async()=>{b.disabled=true;try{if(await window.TrainLabConfirmDelete(tr('Permanently delete this empty session? No exercise records will be deleted.','¿Eliminar permanentemente esta sesión vacía? No se eliminarán registros de ejercicios.'))){deleteEmptySession(x);refresh();}}catch(e){msg.textContent=tr('No change saved. Reopen History and try again.','No se guardó el cambio. Abre Historial de nuevo e inténtalo.');}finally{b.disabled=false;}};
 row.append(b,msg);return row;
}

function getRecords(){
 const records=[];
 const tb=read(SOURCES.total,{}),logs=array(tb?.logs),done=array(tb?.completed),groups=new Map();
 for(const [index,x] of logs.entries()){if(!x||typeof x!=='object')continue;const key=str(x.day)+'|'+str(x.session);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({raw:x,index});}
 const completedKeys=new Set();
 for(const [index,c] of done.entries()){if(!c||typeof c!=='object')continue;const key=str(c.day)+'|'+str(c.session);completedKeys.add(key);const sets=groups.get(key)||[];const d=dateOf(c.finishedAt,sets[sets.length-1]?.raw.timestamp||sets[sets.length-1]?.raw.date);if(!d)continue;records.push({discipline:'total',date:d,name:tr('Total Body — '+str(c.day),'Cuerpo completo — '+weekdayLabel(c.day)),summary:tr('Completed session','Sesión finalizada')+' · '+sets.length+' '+tr('entries','registros'),details:sets.map(s=>totalDetail(s.raw,tb)),manage:sets.map(s=>ref("total",s.index,s.raw,totalDetail(s.raw,tb))),weightMoved:weightMoved(sets.map(s=>s.raw).filter(x=>!x.excludedFromProgress),tb),sourceSessionKey:key,sessionRef:ref("total",index,c),emptySession:sets.length===0&&Array.isArray(tb.logs)?ref("total",index,c):null,note:''});}
 for(const [key,sets] of groups){if(completedKeys.has(key)||!sets.length)continue;const d=dateOf(sets[sets.length-1].raw.timestamp,sets[sets.length-1].raw.date);if(!d)continue;records.push({discipline:'total',date:d,name:tr('Total Body — '+str(sets[0].raw.day),'Cuerpo completo — '+weekdayLabel(sets[0].raw.day)),summary:tr('Logged workout','Entrenamiento registrado')+' · '+sets.length+' '+tr('entries','registros'),details:sets.map(s=>totalDetail(s.raw,tb)),manage:sets.map(s=>ref("total",s.index,s.raw,totalDetail(s.raw,tb))),weightMoved:weightMoved(sets.map(s=>s.raw).filter(x=>!x.excludedFromProgress),tb),sourceSessionKey:key,note:''});}
 for(const [index,r] of array(read(SOURCES.cycle,[])).entries()){if(!r||typeof r!=='object')continue;const d=dateOf(r.date);if(!d)continue;records.push({discipline:'cycle',manage:[ref('cycle',index,r)],date:d,name:str(r.workoutName||r.workoutId||'Cycle'),summary:[formatDuration(r.actualSeconds??(Number(r.actualMinutes)*60)),r.rpe?'RPE '+r.rpe:'',r.completion==='complete'?tr('Complete','Completo'):r.completion==='partial'?tr('Partial','Parcial'):''].filter(Boolean).join(' · '),details:[r.mode?tr('Mode: ','Modo: ')+str(r.mode):'',r.plannedMinutes!=null?tr('Planned: ','Planeado: ')+str(r.plannedMinutes)+' min':''].filter(Boolean),note:str(r.notes)});}
 for(const [index,r] of array(read(SOURCES.run,[])).entries()){if(!r||typeof r!=='object')continue;const d=dateOf(r.timestamp);if(!d)continue;const fields=r.data&&typeof r.data==='object'?Object.entries(r.data).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>k+': '+str(v)):[];records.push({discipline:'run',manage:[ref('run',index,r)],date:d,name:str(r.exercise||'Run'),summary:[formatDuration(r.durationSeconds),r.distance?str(r.distance)+' '+str(r.unit):'',str(r.pace)].filter(Boolean).join(' · '),details:fields,note:'',hrStart:!r.historyCorrected&&Number(r.durationSeconds)>0?d.getTime()-Number(r.durationSeconds)*1000:undefined,hrEnd:!r.historyCorrected&&Number(r.durationSeconds)>0?d.getTime():undefined});}
 for(const [index,r] of array(read(SOURCES.swim,[])).entries()){if(!r||typeof r!=='object')continue;const d=dateOf(r.savedAt,r.startedAt);if(!d)continue;const ws=array(r.workoutDetails),fallback=array(r.workouts);const spanish=document.getElementById('language-toggle')?.value==='es';const names=ws.length?ws.map(w=>str(spanish?w.es||w.en:w.en||w.es||w.id)):fallback.map(w=>str(w.en||w.name||w.id||''));records.push({discipline:'swim',manage:[ref('swim',index,r)],date:d,name:names.filter(Boolean).join(' + ')||tr('Swim session','Sesión de natación'),summary:[r.environment==='pool'?tr('Pool','Alberca'):r.environment==='open'?tr('Open Water','Aguas abiertas'):str(r.environment),r.distance!=null?str(r.distance)+' '+str(r.unit):'',formatDuration(r.durationSeconds)].filter(Boolean).join(' · '),details:[...ws.map(w=>str(w.category)).filter(Boolean),r.completedSets!=null?tr('Completed sets: ','Series completadas: ')+str(r.completedSets):''],note:str(r.notes),hrStart:dateOf(r.startedAt)?.getTime(),hrEnd:dateOf(r.finishedAt,r.savedAt)?.getTime()});}

 const tri=array(read(SOURCES.triathlon,[])),triSets=array(read(SOURCES.triSets,[]));
 const linked=new Set();
 for(const [index,r] of tri.entries()){
  if(!r||typeof r!=='object')continue;const d=dateOf(r.completedAt);if(!d)continue;
  const sets=array(r.sets);for(const x of sets)if(x?.id)linked.add(x.id);
  const strength=r.discipline==='Strength';
  const refs=strength?sets.map((x,i)=>ref('triathlon',index,r,triSetDetail(x),i)): [ref('triathlon',index,r)];
  records.push({discipline:'triathlon',date:d,name:str(r.exercise||'Triathlon'),summary:strength?sets.length+' '+tr('sets','series'):[r.details?.distance?str(r.details.distance)+' '+str(r.details.distanceUnit):'',r.details?.durationMin?str(r.details.durationMin)+' min':''].filter(Boolean).join(' · '),details:strength?sets.map(triSetDetail):[],manage:refs,wholeRef:ref('triathlon',index,r),mirrorSnapshot:localStorage.getItem(SOURCES.triSets),emptySession:isEmptyTriStrength(r)?ref("triathlon",index,r):null,note:str(r.notes)});
 }
 for(const [index,x] of triSets.entries()){
  if(!x||linked.has(x.id))continue;const d=dateOf(x.timestamp);if(!d)continue;
  records.push({discipline:'triathlon',date:d,name:str(x.exercise),summary:tr('Logged set (not in a saved activity)','Serie registrada (sin actividad guardada)'),details:[],manage:[ref('triSets',index,x,triSetDetail(x))],note:''});
 }
 return records.sort((a,b)=>b.date-a.date);
}
function mount(){const host=document.getElementById('athlete-profile-content');if(!host)return;const existing=document.getElementById('unified-history');if(existing)existing.remove();const section=document.createElement('section');section.id='unified-history';section.className='profile-panel card';const before=document.getElementById('profile-progress');host.insertBefore(section,before||document.getElementById('profile-backup'));
 const state={discipline:'all',period:'30'};
 const labels={all:tr('All','Todos'),total:tr('Total Body','Cuerpo completo'),cycle:'CYCLE',run:'RUN',swim:'SWIM',triathlon:'TRIATHLON'};
 section.innerHTML='<h3>'+tr('Activity History','Historial de actividades')+'</h3><div class="uh-summary"></div><div class="uh-filters"></div><div class="uh-list"></div><p class="uh-note">'+tr('Correct or exclude individual entries. Delete only records you no longer need.','Corrige o excluye registros individuales. Elimina solo los registros que ya no necesites.')+'</p>';
 const share=document.createElement('details');share.id='fuel-progress-sharing';share.style.cssText='margin:0 0 12px;padding:10px;border:1px solid #34516c;border-radius:10px';const shareTitle=document.createElement('summary');shareTitle.style.cursor='pointer';const lab=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.id='fuel-progress-enabled';const api=window.TrainLabFuelLab;check.checked=typeof api?.historyConsent==='function'&&api.historyConsent()==='yes';check.disabled=typeof api?.setHistoryConsent!=='function';lab.style.cssText='display:flex;align-items:center;gap:8px;margin:12px 0;';lab.append(check,document.createTextNode(tr('Automatically include recent training summaries','Incluir automáticamente resúmenes recientes')));function shareStatus(){shareTitle.textContent=tr('FUEL LAB progress sharing','Compartir progreso con FUEL LAB')+' · '+(check.disabled?tr('Update required','Actualización necesaria'):check.checked?tr('On','Activado'):tr('Off','Desactivado'));}shareStatus();check.onchange=()=>{if(check.checked&&!confirm(tr('Send recent performance measurements in a temporary unencrypted link to FUEL LAB?','¿Enviar medidas recientes de rendimiento en un enlace temporal sin cifrar a FUEL LAB?'))){check.checked=false;shareStatus();return;}try{api.setHistoryConsent(check.checked);}catch(_){check.checked=!check.checked;alert(tr('Could not save sharing choice.','No se pudo guardar la opción de compartir.'));}shareStatus();};const info=document.createElement('small');info.textContent=tr('No raw logs, notes or body measurements. Turn off future transfers here; clear previously received progress in FUEL LAB.','Sin registros completos, notas ni medidas corporales. Desactiva futuros envíos aquí; borra el progreso recibido en FUEL LAB.');share.append(shareTitle,lab,info);section.insertBefore(share,section.querySelector('.uh-summary'));

 const summary=section.querySelector('.uh-summary'),filters=section.querySelector('.uh-filters'),list=section.querySelector('.uh-list');
 const tabs=document.createElement('div');tabs.className='uh-tabs';for(const key of Object.keys(labels)){const b=document.createElement('button');b.type='button';b.textContent=labels[key];b.dataset.key=key;b.onclick=()=>{state.discipline=key;render();};tabs.append(b);}filters.append(tabs);
 const period=document.createElement('select');period.setAttribute('aria-label',tr('Date range','Rango de fechas'));for(const [value,label] of [['7',tr('Last 7 days','Últimos 7 días')],['30',tr('Last 30 days','Últimos 30 días')],['90',tr('Last 90 days','Últimos 90 días')],['all',tr('All time','Todo el historial')]]){const o=document.createElement('option');o.value=value;o.textContent=label;period.append(o);}period.value=state.period;period.onchange=()=>{state.period=period.value;render();};filters.append(period);
 function render(){const records=getRecords();const now=Date.now();const visible=records.filter(r=>(state.discipline==='all'||r.discipline===state.discipline)&&(state.period==='all'||(r.date.getTime()<=now&&r.date.getTime()>=now-Number(state.period)*86400000)));summary.textContent=visible.length+' '+tr('activities','actividades')+' · '+new Set(visible.map(r=>r.discipline)).size+' '+tr('disciplines','disciplinas');for(const b of tabs.children){b.classList.toggle('uh-selected',b.dataset.key===state.discipline);b.setAttribute('aria-pressed',String(b.dataset.key===state.discipline));}list.replaceChildren();if(!visible.length){const p=document.createElement('p');p.textContent=tr('No recorded activities for this filter.','No hay actividades registradas para este filtro.');list.append(p);return;}for(const r of visible){const details=document.createElement('details');details.className='uh-entry';if(r.emptySession)details.open=true;const heading=document.createElement('summary');const tag=document.createElement('span');tag.className='uh-tag';tag.textContent=labels[r.discipline];const title=document.createElement('strong');title.textContent=r.name;const date=document.createElement('small');date.textContent=r.date.toLocaleDateString(document.documentElement.lang==='es'?'es-MX':'en-US');const desc=document.createElement('div');desc.className='uh-desc';desc.textContent=(r.manage?.length&&r.manage.every(x=>excluded(x))?tr('Excluded · ','Excluido · '):'')+r.summary+(r.weightMoved?.count?' · '+r.weightMoved.label+': '+r.weightMoved.value:'')+(r.discipline==='total'?r.manage.filter(x=>['minutes','seconds','seconds per side'].includes(str(x.raw.unit))).slice(0,2).map(x=>' · '+x.label).join(''):'');heading.append(tag,title,date,desc);details.append(heading);const body=document.createElement('div');body.className='uh-detail';if(r.details.length){const ul=document.createElement('ul');for(const line of r.details){const li=document.createElement('li');li.textContent=line;ul.append(li);}body.append(ul);}if(r.weightMoved?.count){
 const weight=document.createElement('div');weight.className='uh-weight-moved';
 const strong=document.createElement('strong');strong.textContent=r.weightMoved.label+': '+r.weightMoved.value;
 const small=document.createElement('small');small.textContent=' · '+r.weightMoved.count+' '+tr('weighted sets','series con peso');
 weight.append(strong,small);body.append(weight);
 }
 const refresh=()=>{render();const progress=document.getElementById("profile-progress");if(progress&&typeof window.TrainLabRefreshHistoryProgress==="function")window.TrainLabRefreshHistoryProgress(progress);};
 if(r.manage?.length||r.sessionRef){const editor=document.createElement('details');const title=document.createElement('summary');title.textContent=tr('Edit session','Editar sesión');editor.append(title);for(const item of r.manage||[])editor.append(manageRow(item,refresh));if(r.sessionRef)editor.append(addEntryControl(r.sessionRef,refresh));body.append(editor);}
 body.append(sessionDeleteControl(r,refresh));
 const hrResult=hrForRecord(r);if(hrResult.lines.length||hrResult.note){const heading=document.createElement('h4');heading.textContent=tr('Heart rate (journal)','Frecuencia cardíaca (registro)');body.append(heading);const hrList=document.createElement('ul');for(const line of hrResult.lines){const li=document.createElement('li');li.textContent=line;hrList.append(li);}body.append(hrList);const caveat=document.createElement('small');caveat.textContent=hrResult.note;body.append(caveat);}if(r.note){const p=document.createElement('p');p.textContent=tr('Notes: ','Notas: ')+r.note;body.append(p);}if(!body.childNodes.length)body.textContent=tr('No additional details saved.','No se guardaron más detalles.');if(r.discipline==='total'&&r.sourceSessionKey&&r.manage?.some(x=>!excluded(x))){const use=document.createElement('button');use.type='button';use.className='primary full';use.textContent=tr('Use as new plan','Usar como plan nuevo');use.onclick=()=>{if(typeof window.TrainLabOpenTotalBodyHistoryPicker==='function')window.TrainLabOpenTotalBodyHistoryPicker(r.sourceSessionKey);};body.append(use);}details.append(body);list.append(details);}}
 render();}
 const old=window.renderAthleteProfile;if(typeof old!=='function')return;window.renderAthleteProfile=function(){old.apply(this,arguments);mount();};
})();
