/** PDF local de alta resolución; el mismo snapshot produce tablas y gráfico. */
import {calculateEfficiency,validateProductionReport,efficiencyRows,efficiencyBand,productionStatusDisplay,efficiencyMeetsTarget,efficiencyCommentDisplay,parseProductionNumber,PRODUCTION_REPORT_TITLE} from './production-model.js';
import {drawReportBrand,drawSuperToolsBrand} from './report-brand.js';
const W=595,H=842,PDF_SCALE=2,IMAGE_SCALE=4.8,M=32;
const encoder=new TextEncoder();
const ascii=s=>encoder.encode(s);
function join(chunks){const out=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return out;}
export function pdfBytesDataUrl(bytes){let raw='';for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));return 'data:application/pdf;base64,'+btoa(raw);}
export function productionReportFileName(report){return 'reporte-'+String(report.plantId).replace(/[^A-Za-z0-9_-]/g,'').slice(0,20)+'-'+String(report.date).replace(/[^0-9-]/g,'')+'.pdf';}
export function productionShareMessage(report, now=new Date()){
 const hour=now.getHours(), greeting=hour<12?'Buenos días':hour<18?'Buenas tardes':'Buenas noches';
 const sent=[String(now.getDate()).padStart(2,'0'),String(now.getMonth()+1).padStart(2,'0'),now.getFullYear()].join('/');
 return greeting+', comparto eficiencias del turno '+report.efficiencyShift+' y estatus de planta para el turno '+report.statusShift+'. '+sent+'.';
}
export function encodeJpegPdf(pages){
 if(!Array.isArray(pages)||!pages.length||pages.length>100)throw Error('Número de páginas no válido.');
 const chunks=[ascii('%PDF-1.4\n%SuperTools\n')],offsets=[0];let length=chunks[0].length;
 const add=(id,body)=>{offsets[id]=length;const parts=[ascii(id+' 0 obj\n'),...(Array.isArray(body)?body:[ascii(body)]),ascii('\nendobj\n')];for(const c of parts){chunks.push(c);length+=c.length;}};
 add(1,'<< /Type /Catalog /Pages 2 0 R >>');
 add(2,'<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 pages.forEach((page,i)=>{const id=3+i*3,pageHeight=page.pageHeight??H;if(!(page.bytes instanceof Uint8Array)||page.bytes[0]!==255||page.bytes[1]!==216||page.width<1||page.height<1||!Number.isFinite(pageHeight)||pageHeight<1||pageHeight>14400)throw Error('Página de reporte no válida.');
 add(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 '+pageHeight+'] /Resources << /XObject << /PageImage '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>');
 add(id+1,[ascii('<< /Type /XObject /Subtype /Image /Width '+page.width+' /Height '+page.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+page.bytes.length+' >>\nstream\n'),page.bytes,ascii('\nendstream')]);
 const content='q\n595 0 0 '+pageHeight+' 0 0 cm\n/PageImage Do\nQ';add(id+2,'<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream');});
 const xref=length,count=3+pages.length*3;
 const table='xref\n0 '+count+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
 chunks.push(ascii(table+'trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n'));
 const bytes=join(chunks);if(bytes.length>8*1024*1024)throw Error('El PDF supera 8 MiB. Reduce la extensión del reporte.');return bytes;
}
export function wrapReportText(ctx,value,width){
 const result=[];for(const paragraph of String(value??'').split('\n')){let line='';for(const word of paragraph.split(/\s+/)){if(!word)continue;if(ctx.measureText(line?(line+' '+word):word).width<=width){line=line?line+' '+word:word;continue;}if(line){result.push(line);line='';}let fragment='';for(const c of word){if(fragment&&ctx.measureText(fragment+c).width>width){result.push(fragment);fragment='';}fragment+=c;}line=fragment;}result.push(line);}return result.length?result:[''];
}
export function createProductionPdf(report,catalog,{createCanvas=()=>document.createElement('canvas'),onPage=null,scale=PDF_SCALE,imagesOnly=false,brandLogo=null,superToolsLogo=null}={}){
 const errors=validateProductionReport(report,catalog);if(errors.length)throw Error(errors.slice(0,5).join('\n'));
 const pages=[],entries=Object.entries(report.rows),eff=efficiencyRows(report);
 const measureCanvas=createCanvas();measureCanvas.width=1;measureCanvas.height=1;
 const measureContext=measureCanvas.getContext('2d');if(!measureContext)throw Error('No se pudo medir el reporte.');
 const fmt=value=>{const parsed=typeof value==='number'&&Number.isFinite(value)?{kind:'number',value}:parseProductionNumber(value);return parsed.kind==='number'?parsed.value.toLocaleString('es-HN',{maximumFractionDigits:2}):'Sin dato';};
 const pct=value=>value===null?'Sin dato':fmt(value)+' %';
 const supervisorName=String(report.supervisorName??'').trim()||'Supervisor no identificado';
 const plant=report.plantId==='sacos'?'Sacos':report.plantId==='polietileno'?'Polietileno':report.plantId;
 const contextLine='Planta '+plant+' · Supervisor: '+supervisorName;
 const titleTop=brandLogo||superToolsLogo?82:44;
 const effHeaders=['Proceso / unidad','Meta','Real','Eficiencia','Meta desp.','Real desp.','Comentarios'],effWidths=[94,58,58,60,51,51,159];
 const statusHeaders=['Proceso','Estatus','Producto / acción','Observaciones'],statusWidths=[108,97,155,171];
 const effRecords=eff.map(([,r])=>{const c=calculateEfficiency(r);return [r.name+' ('+r.unit+')',fmt(r.target),fmt(r.actual),pct(c.efficiency),pct(c.wasteTarget),pct(c.wasteActual),efficiencyCommentDisplay(r)];});
 const statusRecords=entries.map(([,r])=>{const display=productionStatusDisplay(r);return [r.name,display.status,display.productAction,display.observations];});
 const legendText='Naranja: 80 % a menos de 90 %. Rojo: menos de 80 %. Marca vertical: 100 % de la meta. Desperdicio: barra secundaria con escala propia; menor es mejor, rojo si supera su meta.';
 const wrap=(value,width,font)=>{measureContext.font=font;return wrapReportText(measureContext,value,width);};
 const dateLine=section=>section==='Eficiencias'
  ?report.efficiencyShift+' · '+(report.efficiencyDate??report.date).split('-').reverse().join('/')
  :report.statusShift+' · '+report.date.split('-').reverse().join('/');
 const headerHeight=section=>titleTop+wrap(PRODUCTION_REPORT_TITLE,W-2*M,'700 18px Arial').length*22+8+24
  +wrap(contextLine,W-2*M,'400 10px Arial').length*13+4
  +wrap(dateLine(section),W-2*M,'400 10px Arial').length*13+20;
 const rowLines=(record,widths)=>record.map((value,i)=>wrap(value,widths[i]-10,'400 9px Arial'));
 const tableHeight=(records,widths)=>34+records.reduce((sum,record)=>sum+Math.max(...rowLines(record,widths).map(lines=>lines.length))*12+12,0)+16;
 const legendLines=wrap(legendText,W-2*M,'400 8px Arial');
 const effBodyHeight=eff.length?tableHeight(effRecords,effWidths)+28+eff.reduce((sum,[,r])=>{const c=calculateEfficiency(r);return sum+(c.wasteTarget!==null&&c.wasteActual!==null?56:39);},0)+legendLines.length*11+14:28;
 const sheetHeights={
  Eficiencias:Math.ceil(headerHeight('Eficiencias')+effBodyHeight+48),
  Estatus:Math.ceil(headerHeight('Estatus')+26+tableHeight(statusRecords,statusWidths)+48),
 };
 const drawSheet=(section,index)=>{
  const height=sheetHeights[section];
  if(height>14400)throw Error('El reporte es demasiado largo para una sola hoja. Reduce las observaciones.');
  const renderScale=Math.min(scale,8192/height,8192/W);
  const canvas=index===0?measureCanvas:createCanvas();
  canvas.width=Math.round(W*renderScale);canvas.height=Math.ceil(height*renderScale);
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo dibujar el reporte.');
  ctx.scale(renderScale,renderScale);
  const text=(value,x,top,size=10,color='#183142',weight=400)=>{ctx.font=weight+' '+size+'px Arial, sans-serif';ctx.fillStyle=color;ctx.textBaseline='top';ctx.fillText(String(value),x,top);};
  const rect=(x,top,width,boxHeight,color)=>{ctx.fillStyle=color;ctx.fillRect(x,top,width,boxHeight);};
  let y=0;rect(0,0,W,height,'#ffffff');rect(0,0,W,8,'#176a69');
  if(superToolsLogo)drawSuperToolsBrand(ctx,superToolsLogo,M,22,36);
  else text('SUPERTOOLS',M,24,9,'#176a69',700);
  if(brandLogo)drawReportBrand(ctx,brandLogo,W-M-120,22,120);
  const titleLines=wrap(PRODUCTION_REPORT_TITLE,W-2*M,'700 18px Arial');
  titleLines.forEach((line,i)=>text(line,M,titleTop+i*22,18,'#102e3f',700));y=titleTop+titleLines.length*22+8;
  text(section,M,y,14,'#102e3f',700);y+=24;
  const contextLines=wrap(contextLine,W-2*M,'400 10px Arial');
  contextLines.forEach((line,i)=>text(line,M,y+i*13,10));y+=contextLines.length*13+4;
  const dateLines=wrap(dateLine(section),W-2*M,'400 10px Arial');
  dateLines.forEach((line,i)=>text(line,M,y+i*13,10,'#536b79'));y+=dateLines.length*13+20;
  const table=(headers,widths,records,highlightRows=[],okRows=[])=>{
   rect(M,y,W-2*M,34,'#e7f0f0');let x=M;
   headers.forEach((label,i)=>{wrap(label,widths[i]-10,'700 8.5px Arial').forEach((line,j)=>text(line,x+5,y+6+j*10,8.5,'#164c52',700));x+=widths[i];});y+=34;
   records.forEach((record,rowIndex)=>{const lines=rowLines(record,widths),rowHeight=Math.max(...lines.map(line=>line.length))*12+12;
    rect(M,y,W-2*M,rowHeight,highlightRows[rowIndex]===true?'#dff3e7':rowIndex%2===0?'#f5f8fa':'#ffffff');let columnX=M;
    lines.forEach((columnLines,i)=>{if(okRows[rowIndex]&&i===headers.length-1){rect(columnX,y,widths[i],rowHeight,'#218547');ctx.font='700 14px Arial, sans-serif';text('OK',columnX+(widths[i]-ctx.measureText('OK').width)/2,y+(rowHeight-14)/2,14,'#ffffff',700);}
     else columnLines.forEach((line,j)=>text(line,columnX+5,y+6+j*12,9,highlightRows[rowIndex]&&i===1?'#17633e':'#183142',highlightRows[rowIndex]&&i===1?700:400));
     columnX+=widths[i];});
    rect(M,y+rowHeight-1,W-2*M,1,'#dfe8ed');y+=rowHeight;});y+=16;
  };
  if(section==='Eficiencias'){
   if(eff.length)table(effHeaders,effWidths,effRecords,[],eff.map(([,r])=>efficiencyMeetsTarget(r)));
   else{text('No se incluyeron procesos para eficiencia.',M,y);y+=28;}
   if(eff.length){text('Cumplimiento de la meta',M,y,15,'#102e3f',700);y+=28;
    const maximum=Math.max(100,...eff.map(([,r])=>calculateEfficiency(r).efficiency||0)),max=Math.ceil(maximum/25)*25;
    for(const [,r] of eff){const c=calculateEfficiency(r),hasWaste=c.wasteTarget!==null&&c.wasteActual!==null;
     text(r.name,M,y,9,'#536b79');y+=15;const width=W-2*M-60;
     rect(M,y,width,10,'#e6edf0');rect(M,y,width*(c.efficiency/max),10,efficiencyBand(r)==='critical'?'#c92532':efficiencyBand(r)==='warning'?'#d97706':'#237b80');
     rect(M+width*100/max,y-2,1,14,'#607584');text(pct(c.efficiency),M+width+8,y-1,9,'#183142',700);y+=17;
     if(hasWaste){const wasteMax=Math.max(c.wasteTarget*1.25,c.wasteActual,.01);
      text('Desperdicio real: '+pct(c.wasteActual)+' · Meta: '+pct(c.wasteTarget),M,y,8,'#536b79');y+=12;
      rect(M,y,width,5,'#e6edf0');rect(M,y,width*c.wasteActual/wasteMax,5,c.wasteActual>c.wasteTarget?'#c92532':'#218547');
      rect(M+width*c.wasteTarget/wasteMax,y-2,1,9,'#607584');y+=12;}else y+=7;
    }
    legendLines.forEach((line,i)=>text(line,M,y+i*11,8,'#687b87'));y+=legendLines.length*11+14;
   }
  }else{
   const active=entries.filter(([,r])=>r.active).length;
   text(active+' procesos en funcionamiento · '+(entries.length-active)+' inactivos',M,y,10,'#176a69',700);y+=26;
   table(statusHeaders,statusWidths,statusRecords,entries.map(([,r])=>r.active===true));
  }
  text('Página '+(index+1)+' de 2',W-102,height-28,8,'#687b87');
  if(onPage)onPage(canvas,canvas.height,section,index);
  if(!imagesOnly){const raw=atob(canvas.toDataURL('image/jpeg',.93).split(',')[1]);pages.push({width:canvas.width,height:canvas.height,pageHeight:height,bytes:Uint8Array.from(raw,c=>c.charCodeAt(0))});}
 };
 drawSheet('Eficiencias',0);drawSheet('Estatus',1);
 return imagesOnly?null:encodeJpegPdf(pages);
}

/** Imágenes recortadas al contenido, dibujadas con el mismo reporte que el PDF. */
export function createProductionImages(report,catalog,{createCanvas=()=>document.createElement('canvas'),brandLogo=null,superToolsLogo=null}={}){
 const images=[];createProductionPdf(report,catalog,{createCanvas,brandLogo,superToolsLogo,scale:IMAGE_SCALE,imagesOnly:true,onPage:(page,height,section,index)=>{
  const crop=createCanvas();crop.width=page.width;crop.height=Math.min(page.height,Math.ceil(height));const context=crop.getContext('2d');if(!context)throw Error('No se pudo preparar la imagen del reporte.');context.drawImage(page,0,0,page.width,crop.height,0,0,page.width,crop.height);
  const dataUrl=crop.toDataURL('image/png');if(!dataUrl.startsWith('data:image/png;base64,')||dataUrl.length>8*1024*1024)throw Error('La imagen del reporte supera el tamaño admitido.');
  images.push({section,index:index+1,dataUrl});
 }});return images;
}
