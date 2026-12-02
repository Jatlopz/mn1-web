const SHIFTS=new Set(['A','B','C']);
const idPattern=/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const clean=(value,limit)=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,limit);
const localDate=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;

/** The night shift belongs to the calendar day on which it started. */
export function logbookTimingFor(now=new Date()){
 const clock=new Date(now);if(!Number.isFinite(clock.getTime()))throw Error('La hora del equipo no es válida.');
 const hour=clock.getHours(),date=new Date(clock);
 const shift=hour>=6&&hour<14?'A':hour>=14&&hour<21?'B':'C';
 if(shift==='C'&&hour<6)date.setDate(date.getDate()-1);
 return {date:localDate(date),shift};
}

export function logbookSupervisorName(user){
 const profile=clean(user?.profile?.name??user?.user_metadata?.name,120);if(profile)return profile;
 const local=String(user?.email??'').split('@')[0].replace(/[._-]+/g,' ').trim();
 return local?local.split(/\s+/).map(part=>part.charAt(0).toLocaleUpperCase('es')+part.slice(1).toLocaleLowerCase('es')).join(' '):'Supervisor';
}

export function logbookProcesses(catalog){
 const source=Array.isArray(catalog?.processes)?catalog.processes:[],seen=new Set(),rows=[];
 for(const process of source){const id=String(process?.id??''),name=clean(process?.name,120);if(process?.enabled===false||!idPattern.test(id)||!name||seen.has(id))continue;seen.add(id);rows.push({id,name});}
 if(!seen.has('other'))rows.push({id:'other',name:'Otros'});
 if(!rows.length)throw Error('No hay procesos disponibles para preparar la bitácora.');
 return rows;
}

export function createLogbookDraft({now=new Date(),supervisor=null,processes=[]}={}){
 const timing=logbookTimingFor(now);
 return {...timing,supervisorEmail:clean(supervisor?.email,254).toLocaleLowerCase('es'),supervisorName:logbookSupervisorName(supervisor),entries:processes.map(row=>({id:row.id,name:clean(row.name,120),active:true,note:''}))};
}

/** Restore editable fields only; process names and supervisor identity come from current data. */
export function restoreLogbookDraft(current,saved){
 if(saved?.version!==1||!/^\d{4}-\d{2}-\d{2}$/.test(saved.date)||!Number.isFinite(Date.parse(saved.date+'T12:00:00'))||!SHIFTS.has(saved.shift)||!Array.isArray(saved.entries)||saved.entries.length>40)return null;
 const entries=new Map();
 for(const row of saved.entries){if(!idPattern.test(String(row?.id??''))||typeof row.active!=='boolean'||typeof row.note!=='string'||row.note.length>2000||entries.has(row.id))return null;entries.set(row.id,row);}
 return {...current,date:saved.date,shift:saved.shift,entries:current.entries.map(row=>{const savedRow=entries.get(row.id);return savedRow?{...row,active:savedRow.active,note:savedRow.note}:row;})};
}

export function validateLogbookDraft(value){
 const date=String(value?.date??'');if(!/^\d{4}-(0[1-9]|1[0-2])-([012]\d|3[01])$/.test(date)||!Number.isFinite(Date.parse(date+'T12:00:00')))throw Error('Revisa la fecha de la bitácora.');
 const shift=String(value?.shift??'');if(!SHIFTS.has(shift))throw Error('Selecciona un turno válido.');
 if(!Array.isArray(value?.entries)||value.entries.length<1||value.entries.length>40)throw Error('La bitácora debe incluir entre 1 y 40 procesos.');
 const seen=new Set(),entries=value.entries.map(row=>{
  const id=String(row?.id??''),name=clean(row?.name,120),note=String(row?.note??'').normalize('NFC').trim();
  if(!idPattern.test(id)||!name||typeof row?.active!=='boolean')throw Error('Hay un proceso no válido en la bitácora.');
  if(seen.has(id))throw Error('La bitácora contiene procesos repetidos.');seen.add(id);
  if(note.length>2000)throw Error(`${name}: el seguimiento admite hasta 2000 caracteres.`);
  return {id,name,active:row.active,note:row.active?note:''};
 });
 if(entries.reduce((sum,row)=>sum+row.note.length,0)>12000)throw Error('La bitácora es demasiado extensa. Resume los seguimientos antes de publicarla.');
 return {date,shift,entries};
}

export const logbookShiftLabel=shift=>`Turno ${SHIFTS.has(shift)?shift:'—'}`;
