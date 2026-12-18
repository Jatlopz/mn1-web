import {CloudClient} from './cloud-client.js';
import {productionReportPayload} from './production-report-history.js';

let client,ready=Promise.resolve();
const shared=()=>{if(!client)throw Error('El acceso compartido no está preparado.');return client;};
const identity=async()=>{
  await ready;
  if(shared().refreshing)await shared().refreshing;
  await shared().restore();
  if(!shared().session?.user?.id)return null;
  await shared().token();
  return shared().session?.user||null;
};
const enter=async(path,body)=>{
  const value=await shared().request(path,{auth:false,body});
  await shared().saveSession(value);
  return value.user;
};
const supervisorRedirect='https://jatlopz.github.io/mn1-web/';
const session={identity,signIn:(email,password)=>enter('/auth/v1/token?grant_type=password',{email,password}),
  verifyOtp:(email,otp)=>enter('/auth/v1/verify',{email,token:otp,type:'email'}),
  signOut:()=>shared().logout()};
const api=()=>({
  database:{rpc:async(name,args={})=>({data:await shared().request('/rest/v1/rpc/'+name,{body:args,auth:name!=='st_site_notice_read'})})},
  auth:{
    signInWithOtp:async({email})=>({data:await shared().request('/auth/v1/otp?redirect_to='+encodeURIComponent(supervisorRedirect),{auth:false,body:{email,create_user:true}})}),
    sendResetPasswordEmail:async({email})=>({data:await shared().request('/auth/v1/recover?redirect_to='+encodeURIComponent(supervisorRedirect),{auth:false,body:{email}})}),
    resetPassword:async({newPassword})=>({data:await shared().request('/auth/v1/user',{method:'PUT',body:{password:newPassword}})}),
  },
});
export function configureInsforgeSessionStorage(storage){client=new CloudClient(storage);ready=client.restore().then(()=>client.adoptEmailLink());}
export async function emailLinkResult(){
  try{return {accepted:await ready,error:null};}
  catch(error){return {accepted:false,error:error?.message||'No se pudo validar el enlace. Solicita uno nuevo.'};}
}
async function authorizedRpc(name,args){if(!await identity())throw Error('Inicia sesión para acceder a SuperTools.');return unwrap(await api().database.rpc(name,args));}
async function authenticatedRpc(name,args){if(!await identity())throw Error('Inicia sesión para acceder a SuperTools.');return api().database.rpc(name,args);}
async function supervisorIdentity(){
  const user=await identity();
  if(!user)return null;
  if(await authorizedRpc('st_board_can_manage')!==true)
    throw Error('Esta cuenta no tiene acceso de supervisor. Pide al administrador que autorice tu correo.');
  return user;
}
const NOTICE_CACHE_KEY = 'supertools.site-notice.v2';
const NOTICE_CACHE_TTL_MS = 60 * 60 * 1000;

export function readSiteNoticeCache(storage, now = Date.now()) {
  if (!storage) return null;
  const cached = JSON.parse(storage.getItem(NOTICE_CACHE_KEY) || 'null');
  if (!cached || typeof cached.message !== 'string' || cached.message.length > 240 ||
      !Number.isInteger(cached.revision) || !Number.isFinite(cached.at) ||
      cached.at > now || now - cached.at >= NOTICE_CACHE_TTL_MS) return null;
  return {message:cached.message, revision:cached.revision};
}

export function writeSiteNoticeCache(storage, notice, now = Date.now()) {
  storage?.setItem(NOTICE_CACHE_KEY, JSON.stringify({message:notice.message, revision:notice.revision, at:now}));
}

function unwrap(result) {
  if (result.error) throw new Error(result.error.message || 'No se pudo conectar con la administración.');
  return result.data;
}

// Esta conexión gestiona el acceso del creador, un aviso de texto y el mural.
// Perfiles, logos, artes y fotos no se envían por esta conexión.
export const siteAdmin = Object.freeze({
  async status() {
    const user=await identity();
    if(!user?.id)return {authorized:false,email:null};
    const authorized=await authorizedRpc('st_admin_allowed');
    return {authorized:authorized===true,email:user.email||null};
  },
  async requestCode(email) {
    unwrap(await api().auth.signInWithOtp({email: String(email).trim()}));
  },
  async verifyCode(email, otp) {
    await session.verifyOtp(String(email).trim(),String(otp).trim());
    return this.status();
  },
  async signIn(email,password) {
    await session.signIn(String(email).trim().toLowerCase(),password);
    return this.status();
  },
  async signOut() { await session.signOut(); },
  async notice({force=false, storage=globalThis.localStorage}={}) {
    if (!force) {
      try { const cached=readSiteNoticeCache(storage); if (cached) return cached; }
      catch { /* La lectura remota sigue disponible si el almacenamiento local falla. */ }
    }
    const data = unwrap(await api().database.rpc('st_site_notice_read'));
    const row = Array.isArray(data) ? data[0] : data;
    const notice={message: typeof row?.message === 'string' ? row.message : '', revision: Number(row?.revision) || 0};
    try { writeSiteNoticeCache(storage, notice); } catch { /* Sin caché local. */ }
    return notice;
  },
  async saveNotice(revision, message) {
    return authorizedRpc('st_site_notice_set', {expected_revision:revision, new_message:message});
  },
});

