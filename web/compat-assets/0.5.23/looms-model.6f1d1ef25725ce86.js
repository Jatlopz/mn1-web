import {isoWeekInfo} from './iso-calendar.52f5e7405ef404af.js';

const SCALE=1000000n;
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(value)&&!['constructor','prototype','__proto__'].includes(value);
const fail=message=>{throw Error(message||'Datos de Telares no válidos. El original se conserva.');};
export function loomText(value){if(typeof value!=='string'||!value.trim()||value.trim().length>100||/[\x00-\x1f\x7f]/.test(value))fail('Usa un nombre de 1 a 100 caracteres.');return value.trim();}
export function loomNumber(value,{hours=false}={}){if(typeof value!=='string'||!/^\d+(?:[.,]\d{1,6})?$/.test(value.trim()))return null;const n=Number(value.trim().replace(',','.'));return Number.isFinite(n)&&n>=0&&n<=(hours?24:1000000000)?n:null;}
const fixed=value=>{const [whole,fraction='']=value.trim().replace(',','.').split('.');return BigInt(whole)*SCALE+BigInt(fraction.padEnd(6,'0'));};
const ratio=(a,b)=>b===0n?null:Number(a*100000000n/b)/1000000;
export function loomConfigKey(team){if(!safeId(team))fail();return 'mn1.loom.cfg.'+team;}
export function loomWeekKey(team,date){if(!safeId(team))fail();return 'mn1.l.'+team+'.'+isoWeekInfo(date).weekKey;}
export function createLoomConfig(){return {version:1,people:[],benches:[],machines:[]};}
const sacosBenches = [[1,2,3,4,5], [7,8,9,10,11,12], [13,14,15,16,17,18], [6,19,20,21,22,23]];
export function loomNumberFromName(name) {
 const match = /^(?:telar|telares|máquina)\s*[#-]?\s*0*(\d+)$/iu.exec(name.trim());
 return match ? Number(match[1]) : null;
}
export function provisionSacosLooms(config) {
 const next = structuredClone(config);
 for (const [index, numbers] of sacosBenches.entries()) {
  const name = 'Bancada '+(index+1);
  let bench = next.benches.find(b=>b.name.toLowerCase()===name.toLowerCase() || b.id==='sacos-b'+(index+1));
  for (const number of numbers) {
   const id='sacos-t'+number;
   const machine = next.machines.find(m=>m.id===id || loomNumberFromName(m.name)===number);
   if(machine?.benchId) continue;
   if(!bench) {
    bench={id:'sacos-b'+(index+1),name,enabled:true};
    next.benches.push(bench);
   }
   if(machine) machine.benchId=bench.id;
   else next.machines.push({id,name:'Telar '+number,enabled:true,benchId:bench.id,baseTarget:''});
  }
 }
 return normalizeLoomConfig(next);
}
export function weeklyTarget(week,machine) {
 return week.targets?.[machine.id] ?? week.captures.find(r=>r.machineId===machine.id && r.state==='recorded')?.baseTarget ?? machine.baseTarget;
}
export function applyLoomRoster(config,workers){
 if(!Array.isArray(workers))throw Error('No se pudo leer el personal asignado.');
 const people=new Map(config.people.map(person=>[person.id,{...person}]));
 for(const worker of workers){
  const assigned=worker.active===true&&worker.processes.includes('telares');
  if(assigned||people.has(worker.id)){
   people.set(worker.id,{...people.get(worker.id),id:worker.id,name:worker.name,enabled:assigned});
  }
 }
 return normalizeLoomConfig({...config,people:[...people.values()]});
}
export const isLoomPhotoKey=value=>typeof value==='string'&&/^mn1\.loom\.pic\.[a-f0-9]{32}$/.test(value);
export const isLoomPhoto=value=>typeof value==='string'&&value.length<=150000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value);
export function normalizeLoomConfig(raw){
 if(!raw||raw.version!==1||!Array.isArray(raw.people)||!Array.isArray(raw.benches)||!Array.isArray(raw.machines)||raw.people.length>100||raw.benches.length>50||raw.machines.length>100)fail();
 const ids=new Set();const named=value=>{if(!safeId(value.id)||ids.has(value.id)||typeof value.enabled!=='boolean')fail();ids.add(value.id);return {id:value.id,name:loomText(value.name),enabled:value.enabled};};
 const people=raw.people.map(v=>{const person=named(v);if(v.photoKey!==undefined&&v.photoKey!==''&&!isLoomPhotoKey(v.photoKey))fail('La referencia de foto del operador no es válida.');return {...person,photoKey:v.photoKey||''};}),benches=raw.benches.map(named),benchIds=new Set(benches.map(b=>b.id));
 const machines=raw.machines.map(v=>{const m=named(v);if(v.benchId!==''&&!benchIds.has(v.benchId))fail();if(v.baseTarget!==''&&(loomNumber(v.baseTarget)===null||loomNumber(v.baseTarget)===0))fail('La meta debe ser mayor que cero, en metros para 12 horas.');return {...m,benchId:v.benchId,baseTarget:v.baseTarget};});
 return {version:1,people,benches,machines};
}
export function createLoomWeek(date){const info=isoWeekInfo(date);return {version:1,week:info.weekKey,startDate:info.startDate,schedule:[],captures:[],targets:{}};}
export function loomAssignment(week,benchId,shift,date){
 const matches=row=>row.benchId===benchId&&row.shift===shift;
 return week.schedule.find(row=>matches(row)&&row.date===date) ??
  week.schedule.find(row=>matches(row)&&!row.date);
}
export function loomDays(date){const info=isoWeekInfo(date),start=new Date(info.startDate+'T00:00:00Z');return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);});}
export function captureIdentity(row){return row.date+'|'+row.shift+'|'+row.machineId;}
export function loomMetric(row){
 if(row.state!=='recorded')return null;
 if(loomNumber(row.actual)===null||loomNumber(row.baseTarget)===null||loomNumber(row.baseTarget)===0||loomNumber(row.hours,{hours:true})===null||loomNumber(row.hours,{hours:true})===0)fail('Completa producción, meta positiva y horas mayores que cero.');
 const actual=fixed(row.actual)*SCALE*12n,target=fixed(row.baseTarget)*fixed(row.hours);
 return {actual:Number(fixed(row.actual))/1e6,target:Number(target)/12e12,efficiency:ratio(actual,target),actualExact:actual,targetExact:target};
}
export function normalizeLoomWeek(raw,date){
 const expected=createLoomWeek(date);if(!raw||raw.version!==1||raw.week!==expected.week||raw.startDate!==expected.startDate||!Array.isArray(raw.schedule)||!Array.isArray(raw.captures)||raw.schedule.length>800||raw.captures.length>1400)fail();
 const schedules=new Set(),captures=new Set(),days=loomDays(date);
 const schedule=raw.schedule.map(v=>{
  const daily=v.date!==undefined,key=[v.benchId,v.shift,v.date].join('|');
  if(!safeId(v.benchId)||!['TA','TC'].includes(v.shift)||(daily&&!days.includes(v.date))||
     !(safeId(v.personId)||(daily&&v.personId===''))||schedules.has(key))fail();
  schedules.add(key);
  return {benchId:v.benchId,shift:v.shift,personId:v.personId,...(daily?{date:v.date}:{})};
 });
 const rows=raw.captures.map(v=>{if(!v||isoWeekInfo(v.date).weekKey!==expected.week||!['TA','TC'].includes(v.shift)||!safeId(v.machineId)||!['recorded','inactive','pending'].includes(v.state))fail();const key=captureIdentity(v);if(captures.has(key))fail('Hay capturas duplicadas para la misma máquina y turno.');captures.add(key);
 const row={date:v.date,shift:v.shift,machineId:v.machineId,machineName:loomText(v.machineName),benchId:v.benchId,benchName:v.state==='pending'&&v.benchId===''?'':loomText(v.benchName),personId:v.personId,personName:v.personName,state:v.state,actual:v.actual,baseTarget:v.baseTarget,hours:v.hours,note:typeof v.note==='string'?v.note:''};
 if((row.benchId!==''&&!safeId(row.benchId))||(row.state!=='pending'&&!safeId(row.benchId))||row.note.length>500)fail();if(v.state==='recorded'){if(!safeId(row.personId))fail('Selecciona la persona responsable.');row.personName=loomText(row.personName);loomMetric(row);}else if(row.state==='inactive'){if(row.actual!==''||row.personId!==''||row.personName!=='')fail();}else{if(row.actual!==''||(row.baseTarget!==''&&loomNumber(row.baseTarget)===null)||(row.hours!==''&&loomNumber(row.hours,{hours:true})===null))fail();if(row.personId!==''){if(!safeId(row.personId))fail();row.personName=loomText(row.personName);}else if(row.personName!=='')fail();}return row;});
 const targets = raw.targets ?? {};
 if(typeof targets!=='object'||Array.isArray(targets)||Object.keys(targets).length>100)fail();
 for(const [id,value] of Object.entries(targets)){
  if(!safeId(id)||(value!=='' && !(loomNumber(value)>0)))fail('La meta semanal debe ser positiva y estar en metros.');
 }
 return {...expected,schedule,captures:rows,targets:{...targets}};
}
export function saveLoomShift(week,config,date,shift,entries){
 normalizeLoomConfig(config);const current=normalizeLoomWeek(week,date);if(!['TA','TC'].includes(shift)||!Array.isArray(entries))fail();
 const next={...current,captures:current.captures.filter(r=>r.date!==date||r.shift!==shift)};const seen=new Set();
 for(const entry of entries){const machine=config.machines.find(m=>m.id===entry.machineId&&m.enabled);if(!machine||seen.has(entry.machineId))fail();seen.add(entry.machineId);
 if(entry.state==='pending'&&entry.actual.trim()!=='')fail('Confirma Capturado para incluir la producción ingresada.');
 const bench=config.benches.find(b=>b.id===entry.benchId);if(!bench&&entry.state!=='pending')fail('Asigna una bancada a cada telar.');const person=config.people.find(p=>p.id===entry.personId),old=current.captures.find(r=>r.date===date&&r.shift===shift&&r.machineId===machine.id),hasPerson=entry.state!=='inactive'&&Boolean(entry.personId);
 next.captures.push({date,shift,machineId:machine.id,machineName:old?.machineName||machine.name,benchId:bench?.id||'',benchName:old&&old.benchId===bench?.id?old.benchName:bench?.name||'',personId:hasPerson?person?.id:'',personName:hasPerson?(old&&old.personId===person?.id?old.personName:person?.name):'',state:entry.state,actual:entry.actual,baseTarget:entry.baseTarget,hours:entry.hours,note:entry.note||''});
 }
 // Archived machines' historical captures are retained even when not present in the form.
 next.captures.push(...current.captures.filter(r=>r.date===date&&r.shift===shift&&!seen.has(r.machineId)));
 return normalizeLoomWeek(next,date);
}
export function loomDashboard(week,{shift='',personId='',date=''}={}){
 const selected=week.captures.filter(r=>(!shift||r.shift===shift)&&(!date||r.date===date)&&(!personId||r.personId===personId));let actual=0n,target=0n;const people=new Map(),daily=new Map();
 for(const row of selected){const m=loomMetric(row);if(!m)continue;actual+=m.actualExact;target+=m.targetExact;for(const [map,key,name] of [[people,row.personId,row.personName],[daily,row.date+' '+row.shift,row.date+' '+row.shift]]){if(!map.has(key))map.set(key,{id:key,name,actual:0n,target:0n,count:0});const a=map.get(key);a.actual+=m.actualExact;a.target+=m.targetExact;a.count++;}}
 const result=(a,t)=>({actual:Number(a)/12e12,target:Number(t)/12e12,efficiency:ratio(a,t),gap:Number(a-t)/12e12});const unpack=map=>[...map.values()].map(r=>({...result(r.actual,r.target),id:r.id,name:r.name,count:r.count}));
 return {...result(actual,target),recorded:selected.filter(r=>r.state==='recorded').length,inactive:selected.filter(r=>r.state==='inactive').length,pending:selected.filter(r=>r.state==='pending').length,people:unpack(people),daily:unpack(daily).sort((a,b)=>a.id.localeCompare(b.id))};
}

