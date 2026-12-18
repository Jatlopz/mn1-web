export function productionImageShareMode(mode, userAgent='') { return mode !== 'native' && /Windows/i.test(userAgent) ? 'download' : 'share'; }
import { defaultCatalog, normalizeCatalog, catalogKey, PROCESS_LIMITS } from './plant-catalog.js';
import { createProductionReport, normalizeProductionReport, parseProductionNumber, calculateEfficiency, validateProductionReport, productionDraftKey, hasEfficiencyInput, efficiencyRows, productionTimingFor, requiresEfficiencyReason, productionStatusDisplay, efficiencyMeetsTarget, efficiencyCommentDisplay, productionCountLabels, PRODUCTION_REPORT_TITLE, PRODUCTION_HISTORY_LIMIT } from './production-model.js';
import {readCloudProductionReports} from './production-report-history.js';

const clone = value => JSON.parse(JSON.stringify(value));
const fmt = value => value === null ? 'Sin datos' : new Intl.NumberFormat('es-HN', {maximumFractionDigits:2}).format(value);
const plantName = id => id === 'sacos' ? 'Sacos' : id === 'polietileno' ? 'Polietileno' : id;
const dateLabel = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : value;
const processNameKey = value => String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ').trim();
const hasProductionCapture = row => row?.active===true||['product','action','comment','efficiencyComment','runningCount','target','actual','wasteActual','wasteBase','wasteAmount'].some(key=>String(row?.[key]??'').trim()!=='');

function alignDraftWithSharedCatalog(catalog,report){
  let conflict=false;
  let definitions=report.catalogSnapshot.processes;
  for(const process of catalog.processes.filter(p=>p.enabled)){
    const matches=Object.entries(report.rows).filter(([id,row])=>id!==process.id&&processNameKey(row.name)===processNameKey(process.name));
    if(matches.length!==1)continue;
    const [oldId,oldRow]=matches[0],current=report.rows[process.id];
    if(catalog.processes.some(p=>p.id===oldId&&p.enabled))continue;
    if(current&&hasProductionCapture(current)&&hasProductionCapture(oldRow)){
      conflict=true;continue;
    }
    const preserved=current&&hasProductionCapture(current)?current:oldRow;
    const oldIndex=definitions.findIndex(p=>p.id===oldId);
    const nextDefinitions=definitions.filter(p=>p.id!==oldId&&p.id!==process.id);
    nextDefinitions.splice(oldIndex<0?nextDefinitions.length:Math.min(oldIndex,nextDefinitions.length),0,clone(process));
    const rows={...report.rows};delete rows[oldId];delete rows[process.id];
    rows[process.id]={...preserved,name:process.name,unit:hasProductionCapture(preserved)?preserved.unit:process.unit};
    report.catalogSnapshot.processes=nextDefinitions;
    definitions=nextDefinitions;
    report.rows=Object.fromEntries(nextDefinitions.map(p=>[p.id,rows[p.id]]).filter(([,row])=>row));
  }
  return conflict?'Hay dos capturas distintas del mismo proceso. Revisa las filas duplicadas antes de preparar el reporte.':'';
}

// Product recall is local to a plant/process, separate from the administrator's catalogue.
export const productionProductsKey = plant => 'mn1.production.products.'+catalogKey(plant);
export function productionProductOptions(...lists) {
  const seen=new Set(),result=[];
  for(const list of lists)for(const value of Array.isArray(list)?list:[]){
    if(typeof value!=='string')continue;
    const label=value.normalize('NFC').trim().replace(/\s+/g,' ').slice(0,200),key=label.toLocaleLowerCase('es');
    if(label&&!seen.has(key)){seen.add(key);result.push(label);}
  }
  return result;
}
export function normalizeProductionProducts(raw) {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return Object.create(null);
  return Object.assign(Object.create(null),Object.fromEntries(Object.entries(raw).filter(([id])=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(id)&&!['constructor','prototype','__proto__'].includes(id)).map(([id,values])=>[id,productionProductOptions(values)])));
}

export const productionDefaultsKey = plant => 'mn1.prod.defaults.'+plant;
// Capacidades iniciales comunicadas para Sacos; Valores fijos las puede modificar por mes.
const SACOS_CAPACITY=Object.freeze({extrusion:1,telares:23,laminado:1,imprenta:1,slitter:1,'conversion-1':1,'conversion-2':1,'conversion-3':1,valvulado:1,liner:3,costura:7,empaque:5});
const initialValues=(id,plant='sacos')=>({target:'',wasteTarget:'',totalCount:plant==='sacos'&&Object.hasOwn(SACOS_CAPACITY,id)?String(SACOS_CAPACITY[id]):'',countKind:plant==='sacos'&&['liner','empaque'].includes(id)?'station':'machine'});
function validDefaultsMonth(month){return typeof month==='string'&&/^[2-9]\d{3}-(0[1-9]|1[0-2])$/.test(month);}
export function normalizeProductionDefaults(raw){
 if(raw==null)return {version:1,months:{}};
 if(typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||!raw.months||typeof raw.months!=='object'||Array.isArray(raw.months)||Object.keys(raw.months).length>120)throw Error('Formato de valores fijos no válido.');
 const months={};for(const [month,entries]of Object.entries(raw.months)){
  if(!validDefaultsMonth(month)||!entries||typeof entries!=='object'||Array.isArray(entries)||Object.keys(entries).length>40)throw Error('Mes o procesos de valores fijos no válidos.');
  const values={};for(const [id,entry]of Object.entries(entries)){
   if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(id)||['constructor','prototype','__proto__'].includes(id)||!entry||typeof entry!=='object'||Array.isArray(entry))throw Error('Proceso de valores fijos no válido.');
   const target=String(entry.target??'').trim(),waste=String(entry.wasteTarget??'').trim(),total=String(entry.totalCount??'').trim();
   const targetNumber=parseProductionNumber(target),wasteNumber=parseProductionNumber(waste),totalNumber=parseProductionNumber(total);
   if(target!==''&&(targetNumber.kind!=='number'||targetNumber.value<=0||target.length>32))throw Error('La meta de producción debe ser un número mayor que cero.');
   if(waste!==''&&(wasteNumber.kind!=='number'||wasteNumber.value>100||waste.length>32))throw Error('La meta de desperdicio debe estar entre 0 y 100 %.');
   if(total!==''&&(totalNumber.kind!=='number'||!Number.isSafeInteger(totalNumber.value)||totalNumber.value>100000))throw Error('La cantidad debe ser un entero entre 0 y 100000.');
   if(!['machine','station'].includes(entry.countKind))throw Error('Elige máquinas o estaciones.');values[id]={target:targetNumber.kind==='number'?targetNumber.normalized:'',wasteTarget:wasteNumber.kind==='number'?wasteNumber.normalized:'',totalCount:totalNumber.kind==='number'?totalNumber.normalized:'',countKind:entry.countKind};
  }months[month]=values;
 }return {version:1,months};
}
export function productionDefaultsFor(defaults,month,id,plant='sacos'){
 if(!validDefaultsMonth(month))throw Error('Mes no válido.');let value=initialValues(id,plant);
 for(const date of Object.keys(defaults.months).filter(date=>date<=month).sort())if(Object.hasOwn(defaults.months[date],id))value={...value,...defaults.months[date][id]};return value;
}
export function productionDefaultRunningCount(row){
 if(row.runningCount!=null&&String(row.runningCount).trim()!=='')return row.runningCount;
 const total=parseProductionNumber(row.totalCount);
 return row.active===true&&total.kind==='number'&&Number.isSafeInteger(total.value)&&total.value<=100000?String(total.value):'';
}
export function applyProductionDefaults(report,defaults,{replace=false,month=null}={}){
 const next=clone(report),effMonth=(report.efficiencyDate??report.date).slice(0,7),statusMonth=report.date.slice(0,7);for(const [id,row]of Object.entries(next.rows)){
  const eff=validDefaultsMonth(effMonth)?productionDefaultsFor(defaults,effMonth,id,report.plantId):null,status=validDefaultsMonth(statusMonth)?productionDefaultsFor(defaults,statusMonth,id,report.plantId):null;
  if(eff&&(replace&&(!month||month===effMonth)||row.wasteTarget==null||row.wasteTarget===''))row.wasteTarget=eff.wasteTarget;
  if(status&&(replace&&(!month||month===statusMonth)||row.totalCount==null||row.totalCount===''))row.totalCount=status.totalCount;
  if(status&&(replace&&(!month||month===statusMonth)||!['machine','station'].includes(row.countKind)))row.countKind=status.countKind;
  row.runningCount=productionDefaultRunningCount(row);
 }return next;
}

