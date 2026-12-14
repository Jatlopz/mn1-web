const logoUrl=new URL('./plasti-nova-logo.png',import.meta.url).href;
let logoPromise;

export function loadReportBrand(){
 if(!logoPromise)logoPromise=new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(Error('No se pudo cargar el logo de Plasti Nova.'));
  image.src=logoUrl;
 }).catch(error=>{logoPromise=null;throw error;});
 return logoPromise;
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
