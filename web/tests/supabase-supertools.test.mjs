import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudClient, CLOUD_SESSION_KEY, isSupabaseAuthCallbackHash} from '../public/cloud-client.js';
import {configureInsforgeSessionStorage,emailLinkResult,siteAdmin,assignmentBoard,shiftLogbookApi} from '../public/insforge-admin.js';
import {readFile} from 'node:fs/promises';

const stored = new Map();
const storage = {
  getText: async key => stored.get(key) || null,
  putText: async (key,value) => { stored.set(key,value); },
  removeText: async key => { stored.delete(key); },
};
const response = value => new Response(JSON.stringify(value), {status:200,headers:{'Content-Type':'application/json'}});

test('el arranque conserva el enlace de recuperación antes de leerlo', async () => {
  assert.equal(isSupabaseAuthCallbackHash('#access_token=access&refresh_token=refresh&type=recovery'),true);
  assert.equal(isSupabaseAuthCallbackHash('#type=recovery&refresh_token=refresh&access_token=access'),true);
  assert.equal(isSupabaseAuthCallbackHash('#herramientas/super-guerreros'),false);
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(app,/syncWorkspaceRoute[\s\S]*?!isSupabaseAuthCallbackHash\(window\.location\.hash\)[\s\S]*?replaceState\(null, '', hash\)/);
});

test('el acceso compartido usa Supabase y aplica el token sólo a RPC privadas', async () => {
  const originalFetch = globalThis.fetch;
  const calls=[];
  stored.set(CLOUD_SESSION_KEY,JSON.stringify({access_token:'test-access',refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'test-id',email:'test@example.invalid'}}));
  globalThis.fetch=async (url,options)=>{
    calls.push({url,options});
    if(url.endsWith('/rest/v1/rpc/st_admin_allowed'))return response(true);
    if(url.endsWith('/rest/v1/rpc/st_logbook_feed'))return response({reports:[],more:false});
    if(url.endsWith('/rest/v1/rpc/st_site_notice_read'))return response({message:'',revision:1});
    throw Error('Ruta inesperada: '+url);
  };
  try{
    configureInsforgeSessionStorage(storage);
    assert.deepEqual(await siteAdmin.status(),{authorized:true,email:'test@example.invalid'});
    assert.deepEqual(await shiftLogbookApi.feed(),{reports:[],more:false});
    await siteAdmin.notice({force:true,storage:null});
    assert.equal(calls.length,3);
    assert.equal(calls[0].options.headers.Authorization,'Bearer test-access');
    assert.equal(calls[1].options.headers.Authorization,'Bearer test-access');
    assert.equal(calls[2].options.headers.Authorization,undefined);
    assert(calls.every(call=>call.url.startsWith('https://wnfqqqorktjiruxlzvlr.supabase.co/')));
  }finally{globalThis.fetch=originalFetch;stored.clear();}
});

test('un enlace de correo verifica usuario antes de guardar sesión y elimina tokens de la URL', async () => {
  const originalLocation=globalThis.location,originalHistory=globalThis.history;
  const replaced=[];
  globalThis.location={hash:'#access_token=link-access&refresh_token=link-refresh&expires_in=3600',pathname:'/mn1-web/',search:''};
  globalThis.history={replaceState:(...args)=>replaced.push(args)};
  const client=new CloudClient(storage,{fetcher:async(url,options)=>{
    assert(url.endsWith('/auth/v1/user'));
    assert.equal(options.headers.Authorization,'Bearer link-access');
    return response({id:'verified-id',email:'verified@example.invalid'});
  }});
  try{
    assert.equal(await client.adoptEmailLink(),true);
    assert.equal(client.session.user.id,'verified-id');
    assert.equal(JSON.parse(stored.get(CLOUD_SESSION_KEY)).refresh_token,'link-refresh');
    assert.equal(replaced[0][2],'/mn1-web/');
  }finally{globalThis.location=originalLocation;globalThis.history=originalHistory;stored.clear();}
});