export const productionOrderKey = team => 'mn1.prod.order.'+team;
export function normalizeProductionOrder(raw) {
  if(raw===null||raw===undefined)return null;
  if(!Array.isArray(raw)||raw.length>40||raw.some(id=>typeof id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/.test(id)||['constructor','prototype','__proto__'].includes(id))||new Set(raw).size!==raw.length)throw Error('El orden guardado no es válido. Se conserva sin sobrescribir.');
  return [...raw];
}
export function productionOrderedRows(report, order=null) {
  const rows=Object.entries(report.rows),label=([id,row])=>row.name||id.replaceAll('-',' '),conversions=rows.filter(entry=>/^conversi[oó]n\b/i.test(label(entry))).sort((a,b)=>label(a).localeCompare(label(b),'es',{numeric:true}));
  const anchor=conversions[0]?.[0],anchorIndex=rows.findIndex(([id])=>id===anchor),first=rows.slice(0,anchorIndex).filter(([id])=>!conversions.some(([other])=>id===other)).length;
  const defaults=rows.filter(([id])=>!conversions.some(([other])=>id===other));
  if(conversions.length)defaults.splice(first,0,...conversions);
  if(order===null)return defaults;
  const ids=normalizeProductionOrder(order),map=new Map(rows);
  if(map.has('conversion-2')&&!ids.includes('conversion-2')){
    const after=ids.indexOf('conversion-1'),before=ids.indexOf('conversion-3');
    if(after>=0||before>=0)ids.splice(after>=0?after+1:before,0,'conversion-2');
  }
  return [...ids.filter(id=>map.has(id)).map(id=>[id,map.get(id)]),...defaults.filter(([id])=>!ids.includes(id))];
}
export function productionChartRows(report,order=null){
  return productionOrderedRows(report,order).filter(([,row])=>row.includeEfficiency&&hasEfficiencyInput(row)).map(([id,row])=>({id,name:row.name||id,...calculateEfficiency(row)})).filter(row=>row.efficiency!==null).map(row=>({...row,level:row.efficiency<80?'low':row.efficiency<90?'warning':'good'}));
}

export function productionWasteBar(row){
 const actual=row.wasteActual,target=row.wasteTarget;
 if(actual===null||target===null)return null;
 const maximum=Math.max(target*1.25,actual,.01);
 return {actual,target,maximum,fill:actual/maximum*100,marker:target/maximum*100,level:actual>target?'low':'good'};
}

export function productionChartGroups(report,order=null){
 const rows=productionChartRows(report,order),family=row=>row.name.match(/^(.+?)\s+\d+\b/)?.[1]||null,counts=new Map();
 for(const row of rows){const key=family(row)?.toLocaleLowerCase('es');if(key)counts.set(key,(counts.get(key)||0)+1);}
 const groups=new Map();for(const row of rows){const label=family(row),key=label&&counts.get(label.toLocaleLowerCase('es'))>1?label.toLocaleLowerCase('es'):'other';if(!groups.has(key))groups.set(key,{name:key==='other'?'Procesos':label,rows:[]});groups.get(key).rows.push(row);}
 for(const [key,group]of groups)if(key!=='other')group.rows.sort((a,b)=>a.name.localeCompare(b.name,'es',{numeric:true}));return [...groups.values()];
}

