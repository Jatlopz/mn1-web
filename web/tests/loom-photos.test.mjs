import test from 'node:test';
import assert from 'node:assert/strict';
import {createLoomPhotoRepository, loomPhotoLocalKey} from '../public/loom-photos.js';

const photo = suffix => `data:image/jpeg;base64,/9j/${suffix}`;
const vault = () => {
  const data = new Map();
  return {data,getText:async key=>data.get(key)??null,putText:async(key,value)=>{
    if(!data.has(key)&&data.size>=128)throw Error('El almacén admite un máximo de 128 claves.');
    data.set(key,value);
  }};
};

test('reemplazar una foto reutiliza la misma clave local aun con el almacén lleno',async()=>{
  const local=vault(),person={id:'person-a',name:'Operador ficticio',photoKey:''};
  const key=loomPhotoLocalKey(person.id);
  local.data.set(key,photo('old'));
  for(let index=local.data.size;index<128;index++)local.data.set(`fixture.${index}`,'x');
  const remote={read:async()=>({canPublish:true,items:[]}),publish:async()=>1};
  const repository=createLoomPhotoRepository(local,remote);
  assert.equal(await repository.save('sacos',person,photo('new')),key);
  assert.equal(local.data.size,128);
  assert.equal(local.data.get(key),photo('new'));
});

test('una foto local se publica una vez y otro supervisor la ve sin copiarla a su almacén',async()=>{
  const owner=vault(),viewer=vault(),person={id:'person-a',name:'Operador ficticio',photoKey:loomPhotoLocalKey('person-a')};
  owner.data.set(person.photoKey,photo('shared'));
  let items=[],writes=0;
  const api={
    read:async()=>({canPublish:true,items:structuredClone(items)}),
    publish:async(_plant,next)=>{writes++;items=structuredClone(next);return 1;}
  };
  const ownerPhotos=await createLoomPhotoRepository(owner,api).load('sacos',[person]);
  assert.equal(ownerPhotos.get(person.id),photo('shared'));
  assert.equal(writes,1);
  const viewerPhotos=await createLoomPhotoRepository(viewer,{...api,read:async()=>({canPublish:false,items:structuredClone(items)})}).load('sacos',[{...person,photoKey:''}]);
  assert.equal(viewerPhotos.get(person.id),photo('shared'));
  assert.equal(viewer.data.size,0);
});

test('la lectura remota rechaza imágenes externas y personas ajenas al catálogo',async()=>{
  const local=vault(),api={read:async()=>({canPublish:false,items:[
    {personId:'person-a',photo:'https://example.invalid/photo.jpg'},
    {personId:'person-b',photo:photo('other')}
  ]})};
  const photos=await createLoomPhotoRepository(local,api).load('sacos',[{id:'person-a',name:'Operador ficticio',photoKey:''}]);
  assert.equal(photos.size,0);
});
