import test from 'node:test';
import assert from 'node:assert/strict';

import {logbookTimingFor,logbookSupervisorName,createLogbookDraft,validateLogbookDraft} from '../public/shift-logbook-model.js';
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

test('genera el reporte de bitácora como PNG de alta resolución sin mutar el historial',()=>{
 const report={report_date:'2026-12-01',shift:'A',supervisor_name:'Supervisora Ficticia',entries:[{name:'Telares',active:true,note:'Producción estable durante el turno.'},{name:'Extrusión',active:false,note:''}]};
 const before=JSON.stringify(report),canvases=[],texts=[];
 const createCanvas=()=>{const canvas={width:0,height:0,getContext:()=>({fillRect(){},fillText(text){texts.push(String(text));},measureText:text=>({width:String(text).length*14}),beginPath(){},moveTo(){},lineTo(){},stroke(){}}),toDataURL:()=> 'data:image/png;base64,AAAA'};canvases.push(canvas);return canvas;};
 const images=createLogbookImages(report,{createCanvas});
 assert.equal(images.length,1);assert.match(images[0].dataUrl,/^data:image\/png/);assert.equal(canvases.at(-1).width,1600);assert.equal(canvases.at(-1).height,2200);assert.ok(texts.includes('Telares'));assert.ok(texts.includes('Inactivo'));assert.equal(JSON.stringify(report),before);
 assert.equal(logbookImageFileName(report),'bitacora-turno-a-2026-12-01.png');
 assert.match(logbookShareMessage(report,new Date(2026,11,1,19)),/^Buenas noches/);
});
