import test from 'node:test';
import assert from 'node:assert/strict';

import {logbookTimingFor,logbookSupervisorName,createLogbookDraft,restoreLogbookDraft,validateLogbookDraft,addLogbookEntry,moveLogbookEntry,placeLogbookEntry,removeLogbookEntry} from '../public/shift-logbook-model.js';
import {createLogbookImages,logbookImageFileName,logbookShareMessage} from '../public/shift-logbook-image.js';

const local=(year,month,day,hour,minute=0)=>new Date(year,month-1,day,hour,minute);

test('detecta los tres turnos y conserva como fecha del TC el día en que empezó',()=>{
 assert.deepEqual(logbookTimingFor(local(2026,12,1,6)),{date:'2026-12-01',shift:'A'});
 assert.deepEqual(logbookTimingFor(local(2026,12,1,13,59)),{date:'2026-12-01',shift:'A'});
 assert.deepEqual(logbookTimingFor(local(2026,12,1,14)),{date:'2026-12-01',shift:'B'});
 assert.deepEqual(logbookTimingFor(local(2026,12,1,20,59)),{date:'2026-12-01',shift:'B'});
 assert.deepEqual(logbookTimingFor(local(2026,12,1,21)),{date:'2026-12-01',shift:'C'});
 assert.deepEqual(logbookTimingFor(local(2026,12,2,5,59)),{date:'2026-12-01',shift:'C'});
});

test('obtiene el supervisor de la cuenta sin inventar otra identidad',()=>{
 assert.equal(logbookSupervisorName({email:'joel.triminio@plastinova.hn'}),'Joel Triminio');
 assert.equal(logbookSupervisorName({email:'william.gutierres@plastinova.hn',profile:{name:'William Gutiérrez'}}),'William Gutiérrez');
 assert.equal(logbookSupervisorName({email:''}),'Supervisor');
});

test('crea filas desde el catálogo configurable y valida el reporte antes de publicarlo',()=>{
 const draft=createLogbookDraft({now:local(2026,12,1,15),supervisor:{email:'supervisor@fixture.invalid'},processes:[{id:'custom-a',name:'Proceso configurable'},{id:'other',name:'Otros'}]});
 assert.equal(draft.shift,'B');
 assert.deepEqual(draft.entries.map(row=>row.name),['Proceso configurable','Otros']);
 draft.entries[0].note='Seguimiento de prueba.';
 draft.entries[1].active=false;
 assert.deepEqual(validateLogbookDraft(draft),{
  date:'2026-12-01',shift:'B',
  entries:[
   {id:'custom-a',name:'Proceso configurable',active:true,note:'Seguimiento de prueba.'},
   {id:'other',name:'Otros',active:false,note:''},
  ],
 });
});

test('rechaza turnos, fechas, filas duplicadas y texto fuera del límite',()=>{
 const base={date:'2026-12-01',shift:'A',entries:[{id:'x',name:'Proceso',active:true,note:''}]};
 assert.throws(()=>validateLogbookDraft({...base,shift:'D'}),/turno/i);
 assert.throws(()=>validateLogbookDraft({...base,date:'01-12-2026'}),/fecha/i);
 assert.throws(()=>validateLogbookDraft({...base,entries:[...base.entries,...base.entries]}),/repetidos/i);
 assert.throws(()=>validateLogbookDraft({...base,entries:[{...base.entries[0],note:'x'.repeat(2001)}]}),/2000/);
});

test('recupera un borrador incompleto sin aceptar nombres ni identidad guardados',()=>{
 const current=createLogbookDraft({now:local(2026,12,2,8),supervisor:{email:'nueva@fixture.invalid',profile:{name:'Nueva Supervisora'}},processes:[{id:'looms',name:'Telares actualizados'},{id:'other',name:'Otros'}]});
 const saved={version:1,date:'2026-12-01',shift:'C',entries:[{id:'looms',name:'Nombre antiguo',active:false,note:'Pendiente de revisar.'}]};
 const restored=restoreLogbookDraft(current,saved);
 assert.equal(restored.supervisorEmail,'nueva@fixture.invalid');
 assert.equal(restored.entries[0].name,'Telares actualizados');
 assert.equal(restored.entries[0].note,'Pendiente de revisar.');
 assert.equal(restored.entries[0].active,false);
 assert.equal(restored.entries[1].note,'');
 assert.equal(restored.shift,'C');
 assert.equal(restoreLogbookDraft(current,{...saved,entries:[{...saved.entries[0],note:'x'.repeat(2001)}]}),null);
});