/** Daily matrix for the operational dashboard. Keeps historical capture names and targets. */
export function loomDailyBreakdown(week,config,date,{shift='',personId=''}={}){
 const current=normalizeLoomWeek(week,date),catalog=normalizeLoomConfig(config);
 if(!loomDays(current.startDate).includes(date)||!['','TA','TC'].includes(shift))fail('La fecha o el turno del desglose no es válido.');
 const people=new Map(catalog.people.map(person=>[person.id,person.name]));
 const side=(machine,turn)=>{
  if(shift&&shift!==turn)return null;
  const capture=current.captures.find(row=>row.machineId===machine.id&&row.date===date&&row.shift===turn);
  const assignment=loomAssignment(current,machine.benchId,turn,date),id=capture?.personId||assignment?.personId||'';
  if(personId&&id!==personId)return null;
  const metric=capture?loomMetric(capture):null;
  return {personId:id,personName:capture?.personName||people.get(id)||'',state:capture?.state||(id?'missing':'unassigned'),actual:metric?.actual??null,hours:capture&&loomNumber(capture.hours,{hours:true}),adjustedTarget:metric?.target??null,efficiency:metric?.efficiency??null};
 };
 const machines=catalog.machines.filter(machine=>machine.enabled).map(machine=>({...machine})),known=new Set(machines.map(machine=>machine.id));
 for(const capture of current.captures.filter(row=>row.date===date))if(!known.has(capture.machineId)){known.add(capture.machineId);machines.push({id:capture.machineId,name:capture.machineName,benchId:capture.benchId,baseTarget:capture.baseTarget,enabled:false});}
 return machines.map(machine=>{
  const bench=catalog.benches.find(value=>value.id===machine.benchId),historical=current.captures.find(row=>row.machineId===machine.id&&row.date===date),TA=side(machine,'TA'),TC=side(machine,'TC');
  return {machineId:machine.id,machineName:historical?.machineName||machine.name,benchId:historical?.benchId||machine.benchId,benchName:historical?.benchName||bench?.name||'',target:loomNumber(historical?.baseTarget??weeklyTarget(current,machine)),TA,TC};
 }).filter(row=>!personId||row.TA||row.TC);
}

