import test from 'node:test';
import assert from 'node:assert/strict';
import {createPersistentInsforgeSession,INSFORGE_SESSION_KEY} from '../public/insforge-session.js';

const jwt=expiry=>`header.${btoa(JSON.stringify({exp:expiry}))}.signature`;
const account={id:'fixture-user',email:'supervisor@example.invalid'};
const response=(refreshToken,expiry)=>({data:{user:account,accessToken:jwt(expiry),refreshToken},error:null});
function fixture(initial='',time=1_000_000){
 const values=new Map(initial?[[INSFORGE_SESSION_KEY,initial]]:[]),calls=[];
 const storage={async getText(key){calls.push('read');return values.get(key)??null;},async putText(key,value){calls.push('write');values.set(key,value);},async removeText(key){calls.push('remove');values.delete(key);}};
 const client={auth:{async refreshSession({refreshToken}){calls.push(`refresh:${refreshToken}`);return response('rotated',Math.floor(time/1000)+3600);},async signInWithPassword(){calls.push('password');return response('signed-in',Math.floor(time/1000)+3600);},async verifyOtp(){calls.push('otp');return response('otp-token',Math.floor(time/1000)+3600);},async signOut(){calls.push('logout');return {error:null};}}};
 return {storage,client,values,calls,now:()=>time};
}

test('restaura una sesión al reabrir sin pedir correo ni contraseña y sin refrescar en cada acceso',async()=>{
 const f=fixture('saved');
 const session=createPersistentInsforgeSession(f.client,f.storage,{now:f.now});
 assert.deepEqual(await Promise.all([session.identity(),session.identity()]),[account,account]);
 assert.equal(await session.identity(),account);
 assert.equal(f.values.get(INSFORGE_SESSION_KEY),'rotated');
 assert.equal(f.calls.filter(call=>call.startsWith('refresh:')).length,1);
});

test('el login por contraseña y por código conserva sólo el token renovable',async()=>{
 const f=fixture();const session=createPersistentInsforgeSession(f.client,f.storage,{now:f.now});
 assert.equal(await session.signIn('supervisor@example.invalid','ficticia'),account);
 assert.equal(f.values.get(INSFORGE_SESSION_KEY),'signed-in');
 assert.equal(await session.verifyOtp('supervisor@example.invalid','000000'),account);
 assert.equal(f.values.get(INSFORGE_SESSION_KEY),'otp-token');
 assert.equal(f.values.size,1);
});

test('cerrar sesión borra la credencial y no la restaura después',async()=>{
 const f=fixture('saved');const session=createPersistentInsforgeSession(f.client,f.storage,{now:f.now});
 await session.identity();await session.signOut();
 assert.equal(f.values.has(INSFORGE_SESSION_KEY),false);
 assert.equal(await session.identity(),null);
 assert.equal(f.calls.filter(call=>call.startsWith('refresh:')).length,1);
});

test('una revocación pide login; un fallo de red conserva la sesión para reintentar',async()=>{
 const f=fixture('saved');const session=createPersistentInsforgeSession(f.client,f.storage,{now:f.now});
 f.client.auth.refreshSession=async()=>({data:null,error:{statusCode:401,message:'expired'}});
 assert.equal(await session.identity(),null);assert.equal(f.values.has(INSFORGE_SESSION_KEY),false);
 f.values.set(INSFORGE_SESSION_KEY,'saved');
 f.client.auth.refreshSession=async()=>{throw Error('offline');};
 await assert.rejects(session.identity(),/offline/);
 assert.equal(f.values.get(INSFORGE_SESSION_KEY),'saved');
});

test('usa el token renovado por el widget al vencer el acceso web',async()=>{
 const f=fixture('saved');let clock=1_000_000;
 const session=createPersistentInsforgeSession(f.client,f.storage,{now:()=>clock});
 await session.identity();
 f.values.set(INSFORGE_SESSION_KEY,'widget-token');clock=5_000_000;
 await session.identity();
 assert.ok(f.calls.includes('refresh:widget-token'));
});

test('reintenta una vez si el widget rota el token durante la renovación',async()=>{
 const f=fixture('saved');const session=createPersistentInsforgeSession(f.client,f.storage,{now:f.now});
 f.client.auth.refreshSession=async({refreshToken})=>{
  f.calls.push(`refresh:${refreshToken}`);
  if(refreshToken==='saved'){f.values.set(INSFORGE_SESSION_KEY,'widget-token');return {data:null,error:{statusCode:401,message:'rotated'}};}
  return response('new-token',4600);
 };
 assert.equal(await session.identity(),account);
 assert.deepEqual(f.calls.filter(call=>call.startsWith('refresh:')),['refresh:saved','refresh:widget-token']);
});
