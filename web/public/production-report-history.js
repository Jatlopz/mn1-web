import {productionDraftKey,normalizeProductionReport} from './production-model.js';

const clone=value=>JSON.parse(JSON.stringify(value));
export const productionReportHistoryKey=teamId=>productionDraftKey(teamId)+'.saved-reports';

function snapshot(report){
 const copy=clone(report);
 delete copy.history;
 delete copy.updatedAt;
 return copy;
}

export function readSavedProductionReports(raw,teamId){
 if(raw===null||raw===undefined)return [];
 const data=JSON.parse(raw);
 if(data?.version!==1||data.teamId!==teamId||!Array.isArray(data.entries))throw Error('El historial de reportes no se pudo leer. No se modificará.');
 return data.entries.map(entry=>{
  if(typeof entry?.id!=='string'||!Number.isFinite(Date.parse(entry.savedAt))||!entry.report?.catalogSnapshot)throw Error('El historial de reportes contiene una entrada dañada. No se modificará.');
  const report=normalizeProductionReport(entry.report,entry.report.catalogSnapshot,{teamId,plantId:entry.report.plantId},{includeHistory:false});
  return {id:entry.id,savedAt:entry.savedAt,report:{...report,supervisorName:String(entry.report.supervisorName??'').trim().slice(0,100)}};
 });
}

export async function saveProductionReportToHistory(storage,report){
 if(!storage)throw Error('No hay almacenamiento para guardar el historial.');
 const key=productionReportHistoryKey(report.teamId);
 const entries=readSavedProductionReports(await storage.getText(key),report.teamId);
 const current=snapshot(report),previous=entries.at(-1);
 if(previous&&JSON.stringify(snapshot(previous.report))===JSON.stringify(current))return {entries,saved:false};
 const next=[...entries,{id:crypto.randomUUID(),savedAt:new Date().toISOString(),report:current}];
 await storage.putText(key,JSON.stringify({version:1,teamId:report.teamId,entries:next}));
 return {entries:next,saved:true};
}
