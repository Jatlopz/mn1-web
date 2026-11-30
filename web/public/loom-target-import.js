import {read,utils,write} from 'xlsx';

const MAX_FILE_BYTES=2*1024*1024;
const MAX_ROWS=500;

function label(value){
 return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/[^a-z0-9]/g,'');
}
function loomNumber(value){
 const match=String(value??'').trim().match(/^(?:telar\s*)?(\d{1,3})$/i);
 return match?Number(match[1]):null;
}
function targetValue(value){
 if(typeof value==='number')return Number.isFinite(value)&&value>0&&value<=1000000?String(value):null;
 const raw=String(value??'').trim().replace(/[\s\u00a0]/g,'');
 if(!raw)return null;
 const normalized=/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(raw)?raw.replaceAll(',',''):raw;
 if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized))return null;
 const number=Number(normalized);
 return Number.isFinite(number)&&number>0&&number<=1000000?normalized:null;
}

export function createLoomTargetTemplate(machines,currentTarget=()=>null){
 if(!Array.isArray(machines)||typeof currentTarget!=='function')throw Error('No se pudo preparar la plantilla de metas.');
 const rows=machines.filter(machine=>machine?.enabled!==false).map(machine=>({machine,number:loomNumber(machine.name)})).filter(item=>item.number!==null).sort((a,b)=>a.number-b.number);
 if(!rows.length)throw Error('No hay telares activos para incluir en la plantilla.');
 const values=[
  ['Plantilla de metas semanales de Telares',null,null],
  ['Modifica únicamente la columna Meta 100% y conserva una fila por telar.',null,null],
  [null,null,null],
  ['#Telar','Meta 100%','Observación'],
  ...rows.map(({machine,number})=>{const normalized=targetValue(currentTarget(machine));return [number,normalized===null?null:Number(normalized),null];}),
 ];
 const worksheet=utils.aoa_to_sheet(values);
 worksheet['!cols']=[{wch:12},{wch:18},{wch:40}];
 worksheet['!autofilter']={ref:`A4:C${values.length}`};
 const workbook=utils.book_new();
 workbook.Props={Title:'Plantilla de metas semanales de Telares',Subject:'Captura masiva de metas para SuperTools',Author:'SuperTools'};
 utils.book_append_sheet(workbook,worksheet,'Metas');
 return write(workbook,{bookType:'xlsx',type:'array',compression:true});
}

export function parseLoomTargetRows(rows,machines){
 if(!Array.isArray(rows)||!Array.isArray(machines))throw Error('No se pudo leer la hoja de metas.');
 const available=new Map(machines.filter(machine=>machine?.enabled!==false).map(machine=>{
  const number=loomNumber(machine.name);return [number,machine];
 }).filter(([number])=>number!==null));
 let header=null;
 for(let rowIndex=0;rowIndex<Math.min(rows.length,40);rowIndex+=1){
  const row=Array.isArray(rows[rowIndex])?rows[rowIndex]:[];
  let loomColumn=-1,goalColumn=-1;
  row.forEach((value,column)=>{
   const name=label(value);
   if(loomColumn<0&&['telar','numerotelar','notelar','maquina','numeromaquina'].includes(name))loomColumn=column;
   if(goalColumn<0&&(name==='meta'||name.startsWith('meta100')||name.startsWith('meta12h')||name==='metrosmeta'))goalColumn=column;
  });
  if(loomColumn>=0&&goalColumn>=0){header={rowIndex,loomColumn,goalColumn};break;}
 }
 if(!header)throw Error('El Excel debe incluir las columnas Telar y Meta 100%.');
 const imported=[],seen=new Set();
 for(let rowIndex=header.rowIndex+1;rowIndex<Math.min(rows.length,header.rowIndex+MAX_ROWS+1);rowIndex+=1){
  const row=Array.isArray(rows[rowIndex])?rows[rowIndex]:[];
  const rawLoom=row[header.loomColumn],rawTarget=row[header.goalColumn];
  if((rawLoom===null||rawLoom===undefined||String(rawLoom).trim()==='')&&(rawTarget===null||rawTarget===undefined||String(rawTarget).trim()===''))continue;
  const number=loomNumber(rawLoom);
  if(number===null)throw Error(`Fila ${rowIndex+1}: indica un número de telar válido.`);
  if(seen.has(number))throw Error(`Fila ${rowIndex+1}: el Telar ${number} está duplicado.`);
  const machine=available.get(number);
  if(!machine)throw Error(`Fila ${rowIndex+1}: el Telar ${number} no existe o está archivado.`);
  const target=targetValue(rawTarget);
  if(target===null)throw Error(`Fila ${rowIndex+1}: la meta del Telar ${number} debe ser mayor que cero.`);
  seen.add(number);imported.push({machineId:machine.id,machineName:machine.name,target,row:rowIndex+1});
 }
 if(!imported.length)throw Error('El Excel no contiene metas para importar.');
 return imported;
}

export async function readLoomTargetsFile(file,machines){
 if(!file||typeof file.arrayBuffer!=='function')throw Error('Selecciona un archivo Excel.');
 if(file.size<=0||file.size>MAX_FILE_BYTES)throw Error('El archivo Excel debe pesar entre 1 byte y 2 MB.');
 if(!/\.xlsx$/i.test(file.name||''))throw Error('Usa un archivo de Excel con extensión .xlsx.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes[0]!==0x50||bytes[1]!==0x4b||bytes[2]!==0x03||bytes[3]!==0x04)throw Error('El archivo no contiene un libro de Excel válido.');
 let workbook;
 try{workbook=read(bytes,{type:'array',dense:true,sheetRows:MAX_ROWS+40,cellFormula:false,cellHTML:false,cellNF:false,cellStyles:false,bookVBA:false});}
 catch{throw Error('No se pudo leer el Excel. Verifica que no esté dañado ni protegido con contraseña.');}
 for(const name of workbook.SheetNames.slice(0,10)){
  const rows=utils.sheet_to_json(workbook.Sheets[name],{header:1,raw:true,defval:null,blankrows:false});
  try{return {sheetName:name,items:parseLoomTargetRows(rows,machines)};}catch(error){if(!/columnas Telar/i.test(error.message))throw error;}
 }
 throw Error('El Excel debe incluir las columnas Telar y Meta 100%.');
}