// Repair the missing Sacos seed only in the working catalogue and editable draft.
export function openProductionData(rawCatalog,rawDraft,context){
  const plant=context.plantId;
  const catalog=normalizeCatalog(rawCatalog,plant);
  const report=normalizeProductionReport(rawDraft,catalog,context);
  const sharedWarning=rawCatalog?alignDraftWithSharedCatalog(catalog,report):'';
  if(plant!=='sacos')return {catalog,report,warning:sharedWarning};
  const isSecond=p=>p.id==='conversion-2'||/^(?:conversi[oó]n|convertidora)\s*[-#]?\s*0?2$/i.test(p.name.trim());
  const anchor=list=>list.findIndex(p=>p.id==='conversion-3');
  const insert=(list,p)=>{const i=anchor(list);list.splice(i<0?list.length:i,0,p);};
  const definitions=report.catalogSnapshot.processes;
  let second=catalog.processes.find(isSecond);
  const previous=definitions.find(isSecond);
  if(!rawCatalog&&previous&&second&&previous.id!==second.id){
    catalog.processes[catalog.processes.indexOf(second)]=previous;second=previous;
  }
  if(!second&&catalog.processes.some(p=>['conversion-1','conversion-3'].includes(p.id))){
    if(catalog.processes.length===PROCESS_LIMITS.processes)return {catalog,report,warning:'El catálogo llegó a 40 procesos. Revisa el catálogo para incorporar Conversión 2.'};
    second=previous??defaultCatalog(plant).processes.find(isSecond);
    insert(catalog.processes,second);
  }
  if(second?.enabled&&!previous){
    if(definitions.length===PROCESS_LIMITS.processes)return {catalog,report,warning:'El borrador llegó a 40 procesos. Conversión 2 está disponible en el catálogo para el próximo reporte.'};
    const row=createProductionReport({...catalog,processes:[second]},context).rows[second.id];
    insert(definitions,second);
    report.rows=Object.fromEntries(definitions.map(p=>[p.id,p.id===second.id?row:report.rows[p.id]]));
  }
  return {catalog,report,warning:sharedWarning};
}

/** Applying a catalogue is explicit. Existing values retain their original measurement unit. */
export function reconcileProductionCatalog(report, catalog) {
  const next = createProductionReport(catalog, report);
  for (const [id, row] of Object.entries(next.rows)) {
    const matching=Object.entries(report.rows).filter(([oldId,old])=>processNameKey(old.name)===processNameKey(row.name)&&oldId!==id);
    if(report.rows[id]&&hasProductionCapture(report.rows[id])&&matching.some(([,old])=>hasProductionCapture(old)))throw Error(row.name+': hay dos capturas distintas. Resuélvelas antes de aplicar el catálogo.');
    const source=report.rows[id]&&hasProductionCapture(report.rows[id])?report.rows[id]:matching.length===1?matching[0][1]:report.rows[id];
    if(source)next.rows[id] = {...clone(source), name:row.name};
  }
  return next;
}
export function productionPreviewRows(report,order=null) {
  return productionOrderedRows(report,order).map(([id,row]) => ({id,statusDisplay:productionStatusDisplay(row),name:row.name || id,status:row.active === true?'En funcionamiento':'Inactivo',product:row.product || 'Sin indicar',action:row.action || '',comment:row.comment || '',counts:row.runningCount !== '' || row.totalCount !== '' ? `${row.runningCount || '—'}/${row.totalCount || '—'}` : '',...calculateEfficiency(row),includeEfficiency:row.includeEfficiency&&hasEfficiencyInput(row),efficiencyComment:efficiencyCommentDisplay(row),meetsTarget:efficiencyMeetsTarget(row),unit:row.unit,target:row.target,actual:row.actual}));
}
export function addMissingSharedProcesses(report,catalog,context){
  const existing=report.catalogSnapshot.processes;
  for(const proc of catalog.processes.filter(p=>p.enabled&&!report.rows[p.id])){
    if(existing.length>=PROCESS_LIMITS.processes)break;
    if(Object.values(report.rows).some(row=>processNameKey(row.name)===processNameKey(proc.name)))continue;
    existing.push(clone(proc));
    report.rows[proc.id]=createProductionReport({...catalog,processes:[proc]},context).rows[proc.id];
  }
  return report;
}
export function productionRowSummary(row) {
  const counts = row.runningCount !== '' || row.totalCount !== '' ? (row.runningCount || '—')+'/'+(row.totalCount || '—') : '';
  return [row.product,row.action,counts].filter(Boolean).join(' · ') || row.comment || 'Sin producto ni comentario';
}
export async function saveProductionDraft(storage, report) {
  if (!storage) throw Error('No hay almacenamiento disponible.');
  const next = {...clone(report),updatedAt:new Date().toISOString()};
  await storage.putText(productionDraftKey(next.teamId),JSON.stringify(next));
  return next;
}

export function archiveProductionReport(next,previous){
 const copy=clone(previous),history=Array.isArray(copy.history)?copy.history:[];delete copy.history;
 return {...next,history:[...history,copy].slice(-PRODUCTION_HISTORY_LIMIT)};
}

/** Starts a new shift without relabelling or losing the previous capture. */
export async function beginNextProductionReport(storage, previous, context, now=new Date()) {
 let next=createProductionReport(previous.catalogSnapshot,{teamId:context.teamId,teamName:context.teamName,plantId:context.plantId,now});
 for(const [id,row] of Object.entries(next.rows))if(previous.rows[id]){row.unit=previous.rows[id].unit;row.includeEfficiency=previous.rows[id].includeEfficiency;}
 next=archiveProductionReport(next,previous);
 await storage.putText(productionDraftKey(next.teamId),JSON.stringify(next));
 return next;
}

export function createProductionStudio(getServices) {
  const doc=document;
  const node=(tag,className,text)=>{const e=doc.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e;};
  const button=(text,className,fn)=>{const e=node('button',className,text);e.type='button';if(fn)e.addEventListener('click',fn);return e;};
  const root=node('section','production-studio');root.id='production-studio';root.hidden=true;root.tabIndex=-1;root.setAttribute('aria-labelledby','production-title');
  const shell=node('div','prod-shell'),header=node('header','prod-header');
  const back=button('← Herramientas','prod-back',()=>void close());
  const heading=node('div','prod-title-wrap');heading.append(node('p','prod-eyebrow','CONTROL DE PLANTA'));
  const title=node('h1','','Eficiencias y estatus');title.id='production-title';heading.append(title);
  const catalogButton=button('Catálogo','prod-secondary',()=>openCatalog());const fixedButton=button('Valores fijos','prod-secondary',openDefaults),historyButton=button('Historial','prod-secondary',()=>openHistory()),headerActions=node('div','prod-header-actions');headerActions.append(historyButton,fixedButton,catalogButton);header.append(back,heading,headerActions);
  const context=node('p','prod-context');
  const metadata=node('div','prod-metadata');
  function field(label,type='text') {const wrap=node('label','prod-field');wrap.append(node('span','',label));const input=node('input');input.type=type;wrap.append(input);return {wrap,input};}
  const date=field('Fecha de estatus','date'),effDate=field('Fecha de eficiencias','date'),effShift=field('Turno de eficiencias'),statusShift=field('Turno de estatus');effShift.input.maxLength=16;statusShift.input.maxLength=16;
  metadata.append(effDate.wrap,effShift.wrap,date.wrap,statusShift.wrap);
  const timingCard=node('div','prod-timing-card'),timingCopy=node('div'),timingTitle=node('strong'),timingDescription=node('p','prod-hint');timingCopy.append(timingTitle,timingDescription);
  const fresh=button('Nuevo reporte','prod-secondary',()=>newReportDialog.showModal());timingCard.append(timingCopy,fresh);
  const timingEditor=button('Fechas y turnos','prod-text-button prod-timing-editor');root.append(modalEditor('Fechas y turnos',[node('p','prod-hint','Se detectan al iniciar un nuevo reporte. Puedes corregirlos aquí sin cambiar la captura.'),metadata],timingEditor,'timing'));
  const newReportDialog=node('dialog','prod-catalog-dialog');newReportDialog.setAttribute('aria-labelledby','prod-new-title');const newTitle=node('h2','','Nuevo reporte del turno actual');newTitle.id='prod-new-title';
  newReportDialog.append(newTitle,node('p','prod-hint','Se guardará una copia del borrador anterior. La nueva captura tendrá los turnos y fechas detectados por la hora del teléfono, sin producción precargada.'),button('Cancelar','prod-secondary',()=>newReportDialog.close()),button('Iniciar nuevo reporte','prod-primary',()=>void newReport()));doc.body.append(newReportDialog);
  const tabs=node('nav','prod-tabs');tabs.setAttribute('aria-label','Secciones del reporte');
  const panels={};const tabButtons={};
  const statusPanel=node('section','prod-panel'),effPanel=node('section','prod-panel'),previewPanel=node('section','prod-panel');
  for(const [id,label,panel] of [['status','Estatus',statusPanel],['efficiency','Eficiencias',effPanel],['preview','Reporte',previewPanel]]){
    panels[id]=panel;panel.id='prod-panel-'+id;panel.setAttribute('aria-label',label);
    tabButtons[id]=button(label,'prod-tab',()=>selectTab(id));tabButtons[id].setAttribute('aria-controls',panel.id);tabs.append(tabButtons[id]);
  }
  const feedback=node('p','prod-feedback');feedback.id='production-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  const errors=node('div','prod-errors');errors.setAttribute('role','alert');errors.hidden=true;
  const catalogNotice=node('div','prod-catalog-notice');catalogNotice.hidden=true;catalogNotice.append(node('p','','El catálogo cambió. Tu borrador conserva los datos anteriores.'));
  const applyCatalogButton=button('Aplicar catálogo al borrador','prod-secondary',()=>void applyCatalog());catalogNotice.append(applyCatalogButton);
  const footer=node('footer','prod-footer');
  const save=button('Guardar borrador','prod-secondary',()=>void guardedSave());
  const download=button('Descargar PDF','prod-secondary',()=>void exportReport('onDownload'));
  const share=button('Compartir PDF','prod-primary',()=>void exportReport('onShare'));
  const imagesButton=button('Compartir reporte','prod-secondary',()=>void prepareImages());
  footer.append(save,download,imagesButton,share);
  const privacy=node('p','prod-privacy','El borrador se conserva en este dispositivo. Los reportes generados se guardan en el historial compartido de la nube.');
  shell.append(header,context,timingCard,timingEditor,tabs,catalogNotice,feedback,errors,statusPanel,effPanel,previewPanel,footer,privacy);root.append(shell);doc.body.append(root);
  let report=null,catalog=null,contextValue=null,busy=false,dirty=false,tab='status',priorAppHidden=false,queue=Promise.resolve(),catalogChanged=false,productHistory=Object.create(null),productHistoryWritable=true,productHistoryWarning='',processOrder=null,orderWritable=true,defaults={version:1,months:{}},defaultsWritable=true,savedReports=[],historyReadable=true,historyMore=false;
  const app=doc.getElementById('app');
  const catalogDialog=node('dialog','prod-catalog-dialog');catalogDialog.setAttribute('aria-labelledby','prod-catalog-title');
  const catalogHead=node('div','prod-dialog-head'),catalogTitle=node('h2','','Catálogo de procesos');catalogTitle.id='prod-catalog-title';
  const catalogClose=button('×','prod-icon',()=>catalogDialog.close());catalogClose.setAttribute('aria-label','Cerrar catálogo');catalogHead.append(catalogTitle,catalogClose);
  const catalogHint=node('p','prod-hint','Este catálogo se reutiliza en los equipos de esta planta. Quitar un proceso lo archiva sin borrar los reportes anteriores.');
  const processLabel=node('label','prod-field');processLabel.append(node('span','','Proceso'));const processSelect=node('select');processLabel.append(processSelect);
  const newProcess=button('+ Agregar proceso','prod-secondary',()=>{loadProcess(null);processName.input.focus();});
  const processName=field('Nombre del proceso'),unit=field('Unidad de producción');processName.input.maxLength=100;unit.input.maxLength=24;unit.input.setAttribute('list','prod-units');
  const units=node('datalist');units.id='prod-units';for(const value of ['sacos','m','kg','unidades']){const o=node('option');o.value=value;units.append(o);}
  const efficiencyLabel=node('label','prod-check');const efficiencyInput=node('input');efficiencyInput.type='checkbox';efficiencyLabel.append(efficiencyInput,node('span','','Incluir en eficiencias por defecto'));
  const productsLabel=node('label','prod-field');productsLabel.append(node('span','','Productos (uno por línea)'));const products=node('textarea');products.rows=4;products.maxLength=4100;productsLabel.append(products);
  const actionsLabel=node('label','prod-field');actionsLabel.append(node('span','','Acciones o estados (uno por línea)'));const actions=node('textarea');actions.rows=4;actions.maxLength=4100;actionsLabel.append(actions);
  const catalogError=node('p','prod-feedback');catalogError.setAttribute('role','status');const catalogSave=button('Guardar proceso','prod-primary',()=>void saveProcess());
  const archive=button('Quitar proceso','prod-danger',()=>void archiveProcess());const catalogFoot=node('div','prod-dialog-actions');catalogFoot.append(catalogError,archive,catalogSave);
  catalogDialog.append(catalogHead,catalogHint,processLabel,newProcess,processName.wrap,unit.wrap,units,efficiencyLabel,productsLabel,actionsLabel,catalogFoot);root.append(catalogDialog);
  let editedProcessId=null;
  processSelect.addEventListener('change',()=>loadProcess(processSelect.value));
  catalogDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  function message(text,error=false){feedback.textContent=text;feedback.dataset.tone=error?'error':'info';}
  function lock(value){busy=value;root.setAttribute('aria-busy',String(value));for(const e of root.querySelectorAll('button,input,select,textarea'))e.disabled=value;}
  const imagesDialog=node('dialog','prod-detail-dialog prod-images-dialog'),imagesHead=node('div','prod-dialog-head'),imagesTitle=node('h2','','Compartir reporte'),imagesClose=button('×','prod-icon',()=>imagesDialog.close()),imagesList=node('div','prod-images-list'),imagesStatus=node('p','prod-feedback');
  imagesTitle.id='prod-images-title';imagesDialog.setAttribute('aria-labelledby',imagesTitle.id);imagesClose.setAttribute('aria-label','Cerrar imágenes');imagesStatus.setAttribute('role','status');imagesHead.append(imagesTitle,imagesClose);const imageHint=node('p','prod-hint','Revisa las imágenes una por una. Se compartirán como archivos separados.'),imageMessageLabel=node('label','prod-field prod-image-message'),imageMessage=node('textarea');imageMessage.id='prod-image-message';imageMessage.rows=3;imageMessage.maxLength=2000;imageMessageLabel.append(node('span','','Mensaje para compartir'),imageMessage);imagesDialog.append(imagesHead,imageHint,imageMessageLabel,imagesList,imagesStatus);imagesDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});root.append(imagesDialog);
  const imagePreviewDialog=node('dialog','prod-detail-dialog prod-image-preview-dialog'),previewHead=node('div','prod-dialog-head'),previewTitle=node('h2','','Vista previa'),previewClose=button('×','prod-icon',()=>imagePreviewDialog.close()),previewImage=node('img','prod-image-preview');
  imagePreviewDialog.setAttribute('aria-label','Vista previa del reporte');previewClose.setAttribute('aria-label','Cerrar vista previa');previewHead.append(previewTitle,previewClose);
  let previewPages=[],previewIndex=0;const previewNavigation=node('div','prod-preview-navigation'),previous=button('Anterior','prod-secondary',()=>{if(previewIndex>0){previewIndex--;showPreview();}}),next=button('Siguiente','prod-secondary',()=>{if(previewIndex<previewPages.length-1){previewIndex++;showPreview();}}),previewCount=node('span');
  function showPreview(){const image=previewPages[previewIndex];previewImage.src=image.dataUrl;previewImage.alt='Vista previa: '+image.section;previewTitle.textContent=image.section;previewCount.textContent=(previewIndex+1)+' / '+previewPages.length;previous.disabled=previewIndex===0;next.disabled=previewIndex===previewPages.length-1;}
  previewNavigation.append(previous,previewCount,next);previewHead.append(previewNavigation);imagePreviewDialog.append(previewHead,previewImage);root.append(imagePreviewDialog);
  const historyDialog=node('dialog','prod-detail-dialog prod-history-dialog'),historyHead=node('div','prod-dialog-head'),historyTitle=node('h2','','Historial de reportes'),historyClose=button('×','prod-icon',()=>historyDialog.close()),historyList=node('div','prod-history-list'),historyStatus=node('p','prod-feedback');
  historyTitle.id='prod-history-title';historyDialog.setAttribute('aria-labelledby',historyTitle.id);historyClose.setAttribute('aria-label','Cerrar historial');historyHead.append(historyTitle,historyClose);historyDialog.append(historyHead,node('p','prod-hint','Reportes compartidos en la nube. Cada registro conserva los datos y el orden de los procesos de ese momento.'),historyList,historyStatus);root.append(historyDialog);
  function serial(operation){const task=queue.then(operation);queue=task.catch(()=>{});return task;}
  function renderHistory(){
    historyList.replaceChildren();historyStatus.textContent='';
    if(!historyReadable){historyStatus.textContent='No se pudo consultar el historial compartido. Revisa tu conexión y sesión.';return;}
    if(!savedReports.length){historyList.append(node('p','prod-empty','Aún no hay reportes guardados en la nube para este equipo.'));return;}
    for(const entry of savedReports){
      const item=node('article','prod-history-item'),info=node('div');
      info.append(node('strong','',dateLabel(entry.report.date)+' · Estatus '+entry.report.statusShift),node('p','prod-hint','Eficiencias '+entry.report.efficiencyShift+' · '+dateLabel(entry.report.efficiencyDate??entry.report.date)+' · '+(entry.report.supervisorName||'Supervisor')));
      const action=button('Ver y compartir','prod-secondary',()=>void prepareImages(entry.report,false));item.append(info,action);historyList.append(item);
    }
    if(historyMore)historyList.append(button('Cargar reportes anteriores','prod-secondary',()=>void loadMoreHistory()));
  }
  async function openHistory(){if(busy||!report)return;historyStatus.textContent='Cargando historial…';try{const page=readCloudProductionReports(await getServices().reportHistoryApi.feed(contextValue.teamId,0),contextValue.teamId);savedReports=page.reports;historyMore=page.more;historyReadable=true;}catch(error){savedReports=[];historyMore=false;historyReadable=false;historyStatus.textContent=error.message||'No se pudo consultar el historial.';}renderHistory();historyDialog.showModal();}
  async function loadMoreHistory(){if(!historyMore)return;try{const page=readCloudProductionReports(await getServices().reportHistoryApi.feed(contextValue.teamId,savedReports.length),contextValue.teamId);savedReports.push(...page.reports);historyMore=page.more;renderHistory();}catch(error){historyStatus.textContent=error.message||'No se pudieron cargar más reportes.';}}
  async function recordReport(snapshot){
    await serial(()=>getServices().reportHistoryApi.publish(snapshot));
  }
  const stamp=()=>{dirty=true;report.updatedAt=new Date().toISOString();};
  function selectTab(id){tab=id;root.dataset.tab=id;for(const [key,panel] of Object.entries(panels)){panel.hidden=key!==id;tabButtons[key].setAttribute('aria-pressed',String(key===id));}if(id==='preview')renderPreview();}
  for(const [input,key] of [[date.input,'date'],[effDate.input,'efficiencyDate'],[effShift.input,'efficiencyShift'],[statusShift.input,'statusShift']])input.addEventListener('input',()=>{if(!report)return;report[key]=input.value;report.timingMode='manual';stamp();renderTiming();if(tab==='preview')renderPreview();});
  function selectInput(label,value,options,onChange){const wrap=node('label','prod-field');wrap.append(node('span','',label));const select=node('select');const values=[...new Set(['',...options,value])];for(const item of values){const option=node('option','',item||'Sin indicar');option.value=item;select.append(option);}select.value=value;select.addEventListener('change',()=>onChange(select.value));wrap.append(select);return wrap;}
  function inputField(label,value,onChange,{numeric=false,list=null,multiline=false,max=200}={}){
    const wrap=node('label','prod-field');wrap.append(node('span','',label));const input=node(multiline?'textarea':'input');if(!multiline){input.type='text';if(numeric)input.inputMode='decimal';}else input.rows=2;input.value=value;input.maxLength=max;
    if(list){const dl=node('datalist');dl.id='prod-list-'+crypto.randomUUID();for(const value of list){const option=node('option');option.value=value;dl.append(option);}input.setAttribute('list',dl.id);wrap.append(dl);}
    input.addEventListener('input',()=>onChange(input.value));wrap.append(input);return wrap;
  }
  function modalEditor(label,contents,trigger,kind){
    const dialog=node('dialog','prod-detail-dialog');dialog.id='prod-detail-'+crypto.randomUUID();dialog.dataset.kind=kind;
    const top=node('div','prod-dialog-head'),title=node('h2','',label);title.id=dialog.id+'-title';dialog.setAttribute('aria-labelledby',title.id);
    const dismiss=button('×','prod-icon',()=>dialog.close());dismiss.setAttribute('aria-label','Cerrar '+label);top.append(title,dismiss);
    const body=node('div','prod-detail-body');body.append(...contents);dialog.append(top,body,button('Listo','prod-primary',()=>dialog.close()));
    trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dialog.id);trigger.addEventListener('click',()=>{if(!busy)dialog.showModal();});
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>{if(trigger.isConnected)trigger.focus({preventScroll:true});});return dialog;
  }

  const orderDialog=node('dialog','prod-order-dialog');orderDialog.setAttribute('aria-labelledby','prod-order-title');
  const orderTitle=node('h2','','Organizar procesos');orderTitle.id='prod-order-title';
  const orderList=node('ol','prod-order-list'),orderError=node('p','prod-feedback');orderError.setAttribute('role','status');
  let draftOrder=[];
  const orderSave=button('Guardar orden','prod-primary',()=>void commitOrder());
  orderDialog.append(orderTitle,node('p','prod-hint','Cambia la posición con las flechas o elige un número. Se aplica a Estatus, Eficiencias y al reporte de este equipo en este dispositivo.'),orderList,orderError);
  const orderActions=node('div','prod-dialog-actions');orderActions.append(button('Agrupar conversiones','prod-secondary',()=>{draftOrder=productionOrderedRows(report).map(([id])=>id);renderOrder();}),button('Cancelar','prod-secondary',()=>orderDialog.close()),orderSave);orderDialog.append(orderActions);root.append(orderDialog);
  orderDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  function openOrder(){if(busy||!report)return;draftOrder=productionOrderedRows(report,processOrder).map(([id])=>id);orderError.textContent='';renderOrder();orderDialog.showModal();}
  function moveOrder(id,to){const from=draftOrder.indexOf(id);if(from<0||!Number.isInteger(to)||to<0||to>=draftOrder.length)return;draftOrder.splice(from,1);draftOrder.splice(to,0,id);renderOrder(id);}
  function renderOrder(focusId){
    orderList.replaceChildren();for(const [index,id]of draftOrder.entries()){
      const row=node('li'),name=node('span','',report.rows[id].name||id),position=node('select');position.setAttribute('aria-label','Posición de '+name.textContent);
      for(let n=0;n<draftOrder.length;n++){const option=node('option','',String(n+1));option.value=String(n);position.append(option);}position.value=String(index);position.addEventListener('change',()=>moveOrder(id,Number(position.value)));
      const up=button('↑','prod-order-arrow',()=>moveOrder(id,index-1)),down=button('↓','prod-order-arrow',()=>moveOrder(id,index+1));up.disabled=index===0;down.disabled=index===draftOrder.length-1;up.setAttribute('aria-label','Subir '+name.textContent);down.setAttribute('aria-label','Bajar '+name.textContent);row.dataset.processId=id;row.append(position,name,up,down);orderList.append(row);
    }if(focusId)[...orderList.children].find(row=>row.dataset.processId===focusId)?.querySelector('select').focus({preventScroll:true});
  }
  async function commitOrder(){
    if(busy)return;if(!orderWritable){orderError.textContent='No se puede sobrescribir el orden anterior porque no se pudo leer. Cierra y vuelve a abrir la herramienta para reintentar.';return;}
    const next=normalizeProductionOrder(draftOrder);lock(true);orderSave.disabled=true;
    try{await serial(()=>getServices().storage.putText(productionOrderKey(contextValue.teamId),JSON.stringify(next)));processOrder=next;orderDialog.close();render();message('Orden guardado para este equipo.');}
    catch{orderError.textContent='No se pudo guardar el orden. Tu orden anterior y la captura se conservan; puedes reintentar.';}
    finally{lock(false);orderSave.disabled=false;if(orderDialog.open)renderOrder();if(orderDialog.open)orderSave.focus({preventScroll:true});else panels[tab]?.querySelector('.prod-order-open')?.focus({preventScroll:true});}
  }
  function renderChart(){
    const section=node('section','prod-chart');section.setAttribute('aria-label','Gráfica de eficiencias');const rows=productionChartRows(report,processOrder);
    const top=node('div','prod-chart-top'),copy=node('div');copy.append(node('p','prod-eyebrow','RENDIMIENTO DEL TURNO'),node('h3','','Eficiencias por proceso'));top.append(copy,node('span','prod-chart-shift',report.efficiencyShift));section.append(top);
    if(!rows.length){section.append(node('p','prod-chart-empty','Ingresa una meta y producción real para ver tus barras aquí.'));return section;}
    const maximum=Math.max(100,Math.ceil(Math.max(...rows.map(row=>row.efficiency))/20)*20),scale=node('div','prod-chart-scale');scale.append(node('span','','0 %'),node('span','','Escala hasta '+fmt(maximum)+' %'));section.append(scale);
    const list=node('div','prod-chart-bars');const groups=productionChartGroups(report,processOrder);list.dataset.groups=String(groups.length);for(const group of groups){const block=node('section','prod-chart-group'),groupRows=node('div','prod-chart-group-rows');block.setAttribute('aria-label',group.name);block.append(groupRows);for(const row of group.rows){const item=node('article','prod-chart-row');item.dataset.level=row.level;const head=node('div','prod-chart-label');head.append(node('strong','',row.name),node('output','',fmt(row.efficiency)+' %'));const track=node('div','prod-chart-track');track.setAttribute('role','meter');track.setAttribute('aria-label',row.name);track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax',String(maximum));track.setAttribute('aria-valuenow',String(row.efficiency));track.setAttribute('aria-valuetext',fmt(row.efficiency)+' por ciento; meta 100 por ciento');const fill=node('span','prod-chart-fill'),target=node('span','prod-chart-target');fill.style.width=(row.efficiency/maximum*100)+'%';target.style.left=(100/maximum*100)+'%';track.append(fill,target);item.append(head,track);
const waste=node('div','prod-chart-waste'),wasteHead=node('div','prod-chart-waste-label');wasteHead.append(node('span','','Desperdicio'),node('span','',fmt(row.wasteActual)+(row.wasteActual===null?'':' %')+' · Meta '+fmt(row.wasteTarget)+(row.wasteTarget===null?'':' %')));waste.append(wasteHead);const comparison=productionWasteBar(row);if(comparison){waste.dataset.level=comparison.level;const wasteTrack=node('div','prod-chart-track prod-chart-waste-track');wasteTrack.setAttribute('role','meter');wasteTrack.setAttribute('aria-label','Desperdicio de '+row.name);wasteTrack.setAttribute('aria-valuemin','0');wasteTrack.setAttribute('aria-valuemax',String(comparison.maximum));wasteTrack.setAttribute('aria-valuenow',String(comparison.actual));wasteTrack.setAttribute('aria-valuetext',fmt(comparison.actual)+' por ciento; meta máxima '+fmt(comparison.target)+' por ciento');const wasteFill=node('span','prod-chart-fill'),wasteMarker=node('span','prod-chart-target');wasteFill.style.width=comparison.fill+'%';wasteMarker.style.left=comparison.marker+'%';wasteTrack.append(wasteFill,wasteMarker);waste.append(wasteTrack);}item.append(waste);groupRows.append(item);}list.append(block);}section.append(node('h4','prod-chart-processes','Procesos'),list,node('p','prod-chart-legend','Verde ≥ 90 % · Naranja 80–89,99 % · Rojo < 80 % · Línea vertical: meta 100 %. Desperdicio: barra secundaria, menor es mejor; rojo si supera su meta.'));return section;
  }

  const defaultsDialog=node('dialog','prod-defaults-dialog');defaultsDialog.setAttribute('aria-labelledby','prod-defaults-title');
  const defaultsTitle=node('h2','','Valores fijos por mes');defaultsTitle.id='prod-defaults-title';
  const defaultsMonth=field('Mes de las metas','month'),defaultsList=node('div','prod-defaults-list'),defaultsError=node('p','prod-feedback');defaultsError.setAttribute('role','status');let defaultsDraft={};
  const replaceLabel=node('label','prod-check'),replaceDefaults=node('input');replaceDefaults.type='checkbox';replaceLabel.append(replaceDefaults,node('span','','Reemplazar estos valores en el borrador actual (se guardará una copia anterior)'));
  const defaultsSave=button('Guardar valores fijos','prod-primary',()=>void saveDefaults());const defaultsActions=node('div','prod-dialog-actions');defaultsActions.append(button('Cancelar','prod-secondary',()=>defaultsDialog.close()),defaultsSave);
  defaultsDialog.append(defaultsTitle,node('p','prod-hint','Configura por mes la meta de desperdicio, el total disponible y si cuentas máquinas o estaciones. Estos valores se reutilizan en reportes nuevos y meses siguientes hasta que los cambies.'),defaultsMonth.wrap,defaultsList,replaceLabel,defaultsError,defaultsActions);root.append(defaultsDialog);
  defaultsMonth.input.addEventListener('change',()=>{if(validDefaultsMonth(defaultsMonth.input.value))renderDefaults();else defaultsError.textContent='Selecciona un mes válido.';});defaultsDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  function openDefaults(){if(busy||!report)return;const requested=(report.efficiencyDate??report.date).slice(0,7);defaultsMonth.input.value=validDefaultsMonth(requested)?requested:productionTimingFor().date.slice(0,7);replaceDefaults.checked=false;defaultsError.textContent=defaultsWritable?'':'No se pudo leer la configuración anterior. Reabre la herramienta para reintentar sin sobrescribirla.';renderDefaults();defaultsDialog.showModal();}
  function renderDefaults(){defaultsList.replaceChildren();defaultsDraft={};for(const [id,row]of productionOrderedRows(report,processOrder)){
    const value=productionDefaultsFor(defaults,defaultsMonth.input.value,id,contextValue.plantId),reportMonth=(report.efficiencyDate??report.date).slice(0,7);if(defaultsMonth.input.value===reportMonth&&!value.wasteTarget&&row.wasteTarget)value.wasteTarget=row.wasteTarget;defaultsDraft[id]={...value};const entry=node('section','prod-defaults-row');entry.append(node('strong','',row.name));
    entry.append(inputField('Meta desperdicio %',value.wasteTarget,v=>{defaultsDraft[id].wasteTarget=v;},{numeric:true,max:32}),inputField('Total disponible',value.totalCount,v=>{defaultsDraft[id].totalCount=v;},{numeric:true,max:12}));
    const label=node('label','prod-field'),kind=node('select');label.append(node('span','','Tipo de recurso'),kind);for(const [key,text]of [['machine','Máquinas'],['station','Estaciones']]){const option=node('option','',text);option.value=key;kind.append(option);}kind.value=value.countKind;kind.addEventListener('change',()=>defaultsDraft[id].countKind=kind.value);entry.append(label);defaultsList.append(entry);
  }}
  async function saveDefaults(){if(busy)return;if(!defaultsWritable){defaultsError.textContent='Reabre la herramienta para leer los valores anteriores antes de modificarlos.';return;}const month=defaultsMonth.input.value;let next;
    try{next=normalizeProductionDefaults({...defaults,months:{...defaults.months,[month]:{...defaults.months[month],...defaultsDraft}}});}catch(error){defaultsError.textContent=error.message;return;}
    const apply=[(report.efficiencyDate??report.date).slice(0,7),report.date.slice(0,7)].includes(month),replace=apply&&replaceDefaults.checked;lock(true);
    try{await serial(async()=>{const storage=getServices().storage;await storage.putText(productionDefaultsKey(contextValue.plantId),JSON.stringify(next));});defaults=next;if(apply){const updated=applyProductionDefaults(report,defaults,{replace,month});report=replace?archiveProductionReport(updated,report):updated;stamp();}defaultsDialog.close();render();message('Valores fijos guardados para '+month+'. Se conservan los meses anteriores y la producción capturada.');}
    catch{defaultsError.textContent='No se pudieron guardar los valores fijos. Tu captura y configuración anterior se conservan. Puedes reintentar.';}
    finally{lock(false);if(orderDialog.open)renderOrder();if(defaultsDialog.open)defaultsSave.focus({preventScroll:true});else fixedButton.focus({preventScroll:true});}
  }
  function definition(id){return report.catalogSnapshot?.processes.find(p=>p.id===id)||catalog.processes.find(p=>p.id===id)||{id,name:report.rows[id]?.name||id,products:[],actions:[]};}
  function rowEdit(id,key,value){report.rows[id][key]=value;stamp();}
  async function saveProductHistory(storage){
    if(!productHistoryWritable||!Object.values(productHistory).some(values=>values.length))return;
    try{await storage.putText(productionProductsKey(contextValue.plantId),JSON.stringify(productHistory));productHistoryWarning='';}
    catch{productHistoryWarning='El borrador se conserva; no se pudo guardar la lista de productos. Puedes reintentar guardando de nuevo.';}
  }
  function productPicker(id,row,process){
    const wrap=node('div','prod-product-picker'),label=node('label','prod-field');label.append(node('span','','Producto'));
    const select=node('select');select.setAttribute('aria-label','Producto de '+row.name);label.append(select);
    const entry=node('div','prod-product-entry');entry.hidden=true;
    const input=inputField('Nuevo producto',row.product,v=>rowEdit(id,'product',v),{list:productionProductOptions(process.products,productHistory[id],[row.product]),max:200});
    const text=input.querySelector('input');text.placeholder='Escribe o elige uno guardado';text.setAttribute('aria-label','Nuevo producto de '+row.name);
    const refresh=()=>{const values=productionProductOptions(process.products,productHistory[id],[row.product]);select.replaceChildren();for(const value of ['',...values]){const option=node('option','',value||'Sin indicar');option.value=value;select.append(option);}const add=node('option','','+ Escribir producto…');add.value='__new_product__';select.append(add);select.value=values.find(value=>value.toLocaleLowerCase('es')===(productionProductOptions([row.product])[0]||'').toLocaleLowerCase('es'))||'';const suggestions=input.querySelector('datalist');suggestions.replaceChildren();for(const value of values){const option=node('option');option.value=value;suggestions.append(option);}};
    const remember=()=>{const values=productionProductOptions(process.products,productHistory[id],[row.product]),match=values.find(value=>value.toLocaleLowerCase('es')===row.product.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('es'));rowEdit(id,'product',match||'');productHistory[id]=productionProductOptions(productHistory[id],[row.product]);refresh();};
    const finish=()=>{remember();entry.hidden=true;label.hidden=false;select.focus({preventScroll:true});};
    const done=button('✓','prod-product-done',finish);done.setAttribute('aria-label','Aceptar producto de '+row.name);
    text.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();finish();}});
    text.addEventListener('change',remember);
    select.addEventListener('change',()=>{if(select.value==='__new_product__'){label.hidden=true;entry.hidden=false;text.value=row.product;text.focus({preventScroll:true});}else{rowEdit(id,'product',select.value);remember();}});
    entry.append(input,done);wrap.append(label,entry);refresh();return wrap;
  }
  function renderStatus(focusId=null){
    statusPanel.replaceChildren();const intro=node('div','prod-panel-intro');intro.append(node('div','', 'Procesos y máquinas'));
    intro.append(button('↕ Ordenar','prod-text-button prod-order-open',openOrder));statusPanel.append(intro,node('p','prod-hint','Cambia cada estado con el interruptor. Los datos de producción se conservan.'));
    if(!Object.keys(report.rows).length){statusPanel.append(node('p','prod-empty','Agrega procesos al catálogo y aplícalos al borrador para comenzar.'));return;}
    const grid=node('div','prod-status-grid');statusPanel.append(grid);
    for(const [id,row] of productionOrderedRows(report,processOrder)){
      const process=definition(id),card=node('article','prod-process');card.dataset.rowId=id;card.dataset.state=row.active===true?'on':'off';
      const head=node('div','prod-process-head'),copy=node('div');copy.append(node('h2','',row.name||process.name));const status=node('span','prod-machine-status',row.active===true?'En funcionamiento':'Inactivo');copy.append(status);
      const toggle=button('','prod-switch',()=>{row.active=row.active===true?false:true;row.runningCount=productionDefaultRunningCount(row);stamp();renderStatus(id);});toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(row.active===true));toggle.setAttribute('aria-label',(row.active===true?'Apagar ':'Activar ')+(row.name||process.name));toggle.append(node('span','prod-switch-thumb'));head.append(copy,toggle);card.append(head);
      const edit=(key,value)=>rowEdit(id,key,value);
      const fields=node('div','prod-row-fields prod-status-inline');fields.append(productPicker(id,row,process),selectInput('Estado / acción',row.action,process.actions,v=>edit('action',v)),inputField('Comentario',row.comment,v=>edit('comment',v),{multiline:true,max:2000}));card.append(fields);
      const countLabels=productionCountLabels(row),editSummary=button('','prod-status-counts');editSummary.setAttribute('aria-label','Editar cantidades de '+(row.name||process.name));const refreshCounts=()=>{const total=String(row.totalCount??'').trim(),running=String(row.runningCount??'').trim();editSummary.textContent=total?(running||total)+'/'+total:'—/—';};refreshCounts();
      const editCount=(key,value)=>{edit(key,value);refreshCounts();};const counts=node('div','prod-counts-block');counts.append(node('h3','',countLabels.active));const countFields=node('div','prod-two-fields');countFields.append(inputField(countLabels.active,row.runningCount||row.totalCount,v=>editCount('runningCount',v),{numeric:true,max:12}),inputField(countLabels.total,row.totalCount,v=>editCount('totalCount',v),{numeric:true,max:12}));counts.append(countFields);
      const editor=modalEditor('Cantidades · '+(row.name||process.name),[counts],editSummary,'status');editor.dataset.processId=id;head.insertBefore(editSummary,toggle);card.append(editor);grid.append(card);
    }
    if(focusId){const activeCard=[...grid.children].find(card=>card.dataset.rowId===focusId);activeCard?.querySelector('[role=switch]')?.focus({preventScroll:true});}
  }
  function renderEfficiency(){
    effPanel.replaceChildren(node('h2','prod-panel-title','Eficiencias del turno'),button('↕ Ordenar procesos','prod-text-button',openOrder),node('p','prod-hint','Cada proceso marcado necesita meta y producción real. Si estuvo detenido, ingresa 0 y explica el paro; si no corresponde al turno, desmarca su inclusión.'));
    const headings=node('div','prod-efficiency-headings');headings.setAttribute('aria-hidden','true');const group=node('div','prod-efficiency-heading-group');for(const text of ['Proceso / unidad','Meta','Producción real','Eficiencia','Desp. meta %','Desp. real %',''])group.append(node('span','',text));headings.append(group);const cards=node('div','prod-efficiency-grid');effPanel.append(headings,cards);
    for(const [id,row] of productionOrderedRows(report,processOrder)){
      const card=node('article','prod-efficiency-card');card.dataset.rowId=id;const head=node('div','prod-process-head'),label=node('label','prod-check'),check=node('input');check.type='checkbox';check.checked=row.includeEfficiency;label.append(check,node('strong','',row.name||id));head.append(label);card.append(head);
      const unitTag=node('span','prod-unit-tag',row.unit);head.append(unitTag);
      const content=node('div','prod-efficiency-fields');content.hidden=!row.includeEfficiency;const excluded=node('span','prod-efficiency-excluded','No incluida');excluded.hidden=row.includeEfficiency;card.append(excluded);
      const outcome=node('output','prod-efficiency-result');outcome.setAttribute('aria-label','Eficiencia de '+(row.name||id));const wasteResult=node('output','prod-waste-result');wasteResult.setAttribute('aria-live','polite');
      const reason=inputField('Razón / comentario de eficiencia',row.efficiencyComment??row.comment??'',v=>{rowEdit(id,'efficiencyComment',v);update();},{multiline:true,max:2000});
      const reasonHint=node('p','prod-hint','Obligatorio cuando la eficiencia es menor del 90 %.');reason.append(reasonHint);
      const reasonNote=node('span','prod-reason-note'),ok=node('strong','prod-efficiency-ok','OK');ok.setAttribute('aria-label','Eficiencia de al menos 90 %');
      const update=()=>{const result=calculateEfficiency(row),required=requiresEfficiencyReason(row);ok.hidden=!efficiencyMeetsTarget(row);outcome.textContent=result.efficiency===null?'Completa la captura':fmt(result.efficiency)+' %';wasteResult.textContent=result.wasteActual===null?'':fmt(result.wasteActual)+' %';outcome.dataset.level=result.efficiency===null?'empty':required?'below':'met';reason.hidden=!required&&!(row.efficiencyComment??row.comment??'').trim();reason.querySelector('textarea').required=required;reasonHint.hidden=!required;reasonNote.hidden=!required;reasonNote.textContent=(row.efficiencyComment??row.comment??'').trim()?'Motivo registrado':'Añade el motivo';reasonNote.dataset.pending=String(required&&!(row.efficiencyComment??row.comment??'').trim());};
      check.addEventListener('change',()=>{row.includeEfficiency=check.checked;content.hidden=!check.checked;excluded.hidden=check.checked;stamp();update();});
      const grid=node('div','prod-efficiency-capture');grid.append(inputField('Meta',row.target,v=>{rowEdit(id,'target',v);update();},{numeric:true,max:32}),inputField('Producción real',row.actual,v=>{rowEdit(id,'actual',v);update();},{numeric:true,max:32}));
      const resultWrap=node('div','prod-result-wrap');resultWrap.append(node('span','','Eficiencia'),outcome,reasonNote,ok);
      const more=button('Motivo / unidad','prod-efficiency-more');more.setAttribute('aria-label','Unidad y motivo de '+(row.name||id));
      const unitField=inputField('Unidad',row.unit,v=>{rowEdit(id,'unit',v);unitTag.textContent=v;},{list:['sacos','m','kg','unidades'],max:24});
      const wasteTarget=node('div','prod-waste-target');wasteTarget.append(node('span','','Meta desperdicio'),node('strong','',row.wasteTarget!==''?row.wasteTarget+' %':'Sin configurar'));
      const wasteFields=node('div','prod-waste-capture');const modeField=node('label','prod-field'),mode=node('select');modeField.append(node('span','','Cómo ingresar el desperdicio'),mode);for(const [value,label]of [['direct','Ingresar %'],['calculated','Calcular %']]){const option=node('option','',label);option.value=value;mode.append(option);}mode.value=row.wasteMode||'direct';
      const directWaste=inputField('Desperdicio real de Sysprod (%)',row.wasteActual,v=>{rowEdit(id,'wasteActual',v);update();},{numeric:true,max:32});
      const calculatedWaste=node('div','prod-two-fields');calculatedWaste.append(inputField('Libras de producción',row.wasteBase,v=>{rowEdit(id,'wasteBase',v);update();},{numeric:true,max:32}),inputField('Libras de desperdicio',row.wasteAmount,v=>{rowEdit(id,'wasteAmount',v);update();},{numeric:true,max:32}));
      const wasteHint=node('p','prod-hint','Usa la misma unidad en ambas cantidades.');
      const syncWasteMode=()=>{const calculated=mode.value==='calculated';directWaste.hidden=calculated;calculatedWaste.hidden=!calculated;wasteHint.hidden=!calculated;wasteResult.hidden=!calculated;update();};mode.addEventListener('change',()=>{rowEdit(id,'wasteMode',mode.value);syncWasteMode();});wasteFields.append(modeField,directWaste,calculatedWaste,wasteResult,wasteHint);syncWasteMode();
      const details=modalEditor('Eficiencia · '+(row.name||id),[unitField,reason],more,'efficiency');
      const line=node('div','prod-efficiency-bottom');line.append(resultWrap,more);content.append(grid,wasteTarget,wasteFields,line,details);card.append(content);cards.append(card);update();
    }
  }
  function table(headers,rows,highlightRows=[],okRows=[]){const wrap=node('div','prod-table-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',headers.includes('Eficiencia')?'Tabla de eficiencias':'Tabla de estatus');const t=node('table','prod-table'),thead=node('thead'),tr=node('tr');for(const h of headers)tr.append(node('th','',h));thead.append(tr);const tbody=node('tbody');for(const [index,values] of rows.entries()){const r=node('tr');if(highlightRows[index]===true)r.dataset.active='true';for(const [column,value]of values.entries())r.append(node('td',okRows[index]&&column===headers.length-1?'prod-comment-ok':'',String(value)));tbody.append(r);}t.append(thead,tbody);wrap.append(t);return wrap;}
  function renderPreview(){
    previewPanel.replaceChildren();const rows=productionPreviewRows(report,processOrder);previewPanel.append(node('h2','prod-panel-title',PRODUCTION_REPORT_TITLE),node('p','prod-hint',report.teamName+' · Eficiencias '+dateLabel(report.efficiencyDate??report.date)+' · Estatus '+dateLabel(report.date)));
    previewPanel.append(renderChart());
    const columns=node('div','prod-preview-grid'),effBlock=node('section','prod-preview-block'),statusBlock=node('section','prod-preview-block');effBlock.append(node('h3','','Eficiencia / desperdicio · '+report.efficiencyShift));columns.append(effBlock,statusBlock);previewPanel.append(columns);
    const efficiency=rows.filter(row=>row.includeEfficiency);
    if(efficiency.length)effBlock.append(table(['Proceso','Meta','Real','Unidad','Eficiencia','Desp. meta %','Desp. real %','Comentario'],efficiency.map(row=>[row.name,row.target||'Sin datos',row.actual||'Sin datos',row.unit,fmt(row.efficiency)+(row.efficiency===null?'':' %'),fmt(row.wasteTarget)+(row.wasteTarget===null?'':' %'),fmt(row.wasteActual)+(row.wasteActual===null?'':' %'),row.efficiencyComment||'—']),[],efficiency.map(row=>row.meetsTarget))); else effBlock.append(node('p','prod-hint','No se incluyeron procesos en eficiencias.'));
    statusBlock.append(node('h3','','Estatus de planta · '+report.statusShift),table(['Proceso','Estatus','Producto / acción','Comentario'],rows.map(row=>[row.name,row.statusDisplay.status,row.statusDisplay.productAction,row.statusDisplay.observations]),rows.map(row=>row.statusDisplay.active)));
    const issues=validateProductionReport(report,catalog);if(issues.length)previewPanel.append(node('p','prod-hint',issues.length+' datos pendientes antes de compartir. Puedes guardar el borrador aunque esté incompleto.'));
  }
  function renderTiming(){
    const current=productionTimingFor();
    const same=current.date===report.date&&current.efficiencyDate===(report.efficiencyDate??report.date)&&current.efficiencyShift===report.efficiencyShift&&current.statusShift===report.statusShift;
    timingTitle.textContent=report.timingMode==='automatic'?'Turnos automáticos':'Fechas y turnos ajustados';
    timingDescription.textContent='Eficiencias '+report.efficiencyShift+' · '+dateLabel(report.efficiencyDate??report.date)+' → Estatus '+report.statusShift+' · '+dateLabel(report.date)+(same?'':' · Borrador de otro turno. Inicia un nuevo reporte para usar la hora actual.');
  }
  async function newReport(){
    if(busy||!report)return;lock(true);
    try{for(const [id,row] of Object.entries(report.rows))productHistory[id]=productionProductOptions(productHistory[id],[row.product]);report=await serial(async()=>{const storage=getServices().storage,next=await beginNextProductionReport(storage,report,contextValue);await saveProductHistory(storage);return applyProductionDefaults(next,defaults);});dirty=true;catalogChanged=JSON.stringify(catalog.processes.filter(p=>p.enabled))!==JSON.stringify(report.catalogSnapshot.processes);newReportDialog.close();errors.hidden=true;render();message('Nuevo reporte con turnos automáticos. El borrador anterior quedó respaldado. '+productHistoryWarning,!!productHistoryWarning);}
    catch(error){message(error.message||'No se pudo iniciar el reporte. El borrador anterior se conserva.',true);}
    finally{lock(false);}
  }
  function render(){
    context.textContent=report.teamName+' · Planta '+plantName(report.plantId);date.input.value=report.date;effDate.input.value=report.efficiencyDate??report.date;renderTiming();effShift.input.value=report.efficiencyShift;statusShift.input.value=report.statusShift;
    renderStatus();renderEfficiency();renderPreview();selectTab(tab);catalogNotice.hidden=!catalogChanged;
  }
  async function persist(){
    for(const [id,row] of Object.entries(report.rows))productHistory[id]=productionProductOptions(productHistory[id],[row.product]);
    const stored=await serial(async()=>{const storage=getServices().storage,next=await saveProductionDraft(storage,report);await saveProductHistory(storage);return next;});report.updatedAt=stored.updatedAt;dirty=false;return report;
  }
  async function guardedSave(){if(busy||!report)return false;lock(true);try{await persist();message('Borrador guardado en este teléfono. '+productHistoryWarning,!!productHistoryWarning);return true;}catch(error){message(error.message||'No se pudo guardar. Tus datos siguen en esta pantalla.',true);return false;}finally{lock(false);}}
  async function exportReport(callback){
    if(busy||!report)return;const issues=validateProductionReport(report,catalog);errors.replaceChildren();errors.hidden=!issues.length;
    if(issues.length){errors.append(node('strong','','Completa estos datos:'));const list=node('ul');for(const issue of issues)list.append(node('li','',issue));errors.append(list);message('Revisa los datos pendientes antes de generar el PDF.',true);errors.scrollIntoView({block:'start'});return;}
    lock(true);message('Preparando reporte…');try{await persist();const services=getServices(),service=services[callback];if(typeof service!=='function')throw Error('Esta versión todavía no puede generar el PDF. Revisa Actualizaciones.');const snapshot=await services.identifyReport(clone({...report,rows:Object.fromEntries(productionOrderedRows(report,processOrder))}));const result=await service(snapshot,clone(report.catalogSnapshot||catalog));await recordReport(snapshot);message(typeof result==='string'?result:result?.message||'Reporte preparado. Quedó guardado en el historial.');}catch(error){message(error.message||'No se pudo preparar o guardar el reporte; el borrador se conserva.',true);}finally{lock(false);}
  }
  async function prepareImages(previous=null,saveCurrent=true){
    if(busy||!report)return;
    const selected=previous??report,selectedCatalog=previous?.catalogSnapshot??catalog;
    const issues=validateProductionReport(selected,selectedCatalog);errors.replaceChildren();errors.hidden=!issues.length;
    if(issues.length){errors.append(node('strong','','Completa estos datos:'));const list=node('ul');for(const issue of issues)list.append(node('li','',issue));errors.append(list);message('Revisa los datos pendientes antes de generar las imágenes.',true);errors.scrollIntoView({block:'start'});return;}
    lock(true);message('Preparando imágenes…');try{
      if(saveCurrent)await persist();const services=getServices();const snapshot=saveCurrent?await services.identifyReport(clone({...report,rows:Object.fromEntries(productionOrderedRows(report,processOrder))})):clone(selected);
      if(typeof services.onPrepareImages!=='function')throw Error('Esta versión no puede preparar imágenes.');
      const images=await services.onPrepareImages(snapshot,clone(selectedCatalog));if(!Array.isArray(images)||!images.length)throw Error('No se generaron imágenes.');
      let historyError='';if(saveCurrent)try{await recordReport(snapshot);}catch(error){historyError='El reporte se generó, pero no quedó guardado en el historial: '+(error.message||'error de almacenamiento')+'. Descárgalo como respaldo.';}
      imagesList.replaceChildren();imagesDialog.querySelector('.prod-share-all')?.remove();let initialMessage=typeof services.messageForReport==='function'?services.messageForReport(snapshot):'';imageMessage.value=initialMessage;imagesStatus.textContent=historyError;
      imagesList.append(node('p','prod-hint',images.length+' imágenes listas · archivos separados'));
      const actions=node('div','prod-share-all'),view=button('Vista previa','prod-secondary',()=>{previewPages=images;previewIndex=0;showPreview();imagePreviewDialog.showModal();});
      const run=(label,handler)=>button(label,'prod-primary',async()=>{if(busy)return;if(label==='Enviar'&&imageMessage.value===initialMessage&&typeof services.messageForReport==='function'){initialMessage=services.messageForReport(snapshot);imageMessage.value=initialMessage;}if(label==='Enviar'&&!imageMessage.value.trim()){imagesStatus.textContent='Escribe un mensaje para compartir.';imageMessage.focus();return;}if(typeof handler!=='function'){imagesStatus.textContent='Esta función no está disponible en este dispositivo.';return;}lock(true);imagesStatus.textContent='Preparando…';try{imagesStatus.textContent=await handler(images,snapshot,imageMessage.value)||'Confirma el envío en la aplicación elegida.';}catch(error){imagesStatus.textContent=error.message||'No se pudo completar la operación.';}finally{lock(false);}});
      actions.append(view,run('Descargar',services.onDownloadImages),run('Enviar',services.onShareImages));imagesList.after(actions);
      if(historyDialog.open)historyDialog.close();imagesDialog.showModal();message(historyError||'Reporte listo para revisar y guardado en el historial.',Boolean(historyError));
    }catch(error){message(error.message||'No se pudieron preparar las imágenes; el borrador se conserva.',true);}finally{lock(false);}
  }
  async function open(options={}){
    if(busy)return false;if(!root.hidden)return true;const services=getServices();contextValue={teamId:options.teamId||services.teamId,teamName:options.teamName||services.teamName,plantId:options.plantId||services.plantId||'sacos'};
    download.hidden=typeof services.onDownload!=='function';imagesButton.hidden=typeof services.onPrepareImages!=='function';priorAppHidden=app?.hidden??false;if(app)app.hidden=true;root.hidden=false;root.focus();lock(true);report=null;catalog=null;catalogChanged=false;errors.hidden=true;for(const panel of Object.values(panels))panel.replaceChildren();context.textContent=contextValue.teamName+' · Planta '+plantName(contextValue.plantId);message('Abriendo reporte…');
    try{if(!services.storage)throw Error('No hay almacenamiento disponible.');await services.storage.prepare?.(contextValue.plantId,contextValue.teamId);const catRaw=await services.storage.getText(catalogKey(contextValue.plantId));const raw=await services.storage.getText(productionDraftKey(contextValue.teamId));const opened=openProductionData(catRaw?JSON.parse(catRaw):null,raw?JSON.parse(raw):null,contextValue);({catalog,report}=opened);if(services.storage.receivesSettings)addMissingSharedProcesses(report,catalog,contextValue);productHistory=Object.create(null);productHistoryWritable=true;productHistoryWarning='';try{const productsRaw=await services.storage.getText(productionProductsKey(contextValue.plantId));productHistory=normalizeProductionProducts(productsRaw?JSON.parse(productsRaw):null);}catch{productHistoryWritable=false;productHistoryWarning='No se pudo leer la lista de productos. Tu borrador está disponible y la lista original se conserva sin sobrescribirla.';}processOrder=null;orderWritable=true;try{const savedOrder=await services.storage.getText(productionOrderKey(contextValue.teamId));processOrder=normalizeProductionOrder(savedOrder?JSON.parse(savedOrder):null);}catch{orderWritable=false;productHistoryWarning+=' No se pudo leer el orden anterior; se conserva sin sobrescribir.';}defaults={version:1,months:{}};defaultsWritable=true;try{const rawDefaults=await services.storage.getText(productionDefaultsKey(contextValue.plantId));defaults=normalizeProductionDefaults(rawDefaults?JSON.parse(rawDefaults):null);report=applyProductionDefaults(report,defaults);}catch{defaultsWritable=false;productHistoryWarning+=' No se pudieron leer los valores fijos; se conserva el original sin sobrescribir.';}dirty=false;catalogChanged=JSON.stringify(catalog.processes.filter(p=>p.enabled))!==JSON.stringify(report.catalogSnapshot.processes);tab='status';render();message([services.storage.message?.(),opened.warning,productHistoryWarning].filter(Boolean).join(' '),!!(opened.warning||productHistoryWarning));return true;}catch(error){message(error.message||'No se pudo abrir el borrador. No se sobrescribió ningún dato.',true);return false;}finally{lock(false);}
  }
  async function close(){if(busy)return false;if(root.hidden)return true;if(report&&dirty&&!(await guardedSave()))return false;for(const dialog of root.querySelectorAll('dialog[open]'))dialog.close();newReportDialog.close();root.hidden=true;if(app)app.hidden=priorAppHidden;getServices().onClose?.();return true;}
  function openCatalog(){if(busy||!catalog)return;catalogError.textContent='';processSelect.replaceChildren();const addOption=node('option','','+ Nuevo proceso');addOption.value='';processSelect.append(addOption);for(const p of catalog.processes){const option=node('option','',p.name+(p.enabled?'':' (archivado)'));option.value=p.id;processSelect.append(option);}loadProcess(catalog.processes[0]?.id||null);catalogDialog.showModal();}
  function loadProcess(id){editedProcessId=id||null;const process=catalog.processes.find(p=>p.id===id);processSelect.value=process?.id||'';processName.input.value=process?.name||'';unit.input.value=process?.unit||'unidades';efficiencyInput.checked=process?.efficiency===true;products.value=(process?.products||[]).join('\n');actions.value=(process?.actions||['Producción','Arranque','Cambio de orden','Mantenimiento','Sin orden']).join('\n');archive.hidden=!process;archive.textContent=process?.enabled===false?'Restaurar proceso':'Quitar proceso';catalogSave.textContent=process?'Guardar cambios':'Agregar proceso';catalogTitle.textContent=process?'Catálogo de procesos':'Nuevo proceso';catalogError.textContent='';}
  const lines=value=>value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  async function commitCatalog(next){await serial(()=>getServices().storage.putText(catalogKey(contextValue.plantId),JSON.stringify(next)));catalog=next;catalogChanged=true;catalogNotice.hidden=false;}
  async function saveProcess(){
    if(busy)return;lock(true);try{const id=editedProcessId||'p-'+crypto.randomUUID();const process={id,name:processName.input.value,unit:unit.input.value,efficiency:efficiencyInput.checked,products:lines(products.value),actions:lines(actions.value),enabled:catalog.processes.find(p=>p.id===id)?.enabled!==false};const list=catalog.processes.map(p=>p.id===id?process:p);if(!editedProcessId)list.push(process);const next=normalizeCatalog({...catalog,processes:list},contextValue.plantId);await commitCatalog(next);catalogDialog.close();message('Catálogo guardado. Aplica los cambios al borrador cuando quieras.');}catch(error){catalogError.textContent=error.message||'No se pudo guardar el catálogo.';}finally{lock(false);}}
  async function archiveProcess(){if(busy||!editedProcessId)return;const process=catalog.processes.find(p=>p.id===editedProcessId),enabled=process.enabled===false;if(!enabled&&!confirm('¿Quitar '+process.name+' del catálogo activo? Los reportes anteriores se conservarán.'))return;lock(true);try{const next=normalizeCatalog({...catalog,processes:catalog.processes.map(p=>p.id===editedProcessId?{...p,enabled}:p)},contextValue.plantId);await commitCatalog(next);catalogDialog.close();message(enabled?'Proceso restaurado. Puedes aplicarlo al borrador.':'Proceso archivado. Puedes aplicar el catálogo al borrador.');}catch(error){catalogError.textContent=error.message||'No se pudo actualizar el catálogo.';}finally{lock(false);}}
  async function applyCatalog(){
    if(busy||!report)return;if(!confirm('¿Aplicar el catálogo a este borrador? Se guardará una copia anterior. Los datos de los procesos que continúan se conservarán.'))return;
    lock(true);try{const before=clone(report),next=archiveProductionReport(applyProductionDefaults(reconcileProductionCatalog(report,catalog),defaults),before);const storage=getServices().storage;await serial(async()=>{await storage.putText(productionDraftKey(next.teamId),JSON.stringify(next));});report=next;dirty=false;catalogChanged=false;render();message('Catálogo aplicado. La versión anterior del borrador quedó respaldada.');}catch(error){message(error.message||'No se aplicó el catálogo. El borrador sigue en esta pantalla.',true);}finally{lock(false);}}
  return {open,close,isOpen:()=>!root.hidden,isBusy:()=>busy};
}
