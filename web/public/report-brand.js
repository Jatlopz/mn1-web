const logoUrl=new URL('./plasti-nova-logo.png',import.meta.url).href;
const superToolsUrl=new URL('./brand/supertools-symbol.dde519ee1d6b5bbf.png',import.meta.url).href;
let logoPromise;
let superToolsPromise;

export function loadReportBrand(){
 if(!logoPromise)logoPromise=new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(Error('No se pudo cargar el logo de Plasti Nova.'));
  image.src=logoUrl;
 }).catch(error=>{logoPromise=null;throw error;});
 return logoPromise;
}

export function loadSuperToolsBrand(){
 if(!superToolsPromise)superToolsPromise=new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(Error('No se pudo cargar el logo de SuperTools.'));
  image.src=superToolsUrl;
 }).catch(error=>{superToolsPromise=null;throw error;});
 return superToolsPromise;
}

export function drawSuperToolsBrand(ctx,image,x,y,iconSize,{background=false}={}){
 if(!image)throw Error('El logo de SuperTools no está disponible.');
 const sourceWidth=image.naturalWidth||image.width,sourceHeight=image.naturalHeight||image.height;
 if(!sourceWidth||!sourceHeight)throw Error('El logo de SuperTools no es válido.');
 const fontSize=iconSize*.34,wordWidth=iconSize*2.35,pad=iconSize*.14;
 if(background){ctx.fillStyle='#ffffff';ctx.fillRect(x-pad,y-pad,iconSize+wordWidth+pad*2,iconSize+pad*2);}
 ctx.drawImage(image,x,y,iconSize,iconSize);
 ctx.save();ctx.fillStyle='#173545';ctx.font=`800 ${fontSize}px Arial, sans-serif`;ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillText('SUPERTOOLS',x+iconSize+iconSize*.1,y+iconSize*.51);ctx.restore();
 return iconSize;
}

export function drawReportBrand(ctx,image,x,y,width,{background=false}={}){
 if(!image)throw Error('El logo de Plasti Nova no está disponible.');
 const sourceWidth=image.naturalWidth||image.width,sourceHeight=image.naturalHeight||image.height;
 if(!sourceWidth||!sourceHeight)throw Error('El logo de Plasti Nova no es válido.');
 const height=width*sourceHeight/sourceWidth;
 if(background){const pad=width*.065;ctx.fillStyle='#ffffff';ctx.fillRect(x-pad,y-pad,width+pad*2,height+pad*2);}
 ctx.drawImage(image,x,y,width,height);
 return height;
}
