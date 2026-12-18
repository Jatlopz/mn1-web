import {normalizeProductionReport} from './production-model.js';

const clone=value=>JSON.parse(JSON.stringify(value));
export function productionReportPayload(report){
 const copy=clone(report);
 delete copy.history;
 delete copy.updatedAt;
 delete copy.supervisorName;
 return JSON.stringify(copy);
}

export function readCloudProductionReports(data,teamId){
 if(!data||!Array.isArray(data.reports)||typeof data.more!=='boolean')throw Error('La respuesta del historial no es válida.');
 const reports=data.reports.map(entry=>{
  if(typeof entry?.id!=='string'||entry.team!==teamId||!Number.isFinite(Date.parse(entry.created_at))||typeof entry.payload!=='string')throw Error('Hay un reporte de historial no válido.');
  const raw=JSON.parse(entry.payload);
  const report=normalizeProductionReport(raw,raw.catalogSnapshot,{teamId,plantId:entry.plant},{includeHistory:false});
  return {id:entry.id,savedAt:entry.created_at,report:{...report,supervisorName:String(entry.supervisor_name??'').trim().slice(0,100)}};
 });
 return {reports,more:data.more};
}