test('la recuperación recuerda el enlace aceptado después de limpiar la URL', async () => {
  const originalLocation=globalThis.location,originalHistory=globalThis.history,originalFetch=globalThis.fetch;
  const replaced=[];
  globalThis.location={hash:'#access_token=recovery-access&refresh_token=recovery-refresh&type=recovery',pathname:'/mn1-web/',search:''};
  globalThis.history={replaceState:(...args)=>{replaced.push(args);globalThis.location.hash='';}};
  globalThis.fetch=async url=>{assert.match(url,/\/auth\/v1\/user$/);return response({id:'recovery-user',email:'supervisor@example.invalid'});};
  try{
    configureInsforgeSessionStorage(storage);
    assert.deepEqual(await emailLinkResult(),{accepted:true,error:null});
    assert.equal(globalThis.location.hash,'');
    assert.equal(replaced[0][2],'/mn1-web/');
    const workspace=await readFile(new URL('../public/cloud-workspace.js',import.meta.url),'utf8');
    assert.match(workspace,/if\(link\.accepted\)\$\('board-connected-password-setup'\)\.open=true/);
    assert.match(workspace,/\|\|link\.accepted\)void corporateBoard\.openAccount\(\)/);
  }finally{globalThis.location=originalLocation;globalThis.history=originalHistory;globalThis.fetch=originalFetch;stored.clear();}
});

test('cambiar de cuenta conserva la sesión compartida del supervisor', async () => {
  const workspace=await readFile(new URL('../public/cloud-workspace.js',import.meta.url),'utf8');
  const callback=workspace.match(/onSessionChange:async user=>\{([\s\S]*?)\}\}\);/);
  assert(callback,'se registra el cambio de sesión del mural');
  assert.match(callback[1],/await client\.restore\(\)/);
  assert.doesNotMatch(callback[1],/client\.logout\(\)/);
  const stale=new CloudClient(storage,{fetcher:async()=>response({})});
  const supervisor=new CloudClient(storage,{fetcher:async()=>response({})});
  await stale.saveSession({access_token:'old',refresh_token:'old-refresh',user:{id:'admin',email:'admin@example.invalid'}});
  await supervisor.saveSession({access_token:'new',refresh_token:'new-refresh',user:{id:'supervisor',email:'supervisor@example.invalid'}});
  await stale.restore();
  assert.equal(stale.session.user.id,'supervisor');
  assert.equal(JSON.parse(stored.get(CLOUD_SESSION_KEY)).user.id,'supervisor');
  stored.clear();
});

test('el login supervisor exige permiso del servidor y el enlace vuelve a Mi cuenta', async () => {
  const originalFetch=globalThis.fetch;
  const calls=[];
  let allowed=false;
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('/auth/v1/token?grant_type=password'))return response({access_token:'access',refresh_token:'refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'supervisor',email:'person@example.invalid'}});
    if(url.endsWith('/rest/v1/rpc/st_board_can_manage'))return response(allowed);
    if(url.includes('/auth/v1/otp?redirect_to='))return response({});
    if(url.includes('/auth/v1/recover?redirect_to='))return response({});
    throw Error('Ruta inesperada: '+url);
  };
  try{
    configureInsforgeSessionStorage(storage);
    await assert.rejects(assignmentBoard.signIn('person@example.invalid','password'),/no tiene acceso de supervisor/);
    allowed=true;
    assert.equal((await assignmentBoard.signIn('person@example.invalid','password')).id,'supervisor');
    await assignmentBoard.requestCode('person@example.invalid');
    assert.equal(new URL(calls.at(-1).url).searchParams.get('redirect_to'),'https://jatlopz.github.io/mn1-web/');
    await assignmentBoard.sendPasswordLink('person@example.invalid');
    assert.equal(new URL(calls.at(-1).url).pathname,'/auth/v1/recover');
    assert.equal(new URL(calls.at(-1).url).searchParams.get('redirect_to'),'https://jatlopz.github.io/mn1-web/');
    assert.deepEqual(JSON.parse(calls.at(-1).options.body),{email:'person@example.invalid'});
  const workspace=await readFile(new URL('../public/cloud-workspace.js',import.meta.url),'utf8');
  assert.match(workspace,/link\.accepted/);
  }finally{globalThis.fetch=originalFetch;stored.clear();}
});

test('el formulario de supervisor reconoce una sesión iniciada en otra pantalla', async () => {
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(url)=>{
    assert(url.endsWith('/rest/v1/rpc/st_board_can_manage'));
    return response(true);
  };
  try{
    stored.clear();
    configureInsforgeSessionStorage(storage);
    const otherScreen=new CloudClient(storage,{fetcher:globalThis.fetch});
    await otherScreen.saveSession({access_token:'screen-access',refresh_token:'screen-refresh',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'same-user',email:'person@example.invalid'}});
    assert.equal((await assignmentBoard.identity()).id,'same-user');
  }finally{globalThis.fetch=originalFetch;stored.clear();}
});