test('agregar, ordenar y quitar procesos conserva el orden publicado y el borrador',()=>{
 const current=createLogbookDraft({now:local(2026,12,4,15),supervisor:{email:'supervisor@fixture.invalid'},processes:[{id:'looms',name:'Telares'},{id:'other',name:'Otros'}]});
 const extra='custom-00000000-0000-4000-8000-000000000001';
 current.entries=addLogbookEntry(current.entries,'  Proceso de prueba  ',extra);
 current.entries=moveLogbookEntry(current.entries,extra,-1);
 current.entries=removeLogbookEntry(current.entries,'other');
 current.entries[0].note='Seguimiento existente';
 assert.deepEqual(validateLogbookDraft(current).entries.map(row=>row.name),['Telares','Proceso de prueba']);
 const saved={version:2,date:current.date,shift:current.shift,entries:current.entries};
 const restored=restoreLogbookDraft(createLogbookDraft({now:local(2026,12,5,8),supervisor:{email:'otra@fixture.invalid'},processes:[{id:'looms',name:'Telares'},{id:'other',name:'Otros'}]}),saved);
 assert.deepEqual(restored.entries,current.entries);
 assert.equal(restored.supervisorEmail,'otra@fixture.invalid');
 assert.throws(()=>addLogbookEntry(current.entries,'Télares','custom-00000000-0000-4000-8000-000000000002'),/ya está/);
 assert.throws(()=>removeLogbookEntry([current.entries[0]],'looms'),/al menos un proceso/);
 assert.equal(restoreLogbookDraft(current,{...saved,entries:[...saved.entries,{...saved.entries[0]}]}),null);
});

test('arrastrar a cualquier posición conserva ese orden en la imagen compartida',()=>{
 const entries=[{id:'a',name:'Primero',active:true,note:''},{id:'b',name:'Segundo',active:true,note:''},{id:'c',name:'Tercero',active:true,note:''}];
 const moved=placeLogbookEntry(entries,'c','a');
 assert.deepEqual(moved.map(row=>row.id),['c','a','b']);
 assert.deepEqual(placeLogbookEntry(moved,'c','b',true).map(row=>row.id),['a','b','c']);
 assert.deepEqual(entries.map(row=>row.id),['a','b','c']);
 const drawn=[];const createCanvas=()=>({getContext:()=>({fillRect(){},fillText(text){drawn.push(String(text));},measureText:text=>({width:String(text).length*14}),beginPath(){},moveTo(){},lineTo(){},stroke(){}}),toDataURL:()=> 'data:image/png;base64,AAAA'});
 createLogbookImages({report_date:'2026-12-04',shift:'A',supervisor_name:'Persona Ficticia',entries:moved},{createCanvas});
 assert.ok(drawn.indexOf('Tercero')<drawn.indexOf('Primero'));
});

test('genera el reporte de bitácora como PNG de alta resolución sin mutar el historial',()=>{
 const report={report_date:'2026-12-01',shift:'A',supervisor_name:'Supervisora Ficticia',entries:[{name:'Telares',active:true,note:'Producción estable durante el turno.'},{name:'Extrusión',active:false,note:''}]};
 const before=JSON.stringify(report),canvases=[],texts=[];
 const createCanvas=()=>{const canvas={width:0,height:0,getContext:()=>({fillRect(){},fillText(text){texts.push(String(text));},measureText:text=>({width:String(text).length*14}),beginPath(){},moveTo(){},lineTo(){},stroke(){}}),toDataURL:()=> 'data:image/png;base64,AAAA'};canvases.push(canvas);return canvas;};
 const images=createLogbookImages(report,{createCanvas});
 assert.equal(images.length,1);assert.match(images[0].dataUrl,/^data:image\/png/);assert.equal(canvases.at(-1).width,1600);assert.equal(canvases.at(-1).height,2200);assert.ok(texts.includes('Telares'));assert.ok(texts.includes('Inactivo'));assert.equal(JSON.stringify(report),before);
 assert.equal(logbookImageFileName(report),'bitacora-turno-a-2026-12-01.png');
 assert.match(logbookShareMessage(report,new Date(2026,11,1,19)),/^Buenas noches/);
});
test('el título de bitácora deja espacio debajo de la marca de SuperTools',()=>{
 const labels=[];const createCanvas=()=>({getContext:()=>({fillRect(){},fillText(text,x,y){labels.push({text,x,y});},measureText:text=>({width:String(text).length*14}),drawImage(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}}),toDataURL:()=> 'data:image/png;base64,AAAA'});
 createLogbookImages({report_date:'2026-12-01',shift:'A',supervisor_name:'Supervisora Ficticia',entries:[{name:'Telares',active:true,note:''}]},{createCanvas,superToolsLogo:{width:100,height:100}});
 assert.ok(labels.find(label=>label.text==='Bitácora de turno').y>=200);
 assert.ok(labels.find(label=>label.text==='Novedades y seguimiento de planta').y>labels.find(label=>label.text==='Bitácora de turno').y+40);
});
