const SVG_NS='http://www.w3.org/2000/svg';

export const TOOL_ICON_IDS=Object.freeze(['announcement','report','production','logbook','lamination','looms']);

export const TOOL_ICON_PARTS=Object.freeze({
 announcement:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['path',{d:'M10 20h8l15-7v22l-15-7h-8Z',class:'tool-icon__solid'}],
  ['path',{d:'m17 28 3 10h-7l-2-10',class:'tool-icon__line'}],
  ['path',{d:'M36 18c3 3 3 9 0 12M39 14c6 5 6 15 0 20',class:'tool-icon__detail'}],
  ['path',{d:'m15 16 2-5 2 5m11 20 2 4 2-4',class:'tool-icon__spark'}],
 ]),
 report:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['path',{d:'M9 17h8l3-5h9l3 5h7v21H9Z',class:'tool-icon__solid'}],
  ['circle',{cx:24,cy:27,r:8,class:'tool-icon__soft'}],
  ['circle',{cx:24,cy:27,r:5,class:'tool-icon__detail'}],
  ['path',{d:'M13 13h5M35 11v5m-2-3h5',class:'tool-icon__spark'}],
 ]),
 production:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['path',{d:'M10 37h29',class:'tool-icon__detail'}],
  ['rect',{x:12,y:25,width:6,height:10,rx:2,class:'tool-icon__soft'}],
  ['rect',{x:21,y:17,width:6,height:18,rx:2,class:'tool-icon__solid'}],
  ['rect',{x:30,y:22,width:6,height:13,rx:2,class:'tool-icon__soft'}],
  ['path',{d:'m11 21 9-7 7 3 10-8m-5 0h5v5',class:'tool-icon__detail'}],
 ]),
 logbook:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['rect',{x:12,y:9,width:25,height:30,rx:5,class:'tool-icon__solid'}],
  ['path',{d:'M18 9v30M22 17h10M22 23h8M22 29h7',class:'tool-icon__detail'}],
  ['circle',{cx:35,cy:35,r:7,class:'tool-icon__soft'}],
  ['path',{d:'M35 31v4l3 2',class:'tool-icon__detail'}],
 ]),
 lamination:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['rect',{x:12,y:8,width:24,height:32,rx:5,class:'tool-icon__solid'}],
  ['rect',{x:17,y:13,width:14,height:7,rx:2,class:'tool-icon__soft'}],
  ['path',{d:'M17 25h3m5 0h3m5 0h-1M17 31h3m5 0h3m5 0h-1M17 36h11',class:'tool-icon__detail'}],
  ['path',{d:'m36 13 4 4-4 4',class:'tool-icon__spark'}],
 ]),
 looms:Object.freeze([
  ['circle',{cx:24,cy:24,r:21,class:'tool-icon__plate'}],
  ['path',{d:'M10 37V12h28v25M8 37h32',class:'tool-icon__detail'}],
  ['path',{d:'M15 14v20m6-20v20m6-20v20m6-20v20',class:'tool-icon__soft-line'}],
  ['path',{d:'M12 20h24M12 28h24',class:'tool-icon__line'}],
  ['circle',{cx:24,cy:24,r:5,class:'tool-icon__solid'}],
  ['path',{d:'m20 24 4-4 4 4-4 4Z',class:'tool-icon__detail'}],
 ]),
});

function svgElement(doc,name,attributes){const element=doc.createElementNS(SVG_NS,name);for(const [key,value] of Object.entries(attributes))element.setAttribute(key,String(value));return element;}

export function createToolIcon(toolId,doc=document){
 const id=TOOL_ICON_IDS.includes(toolId)?toolId:'report';
 const wrap=doc.createElement('span');wrap.className=`tool-icon tool-icon--${id}`;wrap.setAttribute('aria-hidden','true');
 const svg=svgElement(doc,'svg',{viewBox:'0 0 48 48',focusable:'false'});
 for(const [name,attributes] of TOOL_ICON_PARTS[id])svg.append(svgElement(doc,name,attributes));
 wrap.append(svg);return wrap;
}

export function installToolIcons(root=document){
 const controls={announcement:'open-announcement',report:'open-report',production:'open-production',logbook:'open-logbook',lamination:'open-lamination',looms:'open-looms'};
 for(const [toolId,controlId] of Object.entries(controls)){
  const control=root.getElementById?.(controlId);if(!control||control.querySelector(':scope > .tool-icon'))continue;
  const fallback=control.querySelector(':scope > svg');const icon=createToolIcon(toolId,root);if(fallback)fallback.replaceWith(icon);else control.prepend(icon);
 }
}
