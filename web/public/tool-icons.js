const SVG_NS='http://www.w3.org/2000/svg';

export const TOOL_ICON_IDS=Object.freeze(['announcement','report','production','logbook','lamination','looms','checklist']);

export const TOOL_ICON_PARTS=Object.freeze({
 announcement:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:38,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:64,cy:62,rx:52,ry:43,transform:'rotate(-18 64 62)',class:'tool-icon__orbit'}],
  ['path',{d:'m25 77 36-20 42 20-39 23Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m25 77 39 23v15L25 92Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 100 39-23v15l-39 23Z',class:'tool-icon__platform-front'}],
  ['path',{d:'M34 50h24l35-17v48L58 64H34Z',class:'tool-icon__solid'}],
  ['path',{d:'m54 64 8 27H45l-6-27',class:'tool-icon__side'}],
  ['path',{d:'M35 50v14h23l35 17V33L58 50Z',class:'tool-icon__highlight'}],
  ['path',{d:'M99 45c8 8 8 20 0 28M106 36c14 13 14 33 0 46',class:'tool-icon__line'}],
  ['path',{d:'M41 54h13M41 59h13',class:'tool-icon__detail'}],
  ['path',{d:'m27 29 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',class:'tool-icon__spark-fill'}],
  ['circle',{cx:109,cy:24,r:3,class:'tool-icon__spark-fill'}],
 ]),
 report:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:38,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:66,cy:61,rx:53,ry:43,transform:'rotate(22 66 61)',class:'tool-icon__orbit'}],
  ['path',{d:'m26 78 37-20 40 20-39 23Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m26 78 38 23v14L26 93Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 101 39-23v15l-39 22Z',class:'tool-icon__platform-front'}],
  ['path',{d:'M29 47h20l8-11h26l8 11h12v43H29Z',class:'tool-icon__solid'}],
  ['path',{d:'M29 47h74v12H29Z',class:'tool-icon__highlight'}],
  ['circle',{cx:67,cy:68,r:20,class:'tool-icon__side'}],
  ['circle',{cx:67,cy:68,r:13,class:'tool-icon__glass'}],
  ['circle',{cx:62,cy:63,r:4,class:'tool-icon__shine'}],
  ['rect',{x:35,y:38,width:15,height:9,rx:4,class:'tool-icon__soft'}],
  ['path',{d:'M37 52h13',class:'tool-icon__detail'}],
  ['path',{d:'M94 30v12m-6-6h12',class:'tool-icon__spark'}],
  ['path',{d:'m21 29 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z',class:'tool-icon__spark-fill'}],
 ]),
 production:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:39,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:63,cy:61,rx:53,ry:43,transform:'rotate(-20 63 61)',class:'tool-icon__orbit'}],
  ['path',{d:'m22 79 41-22 44 22-43 25Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m22 79 42 25v13L22 93Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 104 43-25v14l-43 24Z',class:'tool-icon__platform-front'}],
  ['path',{d:'M31 50h19l11 9 13-13 12 10 15-13v49H31Z',class:'tool-icon__solid'}],
  ['path',{d:'M31 50h19l11 9 13-13 12 10 15-13v13L86 68 74 58 61 71 49 62 31 63Z',class:'tool-icon__highlight'}],
  ['rect',{x:39,y:70,width:10,height:18,rx:2,class:'tool-icon__side'}],
  ['rect',{x:56,y:64,width:10,height:24,rx:2,class:'tool-icon__glass'}],
  ['rect',{x:73,y:72,width:10,height:16,rx:2,class:'tool-icon__side'}],
  ['path',{d:'m35 42 17-12 16 6 24-18m-8 0h8v8',class:'tool-icon__line'}],
  ['path',{d:'M96 32V14h8v25',class:'tool-icon__detail'}],
  ['circle',{cx:24,cy:42,r:3,class:'tool-icon__spark-fill'}],
 ]),
 logbook:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:38,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:64,cy:62,rx:52,ry:43,transform:'rotate(20 64 62)',class:'tool-icon__orbit'}],
  ['path',{d:'m24 80 39-22 42 21-41 24Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m24 80 40 23v14L24 94Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 103 41-24v15l-41 23Z',class:'tool-icon__platform-front'}],
  ['rect',{x:35,y:25,width:57,height:68,rx:10,transform:'rotate(5 64 59)',class:'tool-icon__solid'}],
  ['path',{d:'M48 29 44 88M56 42h25M55 53h22M54 64h18',class:'tool-icon__detail'}],
  ['path',{d:'m57 77 8 8 17-19',class:'tool-icon__line'}],
  ['rect',{x:50,y:19,width:26,height:12,rx:5,class:'tool-icon__soft'}],
  ['circle',{cx:93,cy:87,r:17,class:'tool-icon__glass'}],
  ['path',{d:'M93 78v9l7 4',class:'tool-icon__line'}],
  ['path',{d:'m103 26 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z',class:'tool-icon__spark-fill'}],
 ]),
 lamination:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:39,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:64,cy:61,rx:53,ry:43,transform:'rotate(-23 64 61)',class:'tool-icon__orbit'}],
  ['path',{d:'m22 80 42-22 43 22-43 24Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m22 80 42 24v13L22 94Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 104 43-24v14l-43 23Z',class:'tool-icon__platform-front'}],
  ['path',{d:'M32 42h64v45H32Z',class:'tool-icon__solid'}],
  ['circle',{cx:47,cy:58,r:13,class:'tool-icon__side'}],
  ['circle',{cx:81,cy:58,r:13,class:'tool-icon__side'}],
  ['circle',{cx:47,cy:58,r:6,class:'tool-icon__glass'}],
  ['circle',{cx:81,cy:58,r:6,class:'tool-icon__glass'}],
  ['path',{d:'M47 71h34l11 17H36Z',class:'tool-icon__highlight'}],
  ['path',{d:'M38 81h52M64 42v-9h30',class:'tool-icon__detail'}],
  ['path',{d:'m24 29 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z',class:'tool-icon__spark-fill'}],
  ['circle',{cx:106,cy:31,r:3,class:'tool-icon__spark-fill'}],
 ]),
 looms:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:40,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:64,cy:62,rx:53,ry:43,transform:'rotate(22 64 62)',class:'tool-icon__orbit'}],
  ['path',{d:'m21 81 43-23 44 23-44 25Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m21 81 43 25v12L21 94Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 106 44-25v13l-44 24Z',class:'tool-icon__platform-front'}],
  ['path',{d:'M31 88V30h66v58M25 88h78',class:'tool-icon__line'}],
  ['path',{d:'M38 35v47m10-47v47m10-47v47m10-47v47m10-47v47m10-47v47',class:'tool-icon__threads'}],
  ['path',{d:'M32 46h64M32 70h64',class:'tool-icon__detail'}],
  ['path',{d:'m34 48 12 20 12-20 12 20 12-20 12 20',class:'tool-icon__weave'}],
  ['circle',{cx:65,cy:59,r:13,class:'tool-icon__solid'}],
  ['path',{d:'m57 59 8-8 8 8-8 8Z',class:'tool-icon__highlight'}],
  ['circle',{cx:26,cy:72,r:11,class:'tool-icon__side'}],
  ['circle',{cx:26,cy:72,r:4,class:'tool-icon__glass'}],
  ['path',{d:'M16 32h10M21 27v10',class:'tool-icon__spark'}],
  ['path',{d:'m105 24 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z',class:'tool-icon__spark-fill'}],
 ]),
 checklist:Object.freeze([
  ['ellipse',{cx:64,cy:113,rx:39,ry:6,class:'tool-icon__shadow'}],
  ['ellipse',{cx:64,cy:62,rx:52,ry:43,transform:'rotate(-18 64 62)',class:'tool-icon__orbit'}],
  ['path',{d:'m23 82 41-23 42 23-42 24Z',class:'tool-icon__platform-top'}],
  ['path',{d:'m23 82 41 24v12L23 94Z',class:'tool-icon__platform-side'}],
  ['path',{d:'m64 106 42-24v12l-42 24Z',class:'tool-icon__platform-front'}],
  ['rect',{x:35,y:24,width:58,height:74,rx:9,transform:'rotate(-4 64 61)',class:'tool-icon__solid'}],
  ['path',{d:'M44 38h42M44 48h42M44 58h42M44 68h42M44 78h42',class:'tool-icon__detail'}],
  ['path',{d:'m47 46 5 5 8-10m-13 26 5 5 8-10',class:'tool-icon__line'}],
  ['rect',{x:51,y:17,width:25,height:13,rx:5,class:'tool-icon__soft'}],
  ['circle',{cx:90,cy:85,r:16,class:'tool-icon__glass'}],
  ['path',{d:'m82 85 6 6 11-13',class:'tool-icon__line'}],
  ['path',{d:'m105 27 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z',class:'tool-icon__spark-fill'}],
 ]),
});