// El mural usa la sesión de Supabase y sus permisos se comprueban en RPC.
export const assignmentBoard = Object.freeze({
  async identity() {return supervisorIdentity();},
  async requestCode(email){return siteAdmin.requestCode(email);},
  async verifyCode(email,otp){await session.verifyOtp(String(email).trim(),String(otp).trim());return supervisorIdentity();},
  async signIn(email,password){
    await session.signIn(email,password);
    return supervisorIdentity();
  },
  async signOut(){await siteAdmin.signOut();},
  async sendPasswordLink(email){unwrap(await api().auth.sendResetPasswordEmail({email}));},
  async changePassword(password){if(!await identity())throw Error('Inicia sesión primero.');unwrap(await api().auth.resetPassword({newPassword:password}));},
  async feed(archived=false,offset=0){return unwrap(await authenticatedRpc('st_board_feed',{p_archived:archived,p_offset:offset}));},
  async save(id,revision,draft){return unwrap(await authenticatedRpc('st_board_save',{p_id:id,p_expected:revision,p_draft:draft}));},
  async publishers(){return unwrap(await authenticatedRpc('st_board_publishers'));},
  async grant(email,allowed){return unwrap(await authenticatedRpc('st_board_grant',{p_email:email,p_allowed:allowed}));},
});

// La bitácora reutiliza la sesión y autorización del mural, pero guarda publicaciones inmutables.
export const shiftLogbookApi=Object.freeze({
 async identity(){return assignmentBoard.identity();},
 async feed(offset=0){return unwrap(await authenticatedRpc('st_logbook_feed',{p_offset:offset}));},
 async publish(id,draft){return unwrap(await authenticatedRpc('st_logbook_publish',{
  p_id:id,p_date:draft.date,p_shift:draft.shift,p_entries:draft.entries,
 }));},
 async correct(id,previous,draft){return unwrap(await authenticatedRpc('st_logbook_correct',{
  p_id:id,p_previous:previous,p_date:draft.date,p_shift:draft.shift,p_entries:draft.entries,
 }));},
});

export const documentChecklistApi=Object.freeze({
 async identity(){return assignmentBoard.identity();},
 async authorized(){return (await siteAdmin.status()).authorized;},
 async read(monday){return unwrap(await authenticatedRpc('st_document_checklist_read',{p_monday:monday}));},
 async save(monday,templateRevision,weekRevision,items,checks){return unwrap(await authenticatedRpc('st_document_checklist_save',{p_monday:monday,p_template_revision:templateRevision,p_week_revision:weekRevision,p_items:items,p_checks:checks}));},
});

export const personnelCatalog = Object.freeze({
  async read(plantId) { return unwrap(await authenticatedRpc('st_staff_read', {p_plant:plantId})); },
  async save(draft) { return unwrap(await authenticatedRpc('st_staff_save', {p_id:draft.id,p_expected:draft.revision,p_plant:draft.plantId,p_name:draft.name,p_code:draft.code,p_active:draft.active,p_process_codes:draft.processes})); },
});

export const loomSharing = Object.freeze({
 async read(plant,monday){
  return unwrap(await authenticatedRpc('st_loom_read',{p_plant:plant,p_monday:monday}));
 },
 async publish(team,monday,revision,payload){
  return unwrap(await authenticatedRpc('st_loom_publish',{
   p_plant:team.plantId,p_monday:monday,p_team:team.id,p_name:team.name,p_expected:revision,p_payload:payload
  }));
 }
});

export const loomPhotos = Object.freeze({
 async read(plant){return unwrap(await authenticatedRpc('st_loom_photos_read',{p_plant:plant}));},
 async publish(plant,items){return unwrap(await authenticatedRpc('st_loom_photos_publish',{p_plant:plant,p_items:items}));}
});

export const productionSettingsApi=Object.freeze({
  async read(plant){return unwrap(await authenticatedRpc('st_production_settings_read',{p_plant:plant}));},
  async publish(plant,team,revision,settings){return unwrap(await authenticatedRpc('st_production_settings_publish',{
    p_plant:plant,p_team:team,p_expected:revision,p_settings:settings
  }));}
});

export const productionReportHistoryApi=Object.freeze({
 async feed(team,offset=0){return unwrap(await authenticatedRpc('st_production_report_feed',{p_team:team,p_offset:offset}));},
 async publish(report){return unwrap(await authenticatedRpc('st_production_report_publish',{
  p_id:crypto.randomUUID(),p_team:report.teamId,p_plant:report.plantId,p_report:productionReportPayload(report)
 }));}
});
