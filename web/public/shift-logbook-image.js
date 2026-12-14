import {drawReportBrand,drawSuperToolsBrand} from './report-brand.js';
const WIDTH=1600,HEIGHT=2200,MARGIN=96,CONTENT_WIDTH=WIDTH-MARGIN*2;
const formatDate=value=>new Date(String(value)+'T12:00:00').toLocaleDateString('es-HN',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
const safe=value=>String(value??'').normalize('NFC').trim();

function linesFor(ctx,text,maxWidth){
 const paragraphs=safe(text).split(/\n+/),lines=[];
 for(const paragraph of paragraphs){const words=paragraph.split(/\s+/).filter(Boolean);if(!words.length){lines.push('');continue;}let line='';for(const word of words){const next=line?line+' '+word:word;if(ctx.measureText(next).width<=maxWidth||!line)line=next;else{lines.push(line);line=word;}}if(line)lines.push(line);}
 return lines.length?lines:[''];
}

function reportRows(ctx,report){
 ctx.font='500 28px system-ui, sans-serif';
 return (Array.isArray(report?.entries)?report.entries:[]).map(entry=>{const note=entry.active?(safe(entry.note)||'Sin novedad'):'Inactivo';const lines=linesFor(ctx,note,CONTENT_WIDTH-390);return {name:safe(entry.name)||'Proceso',active:entry.active===true,lines,height:Math.max(112,44+lines.length*38)};});
}

function pagesFor(rows){
 const available=HEIGHT-620,pages=[];let page=[],used=0;
 for(const row of rows){if(page.length&&used+row.height>available){pages.push(page);page=[];used=0;}page.push(row);used+=row.height;}
 if(page.length||!pages.length)pages.push(page);return pages;
}

function drawPage(canvas,report,rows,pageIndex,pageCount,brandLogo,superToolsLogo){
 canvas.width=WIDTH;canvas.height=HEIGHT;const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la imagen de la bitácora.');
 ctx.fillStyle='#f7fafb';ctx.fillRect(0,0,WIDTH,HEIGHT);ctx.fillStyle='#167d73';ctx.fillRect(0,0,WIDTH,22);
 if(superToolsLogo)drawSuperToolsBrand(ctx,superToolsLogo,MARGIN,48,78);
 else{ctx.fillStyle='#147167';ctx.font='800 26px system-ui, sans-serif';ctx.fillText('SUPERTOOLS',MARGIN,92);}
 if(brandLogo)drawReportBrand(ctx,brandLogo,WIDTH-MARGIN-220,42,220);
 ctx.fillStyle='#183646';ctx.font='800 58px system-ui, sans-serif';ctx.fillText('Bitácora de turno',MARGIN,165);ctx.fillStyle='#627783';ctx.font='500 25px system-ui, sans-serif';ctx.fillText('Novedades y seguimiento de planta',MARGIN,210);
 const metaY=260,metaWidth=(CONTENT_WIDTH-32)/3;for(let i=0;i<3;i++){ctx.fillStyle=i===1?'#e9f7f3':'#edf3f5';ctx.fillRect(MARGIN+i*(metaWidth+16),metaY,metaWidth,120);}
 const meta=[['SUPERVISOR',safe(report.supervisor_name)||'Supervisor'],['TURNO',`Turno ${safe(report.shift)||'—'}`],['FECHA',formatDate(report.report_date)]];
 for(let i=0;i<meta.length;i++){const x=MARGIN+i*(metaWidth+16)+24;ctx.fillStyle='#6a7f89';ctx.font='800 19px system-ui, sans-serif';ctx.fillText(meta[i][0],x,metaY+37);ctx.fillStyle='#183646';ctx.font='700 25px system-ui, sans-serif';for(const [lineIndex,line] of linesFor(ctx,meta[i][1],metaWidth-48).slice(0,2).entries())ctx.fillText(line,x,metaY+78+lineIndex*30);}
 let y=430;ctx.fillStyle='#dfeaec';ctx.fillRect(MARGIN,y,CONTENT_WIDTH,58);ctx.fillStyle='#38515e';ctx.font='800 21px system-ui, sans-serif';ctx.fillText('PROCESO',MARGIN+24,y+37);ctx.fillText('NOVEDAD / SEGUIMIENTO',MARGIN+350,y+37);y+=58;
 rows.forEach((row,index)=>{ctx.fillStyle=row.active?(index%2?'#f0f6f6':'#ffffff'):'#eef1f2';ctx.fillRect(MARGIN,y,CONTENT_WIDTH,row.height);ctx.fillStyle=row.active?'#16806f':'#8a969b';ctx.fillRect(MARGIN,y,8,row.height);ctx.fillStyle='#183646';ctx.font='800 25px system-ui, sans-serif';ctx.fillText(row.name,MARGIN+24,y+43);ctx.fillStyle=row.active?'#314a57':'#7b878d';ctx.font=(row.active?'500 ':'italic 600 ')+'28px system-ui, sans-serif';row.lines.forEach((line,lineIndex)=>ctx.fillText(line,MARGIN+350,y+43+lineIndex*38));ctx.strokeStyle='#d8e3e6';ctx.beginPath();ctx.moveTo(MARGIN,y+row.height);ctx.lineTo(WIDTH-MARGIN,y+row.height);ctx.stroke();y+=row.height;});
 ctx.fillStyle='#687c86';ctx.font='500 20px system-ui, sans-serif';ctx.fillText(`Publicado por ${safe(report.supervisor_name)||'Supervisor'}`,MARGIN,HEIGHT-62);ctx.textAlign='right';ctx.fillText(`Página ${pageIndex+1} de ${pageCount}`,WIDTH-MARGIN,HEIGHT-62);ctx.textAlign='left';return canvas.toDataURL('image/png');
}

export function logbookShareMessage(report,now=new Date()){
 const hour=now.getHours(),greeting=hour<12?'Buenos días':hour<18?'Buenas tardes':'Buenas noches';
 return `${greeting}, comparto bitácora del turno ${safe(report?.shift)||'—'} correspondiente al ${formatDate(report?.report_date)}.`;
}

export function createLogbookImages(report,{createCanvas=()=>document.createElement('canvas'),brandLogo=null,superToolsLogo=null}={}){
 const measure=createCanvas(),ctx=measure.getContext('2d');if(!ctx)throw Error('Canvas no disponible.');const pages=pagesFor(reportRows(ctx,report));
 return pages.map((page,index)=>{const canvas=createCanvas();return {index:index+1,section:`Bitácora · ${index+1}/${pages.length}`,dataUrl:drawPage(canvas,report,page,index,pages.length,brandLogo,superToolsLogo)};});
}

export function logbookImageFileName(report,index=1,total=1){const base=`bitacora-turno-${safe(report?.shift).toLocaleLowerCase('es')||'x'}-${safe(report?.report_date)||'fecha'}`;return `${base}${total>1?`-${index}`:''}.png`;}
