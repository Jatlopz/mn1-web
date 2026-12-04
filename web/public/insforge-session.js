// Sólo se conserva el token de renovación en el almacén privado del dispositivo.
// El token de acceso y la identidad permanecen en memoria; no hay sondeo periódico.
export const INSFORGE_SESSION_KEY='supertools.insforge.refresh.v1';

const unauthorized=error=>[401,403].includes(Number(error?.statusCode??error?.status));
const unwrap=result=>{if(result?.error)throw result.error;return result?.data;};
function expiresAt(token){
 try{const part=token.split('.')[1];const payload=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));return Number(payload.exp)*1000||0;}
 catch{return 0;}
}

export function createPersistentInsforgeSession(client,storage,{now=()=>Date.now()}={}){
 let user=null,accessToken='',refreshToken='',restoring=null;
 async function clear(){user=null;accessToken='';refreshToken='';await storage.removeText(INSFORGE_SESSION_KEY);}
 async function accept(data){
  if(!data?.user?.id||typeof data.accessToken!=='string'||typeof data.refreshToken!=='string'||!data.refreshToken)throw Error('InsForge no devolvió una sesión renovable.');
  await storage.putText(INSFORGE_SESSION_KEY,data.refreshToken);
  user=data.user;accessToken=data.accessToken;refreshToken=data.refreshToken;
  return user;
 }
 async function renew(token){
  try{return await accept(unwrap(await client.auth.refreshSession({refreshToken:token})));}
  catch(error){
   if(unauthorized(error)){
    const latest=await storage.getText(INSFORGE_SESSION_KEY);
    if(latest&&latest!==token)return accept(unwrap(await client.auth.refreshSession({refreshToken:latest})));
    await clear();return null;
   }
   throw error;
  }
 }
 async function identity(){
  if(user&&accessToken&&expiresAt(accessToken)>now()+60000)return user;
  if(restoring)return restoring;
  restoring=(async()=>{
   const stored=await storage.getText(INSFORGE_SESSION_KEY);
   const token=stored||refreshToken;
   if(!token)return null;
   return renew(token);
  })();
  try{return await restoring;}finally{restoring=null;}
 }
 async function enter(result){
  try{return await accept(unwrap(result));}
  catch(error){await client.auth.signOut();throw error;}
 }
 async function signIn(email,password){return enter(await client.auth.signInWithPassword({email,password}));}
 async function verifyOtp(email,otp){return enter(await client.auth.verifyOtp({email,otp}));}
 async function signOut(){
  try{unwrap(await client.auth.signOut());}
  finally{await clear();}
 }
 return {identity,signIn,verifyOtp,signOut};
}
