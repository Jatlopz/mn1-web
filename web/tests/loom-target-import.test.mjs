import test from 'node:test';
import assert from 'node:assert/strict';
import {read,utils,write} from 'xlsx';

import {createLoomTargetTemplate,parseLoomTargetRows,readLoomTargetsFile} from '../public/loom-target-import.js';

const machines = [
  {id:'loom-1',name:'Telar 1',enabled:true},
  {id:'loom-2',name:'Telar 2',enabled:true},
  {id:'loom-13',name:'Telar 13',enabled:true},
];

test('importa el formato usado en Excel con columnas #Telar y Meta 100%',()=>{
  const imported=parseLoomTargetRows([
    ['lunes 30 de noviembre de 2026'],
    ['#Telar','Meta 100%','Operador','Producción TA'],
    [1,1829,'ERICK',1700],
    [2,'1,930','ERICK',1800],
    [13,2235,'MAYNOR',1850],
  ],machines);
  assert.deepEqual(imported.map(row=>[row.machineId,row.target]),[
    ['loom-1','1829'],['loom-2','1930'],['loom-13','2235'],
  ]);
});

test('rechaza encabezados, telares duplicados o desconocidos y metas inválidas',()=>{
  assert.throws(()=>parseLoomTargetRows([['Telar','Operador'],[1,'A']],machines),/columnas/i);
  assert.throws(()=>parseLoomTargetRows([['Telar','Meta'],[1,1829],[1,1930]],machines),/duplicado/i);
  assert.throws(()=>parseLoomTargetRows([['Telar','Meta'],[99,1829]],machines),/no existe/i);
  assert.throws(()=>parseLoomTargetRows([['Telar','Meta'],[1,0]],machines),/mayor que cero/i);
});

test('lee un libro xlsx real y encuentra la hoja de metas',async()=>{
  const workbook=utils.book_new();
  utils.book_append_sheet(workbook,utils.aoa_to_sheet([['Resumen'],['Sin metas']]),'Portada');
  utils.book_append_sheet(workbook,utils.aoa_to_sheet([['#Telar','Meta 100%'],[1,1829],[13,2235]]),'Metas semana 49');
  const bytes=write(workbook,{bookType:'xlsx',type:'array'});
  const result=await readLoomTargetsFile({name:'metas-semana-49.xlsx',size:bytes.byteLength,arrayBuffer:async()=>bytes},machines);
  assert.equal(result.sheetName,'Metas semana 49');
  assert.deepEqual(result.items.map(item=>[item.machineId,item.target]),[['loom-1','1829'],['loom-13','2235']]);
});

test('genera una plantilla descargable con todos los telares y sus metas actuales',async()=>{
  const bytes=createLoomTargetTemplate(machines,machine=>machine.id==='loom-2'?'1,930':machine.id==='loom-13'?'2235':'1829');
  const workbook=read(bytes,{type:'array'}),rows=utils.sheet_to_json(workbook.Sheets.Metas,{header:1,raw:true,defval:null});
  assert.deepEqual(rows.slice(0,4),[
    ['Plantilla de metas semanales de Telares',null,null],
    ['Modifica únicamente la columna Meta 100% y conserva una fila por telar.',null,null],
    [null,null,null],
    ['#Telar','Meta 100%','Observación'],
  ]);
  assert.deepEqual(rows.slice(4),[[1,1829,null],[2,1930,null],[13,2235,null]]);
  const result=await readLoomTargetsFile({name:'plantilla-metas.xlsx',size:bytes.byteLength,arrayBuffer:async()=>bytes},machines);
  assert.deepEqual(result.items.map(item=>[item.machineId,item.target]),[['loom-1','1829'],['loom-2','1930'],['loom-13','2235']]);
});
