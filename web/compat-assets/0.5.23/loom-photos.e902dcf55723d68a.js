import {isLoomPhoto,isLoomPhotoKey} from './looms-model.6f1d1ef25725ce86.js';

const SAFE_ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;

function hash(value,seed){
 let result=seed>>>0;
 for(const char of String(value)){result=Math.imul(result^char.codePointAt(0),16777619)>>>0;}
 return result.toString(16).padStart(8,'0');
}

/** Stable cache key: replacing a portrait does not consume another vault key. */
export function loomPhotoLocalKey(personId){
 if(!SAFE_ID.test(String(personId||'')))throw Error('La persona de la foto no es válida.');
 return 'mn1.loom.pic.'+[2166136261,2246822507,3266489917,668265263].map(seed=>hash(personId,seed)).join('');
}

function remoteItems(value,allowed){
 if(!value||!Array.isArray(value.items)||value.items.length>100)return new Map();
 const result=new Map();
 for(const item of value.items){
  if(!item||!allowed.has(item.personId)||!isLoomPhoto(item.photo))continue;
  result.set(item.personId,item.photo);
 }
 return result;
}

/** One read when Telares opens; writes happen only after an explicit photo edit. */
export function createLoomPhotoRepository(local,remote=null){
 let warning='';
 const publish=async(plant,items)=>{
  if(!remote?.publish)return false;
  await remote.publish(plant,items);
  return true;
 };
 return {
  get warning(){return warning;},
  async load(plant,people){
   warning='';const photos=new Map(),localPhotos=new Map(),allowed=new Set(people.map(person=>person.id));
   for(const person of people){
    if(!isLoomPhotoKey(person.photoKey))continue;
    try{const value=await local.getText(person.photoKey);if(isLoomPhoto(value)){photos.set(person.id,value);localPhotos.set(person.id,value);}}catch{/* The shared copy can still be used. */}
   }
   if(!remote?.read)return photos;
   try{
    const state=await remote.read(plant),shared=remoteItems(state,allowed);
    for(const [id,value] of shared)photos.set(id,value);
    const missing=[...localPhotos].filter(([id,value])=>!shared.has(id)||shared.get(id)!==value).map(([personId,value])=>({personId,photo:value}));
    if(state?.canPublish===true&&missing.length)await publish(plant,missing);
   }catch(error){warning='Las fotos compartidas no se pudieron actualizar. '+(error?.message||'Revisa la conexión.');}
   return photos;
  },
  async save(plant,person,photo){
   warning='';if(!SAFE_ID.test(String(person?.id||''))||!isLoomPhoto(photo))throw Error('La foto preparada no es válida.');
   const key=isLoomPhotoKey(person.photoKey)?person.photoKey:loomPhotoLocalKey(person.id);let localError=null;
   try{await local.putText(key,photo);}catch(error){localError=error;}
   try{if(!await publish(plant,[{personId:person.id,photo}])&&localError)throw localError;}
   catch(error){if(localError)throw localError;warning='La foto quedó en este equipo, pero no se pudo compartir. '+(error?.message||'Revisa la conexión.');}
   if(localError&&!warning)warning='La foto se compartió, pero el almacén local está lleno; seguirá disponible mediante la cuenta de supervisor.';
   return key;
  },
  async remove(plant,person){
   warning='';if(!SAFE_ID.test(String(person?.id||'')))throw Error('La persona de la foto no es válida.');
   try{await publish(plant,[{personId:person.id,photo:null}]);}
   catch(error){warning='La foto se quitó de este equipo, pero no de la copia compartida. '+(error?.message||'Revisa la conexión.');}
  }
 };
}