function svgElement(doc,name,attributes){const element=doc.createElementNS(SVG_NS,name);for(const [key,value] of Object.entries(attributes))element.setAttribute(key,String(value));return element;}

let iconSequence=0;
function addGradient(doc,defs,id,stops,radial=false){
 const gradient=svgElement(doc,radial?'radialGradient':'linearGradient',radial?{id,cx:'30%',cy:'24%',r:'85%'}:{id,x1:'8%',y1:'0%',x2:'90%',y2:'100%'});
 for(const [offset,className,opacity] of stops)gradient.append(svgElement(doc,'stop',{offset,class:className,'stop-opacity':opacity}));
 defs.append(gradient);
}

export function createToolIcon(toolId,doc=document){
 const id=TOOL_ICON_IDS.includes(toolId)?toolId:'report';
 const wrap=doc.createElement('span');wrap.className=`tool-icon tool-icon--${id}`;wrap.setAttribute('aria-hidden','true');
 const svg=svgElement(doc,'svg',{viewBox:'0 0 128 128',focusable:'false'});
 const prefix=`tool-${++iconSequence}`;
 const defs=svgElement(doc,'defs',{});
 addGradient(doc,defs,`${prefix}-body`,[['0%','tool-icon__gradient-white',.92],['22%','tool-icon__gradient-a',.95],['62%','tool-icon__gradient-c',.88],['100%','tool-icon__gradient-deep',.96]]);
 addGradient(doc,defs,`${prefix}-edge`,[['0%','tool-icon__gradient-white',.86],['34%','tool-icon__gradient-b',.9],['100%','tool-icon__gradient-c',.88]]);
 addGradient(doc,defs,`${prefix}-glass`,[['0%','tool-icon__gradient-white',.98],['28%','tool-icon__gradient-a',.72],['70%','tool-icon__gradient-c',.82],['100%','tool-icon__gradient-deep',.96]],true);
 svg.append(defs);
 const fills={
  'tool-icon__solid':'body','tool-icon__platform-front':'body','tool-icon__platform-side':'body',
  'tool-icon__side':'body','tool-icon__platform-top':'edge','tool-icon__highlight':'edge',
  'tool-icon__soft':'edge','tool-icon__glass':'glass',
 };
 for(const [name,attributes] of TOOL_ICON_PARTS[id]){
  const element=svgElement(doc,name,attributes);
  const gradient=fills[attributes.class];
  if(gradient)element.style.fill=`url(#${prefix}-${gradient})`;
  svg.append(element);
 }
 svg.setAttribute('hidden','');
 if(id==='checklist'){svg.removeAttribute('hidden');wrap.append(svg);return wrap;}
 const image=doc.createElement('img');
 image.src=new URL(`./tool-art/${id}.png`,import.meta.url).href;
 image.alt='';
 image.decoding='async';
 image.onerror=()=>{image.hidden=true;wrap.classList.add('tool-icon--fallback');svg.removeAttribute('hidden');};
 wrap.append(image,svg);
 return wrap;
}

export function installToolIcons(root=document){
 const controls={announcement:'open-announcement',report:'open-report',production:'open-production',logbook:'open-logbook',lamination:'open-lamination',looms:'open-looms'};
 for(const [toolId,controlId] of Object.entries(controls)){
  const control=root.getElementById?.(controlId);if(!control||control.querySelector(':scope > .tool-icon'))continue;
  const fallback=control.querySelector(':scope > svg');const icon=createToolIcon(toolId,root);if(fallback)fallback.replaceWith(icon);else control.prepend(icon);
 }
}