/** A supervisor dashboard contains numeric captures and assignments. Photos and comments stay on the device. */
export function loomDashboardPayload(config,week){
 const ids=new Set([...week.schedule,...week.captures].map(row=>row.personId).filter(Boolean));
 const names=new Map(week.captures.filter(row=>row.personId).map(row=>[row.personId,row.personName]));
 for(const person of config.people)if(ids.has(person.id))names.set(person.id,person.name);
 return {
  people:[...names],
  benches:config.benches.map(b=>[b.id,b.name]),
  schedule:week.schedule.map(a=>[a.benchId,a.shift,a.personId,a.date||'']),
  targets:config.machines.filter(m=>m.enabled).map(m=>[m.id,m.name,m.benchId,weeklyTarget(week,m)]),
  captures:week.captures.map(r=>[r.machineId,r.date,r.shift,r.personId,r.personName,r.state,r.actual,r.baseTarget,r.hours])
 };
}
export function sharedLoomView(payload,startDate){
 const named=([id,name])=>({id,name,enabled:true});
 const benches=payload.benches.map(named),benchNames=new Map(payload.benches);
 const machines=payload.targets.map(([id,name,benchId,goal])=>({id,name,benchId,baseTarget:goal,enabled:true}));
 const machineById=new Map(machines.map(machine=>[machine.id,machine]));
 const week=createLoomWeek(startDate);
 week.schedule=payload.schedule.map(([benchId,shift,personId,date])=>({benchId,shift,personId,...(date?{date}:{})}));
 week.targets=Object.fromEntries(payload.targets.map(([id,,,goal])=>[id,goal]));
 week.captures=payload.captures.map(([machineId,date,shift,personId,personName,state,actual,baseTarget,hours])=>{
  const machine=machineById.get(machineId),benchId=machine?.benchId||'';
  return {machineId,date,shift,personId,personName,state,actual,baseTarget,hours,machineName:machine?.name||machineId,benchId,benchName:benchNames.get(benchId)||'',note:''};
 });
 return {week:normalizeLoomWeek(week,startDate),config:normalizeLoomConfig({version:1,benches,people:payload.people.map(named),machines})};
}
