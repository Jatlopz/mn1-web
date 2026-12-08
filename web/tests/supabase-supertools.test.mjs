import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudClient, CLOUD_SESSION_KEY} from '../public/cloud-client.js';
import {configureInsforgeSessionStorage,siteAdmin,shiftLogbookApi} from '../public/insforge-admin.js';

const stored = new Map();
const storage = {
  getText: async key => stored.get(key) || null,
  putText: async (key,value) => { stored.set(key,value); },
  removeText: async key => { stored.delete(key); },
};
const response = value => new Response(JSON.stringify(value), {status:200,headers:{'Content-Type':'application/json'}});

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
