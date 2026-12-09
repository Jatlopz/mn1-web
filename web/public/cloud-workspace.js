import {installCorporateBoard} from './corporate-board.js';
import {publishProductionSettings,collectProductionSettings} from './production-settings.js';
import {plantForTeam} from './profiles.js';
import {installCreatorInfo} from './creator-info.js';
import {isIdeaImage,prepareIdeaImage,prepareNativeIdeaImage,appendIdeaAttachment} from './idea-attachment.js';
import {createRegistryAdmin} from './registry-admin.js';
import {createStaffAdmin} from './staff-admin.js';
import {loadImageElement,prepareImageFile} from './renderer.js';
import { TEAM_TOOLS,toolsForTeam,toolRequestNote,mergeToolRequestDraft,isToolEnabledForTeam } from './profiles.js';
import { CloudClient } from "./cloud-client.js";
import { siteAdmin, assignmentBoard, personnelCatalog, loomSharing, productionSettingsApi, emailLinkResult } from './insforge-admin.js';
import {
  CLOUD_META_KEY,
  localTeamPacket,
  canPublish,
  publishPacket,
  receivePacket,
  preserveOriginal,
  restoreOriginal,
  originalBackupKey,
} from "./cloud-model.js";
import { WORKSPACE_KEYS } from "./storage.js";
import { REPORT_PREFS_KEY, REPORT_STYLES_KEY } from "./meeting-report.js";
export function isCreatorPhoto(value){return typeof value==='string'&&value.length<=350000&&new RegExp('^data:image/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$').test(value);}
export function isCompanyLogo(value){return typeof value==='string'&&value.length<=350000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);}
export async function prepareCompanyLogo(dataUrl){
 const image=await loadImageElement(dataUrl);
 for(const maxSide of [512,384,256,192,128]){
  const scale=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar el logo.');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);const logo=canvas.toDataURL('image/png');if(isCompanyLogo(logo))return logo;
 }
 throw Error('El logo es demasiado grande. Elige una imagen más pequeña.');
}
export function installCompanyLogo({getServices,client,root=document}){
 const image=root.getElementById('company-logo'),change=root.getElementById('company-logo-change'),input=root.getElementById('company-logo-input'),status=root.getElementById('company-logo-status'),about=root.getElementById('about-dialog');
 if(!image||!change||!input||!status)return {ready:Promise.resolve(),refresh:async()=>{}};
 const storage=getServices().storage,cacheKey='mn1.company.logo';let revision=0,busy=false;
 const valid=row=>row&&Number.isSafeInteger(row.revision)&&row.revision>=0&&(row.logo===null||isCompanyLogo(row.logo));
 const show=logo=>{image.hidden=!logo;if(logo)image.src=logo;else image.removeAttribute('src');};
 image.addEventListener('error',()=>{image.hidden=true;image.removeAttribute('src');});
 async function refresh(){if(busy)return;try{const rows=await client.companyLogo(),value=rows?.[0],row=value&&{revision:value.logo_revision,logo:value.logo};if(busy||!valid(row)||row.revision<revision)return;revision=row.revision;show(row.logo);try{await storage.putText(cacheKey,JSON.stringify(row));}catch{/* La imagen recibida sigue disponible. */}}catch{/* Conserva la marca anterior sin conexión. */}}
 async function save(dataUrl){const logo=await prepareCompanyLogo(dataUrl);const next=await client.setCompanyLogo(revision,logo);if(!Number.isSafeInteger(next)||next<=revision)throw Error('No se pudo confirmar el cambio de logo.');revision=next;show(logo);try{await storage.putText(cacheKey,JSON.stringify({revision,logo}));}catch{/* El servidor ya confirmó la publicación. */}status.textContent='Logo actualizado para todos los teléfonos.';}
 async function run(task){if(busy)return;busy=true;change.disabled=true;status.textContent='Preparando el logo…';try{if(!(await client.access()).admin)throw Error('Sólo el administrador general puede cambiar el logo.');await task();}catch(error){status.textContent=error.code==='conflict'?'El logo cambió en otro teléfono. Cierra y abre Acerca de antes de reintentar.':(error.message||'No se pudo guardar el logo. El anterior se conserva.');}finally{busy=false;change.disabled=false;}}
 change.addEventListener('click',()=>{const service=getServices();if(service.mode!=='native'){input.value='';input.click();return;}void run(async()=>{const result=await service.bridge.request('IMPORT_IMAGE',{}, {timeoutMs:300000});if(!result.ok||!result.data?.imageDataUrl)throw Error(result.message||'Selección cancelada.');await save(result.data.imageDataUrl);});});
 input.addEventListener('change',()=>{const file=input.files?.[0];if(file)void run(async()=>{const prepared=await prepareImageFile(file,{maxSide:512,minDimension:1,maxDataUrlLength:350000});await save(prepared.dataUrl);});});
 if(about&&typeof MutationObserver!=='undefined')new MutationObserver(()=>{if(about.open)void refresh();}).observe(about,{attributes:true,attributeFilter:['open']});
 const ready=(async()=>{try{const row=JSON.parse(await storage.getText(cacheKey)||'null');if(valid(row)&&row.revision>=revision){revision=row.revision;show(row.logo);}}catch{/* Datos anteriores no válidos: se conserva la vista actual. */}await refresh();})();
 return {ready,refresh};
}
export function applyAccountVisibility(access,root=document,siteAuthorized=false){
 const admin=access?.admin===true&&siteAuthorized===true;
 for(const id of ['settings-admin','cloud-dashboard-access','cloud-refresh','cloud-teams','cloud-sync-details','creator-photo-change','company-logo-change']){const node=root.getElementById(id);if(node)node.hidden=!admin;}
}
export function setAdminScreenVisible(screen,visible,root=document) {
 screen.hidden=!visible;
 const app=root.getElementById('app');if(app)app.hidden=visible;
 if(visible)screen.focus();
}
export function showAdminLogin({login,account,settings,syncViewport,focus,status}) {
 syncViewport?.();
 if(account?.open)account.close();
 if(settings?.open)settings.close();
 if(!login.open)login.showModal();
 status.textContent='Verificando acceso…';
 focus?.focus();
}
export function applyAdminDashboardView(dashboard, view) {
  if (!['overview', 'tools', 'inbox', 'catalog', 'staff'].includes(view)) return false;
  dashboard.dataset.view = view;
  for (const panel of dashboard.querySelectorAll('[data-admin-panel]')) panel.hidden = panel.dataset.adminPanel !== view;
  for (const button of dashboard.querySelectorAll('[data-admin-view]')) button.setAttribute('aria-pressed', String(button.dataset.adminView === view));
  dashboard.scrollTop = 0;
  return true;
}
export async function leaveAdminDashboard(dashboard,openSpace) {
 const restored=await openSpace();
 if(restored===false)return false;
 dashboard.close();return true;
}
export const IDEA_STATES = Object.freeze({pending:'Pendiente',reviewing:'En análisis',in_progress:'En proceso',integrated:'Ejecutada'});
const IDEAS_ENABLED = true; // Migración autorizada y verificada con RLS e idempotencia.
export async function performCloudSync(operation,{background=false,setSyncing=()=>{},setLocked=()=>{}}={}) {
 setSyncing(true);
 if(!background)setLocked(true);
 try{return await operation();}finally{if(!background)setLocked(false);setSyncing(false);}
}
export function createCloudWorkspace(getServices,{client:providedClient=null}={}) {
  let creatorInfo=null,corporateBoard=null;
  const $ = (id) => document.getElementById(id),
    dialog = $("cloud-dialog"),
    client = providedClient || new CloudClient(getServices().storage);
  let registry = null;
  let siteAdminAccess=false, siteAdminEmail=null, noticeRevision=0;
  let meta = {},
    access = null,
    rows = [],
    busy = false,
    applying = false,
    timer = null;
  const status = (text, error = false) => {
    $("cloud-status").textContent = text;
    $("cloud-status").dataset.tone = error ? "error" : "info";
  };
  const saveMeta = () =>
    getServices().storage.putText(CLOUD_META_KEY, JSON.stringify(meta));
  const lock = (value) => {
    busy = value;
    for (const e of dialog.querySelectorAll("button,input,select"))
      e.disabled = value;

  };
  const definitions = () => getServices().catalog;
  function render() {
    const logged = Boolean(client.session);
    applyAccountVisibility(access,document,siteAdminAccess);creatorInfo?.setAdmin(access?.admin===true&&siteAdminAccess);
    $("cloud-login").hidden = true;
    $("cloud-connected").hidden = false;
    $("cloud-logout").hidden = true;
    $("cloud-password-settings").hidden = true;
    $('cloud-admin-tools').hidden=!(access?.admin&&siteAdminAccess);
    $('site-admin-entry').hidden=!siteAdminAccess;
    $('board-account-role').textContent=siteAdminAccess?'Administrador':'Supervisor';
    $('open-admin-dashboard').hidden=!siteAdminAccess;
    $('settings-admin').hidden=!siteAdminAccess;
    if(!access?.admin){registry?.clear();$('admin-incoming').hidden=true;$('admin-unread').hidden=true;$('admin-ideas-list').replaceChildren();if(adminIsOpen()&&!siteAdminAccess)hideAdmin();}
    $("cloud-admin").hidden = !(access?.admin&&siteAdminAccess);
    $("cloud-ideas-admin").hidden = !(access?.admin&&siteAdminAccess) || !IDEAS_ENABLED;
    $('cloud-dashboard-access').hidden=!(access?.admin&&siteAdminAccess);
    $('cloud-site-admin-access').textContent='Abrir Administración';
    if(!siteAdminAccess&&adminIsOpen())hideAdmin();
    $("cloud-account").textContent = logged
      ? (client.session.user?.email || "Cuenta conectada") +
        (access?.admin ? " · Administrador general" : "")
      : "Cuenta de equipos: no conectada.";
    const list = $("cloud-teams");
    list.replaceChildren();
    const ids = new Set([
      ...definitions().map((t) => t.id),
      ...rows.map((r) => r.id),
    ]);
    for (const id of ids) {
      const definition =
        definitions().find((t) => t.id === id) ||
        rows.find((r) => r.id === id)?.data?.definition;
      if (!definition) continue;
      const remote = rows.find((r) => r.id === id),
        item = document.createElement("div");
      item.className = "cloud-team";
      const label = document.createElement("strong");
      label.textContent = definition.name;
      item.append(label);
      const detail = document.createElement("p");
      detail.className = "hint";
      detail.textContent = remote?.revision
        ? "Versión compartida " +
          remote.revision +
          (meta[id]?.paused ? " · Recepción pausada; pulsa Recibir para volver a vincular" : meta[id]?.conflict ? " · Requiere revisión" : "")
        : "Sólo en este teléfono; aún sin publicar";
      item.append(detail);
      if (access?.member && remote?.revision) {
        const receive = document.createElement("button");
        receive.className = "button button-secondary";
        receive.textContent = "Recibir";
        receive.disabled = busy;
        receive.addEventListener(
          "click",
          () =>
            void action(async () => {
              if (
                !confirm(
                  "Recibir «" +
                    definition.name +
                    "» reemplazará su plantilla y logo locales. Se guardará una copia de respaldo. ¿Continuar?",
                )
              )
                return;
              await receiveRow(remote);
              status(
                "Equipo recibido. Las siguientes versiones se recibirán cuando tu copia no tenga cambios pendientes.",
              );
            }),
        );
        item.append(receive);
      }
      if (canPublish(access, id) && definitions().some((t) => t.id === id)) {
        const publish = document.createElement("button");
        publish.className = "button button-primary";
        publish.textContent = remote?.revision
          ? "Publicar mi copia"
          : "Publicar equipo";
        publish.disabled = busy;
        publish.addEventListener(
          "click",
          () =>
            void action(async () => {
              const latest = (await client.list()).find((r) => r.id === id);
              if (
                !confirm(
                  "Publicar «" +
                    definition.name +
                    "» compartirá su arte, logo, marco y horarios con los teléfonos autorizados" +
                    (latest?.revision
                      ? " y creará una nueva versión sobre la " +
                        latest.revision
                      : "") +
                    ". ¿Continuar?",
                )
              )
                return;
              await publishTeam(id, latest?.revision || 0);
              status(
                "Equipo publicado. Los cambios guardados después se sincronizarán automáticamente.",
              );
            }),
        );
        item.append(publish);
      }
      if (meta[id]?.original) {
        const restore = document.createElement("button");
        restore.className = "button button-secondary";
        restore.textContent = "Restaurar mi copia original";
        restore.disabled = busy;
        restore.addEventListener(
          "click",
          () =>
            void action(async () => {
              if (
                !confirm(
                  "Restaurarás la copia de este equipo guardada antes de vincularlo a la nube. No se publicará automáticamente. ¿Continuar?",
                )
              )
                return;
              applying = true;
              try {
                meta[id] = {original:true, paused:true};
                await saveMeta();
                const state = await restoreOriginal(getServices().storage, id);
                await getServices().applyState(state);
                status("Copia original restaurada sólo en este teléfono.");
              } finally {
                applying = false;
              }
            }),
        );
        item.append(restore);
      }
      list.append(item);
    }
    const selected = $("cloud-editor-team").value;
    $("cloud-editor-team").replaceChildren();
    for (const d of definitions()) {
      const option = document.createElement("option");
      option.value = d.id;
      option.textContent = d.name;
      $("cloud-editor-team").append(option);
    }
    if ([...$("cloud-editor-team").options].some((o) => o.value === selected))
      $("cloud-editor-team").value = selected;
  }
  async function refresh() {
    access = client.session ? await client.access() : {member:true,admin:false,teams:[]};
    render(); // El acceso no depende de que el catálogo termine de cargar.
    if (!access.member) {
      rows = [];
      status(
        "Cuenta sin equipo asignado. Pide al administrador general que autorice tu correo.",
        true,
      );
    } else rows = client.session ? await client.list() : await client.publicList();
    render();
  }
  async function action(fn,{background=false}={}) {
    if (busy) return;
    lock(true);
    try {
      await performCloudSync(async()=>{
      if (!background && !(await getServices().flush()))
        throw Error("Corrige y guarda el borrador antes de sincronizar.");
      await fn();
      if (client.session && !background) await refresh();
      },{background,setSyncing:getServices().setSyncing,setLocked:getServices().setLocked});
    } catch (e) {
      if(e.code==='deferred')return;
      status(e.message || "No se completó la sincronización.", true);
    } finally {
      lock(false);
      render();
    }
  }
  async function publishTeam(id, expected) {
    if (!canPublish(access, id))
      throw Error("Tu cuenta no puede publicar este equipo.");
    await preserveOriginal(getServices().storage, id);
    const packet = await localTeamPacket(getServices().storage, id);
    const published = await publishPacket(
      client,
      getServices().storage,
      packet,
      expected,
      meta[id] || {},
    );
    meta[id] = {
      ...published,
      fingerprint: packet.fingerprint,
      original: Boolean(
        await getServices().storage.getText(originalBackupKey(id)),
      ),
      conflict: false,
    };
    await saveMeta();
  }
  async function receiveRow(row) {
    applying = true;
    try {
      const state = await receivePacket(getServices().storage, client, row, {commit: getServices().commitReceive});
      await getServices().applyState(state);
      const packet = await localTeamPacket(getServices().storage, row.id);
      meta[row.id] = {
        revision: row.revision,
        fingerprint: packet.fingerprint,
        original: Boolean(
          await getServices().storage.getText(originalBackupKey(row.id)),
        ),
        conflict: false,
      };
      await saveMeta();
    } finally {
      applying = false;
    }
  }
  async function tick() {
    if (busy || getServices().blocked()) return;
    await action(async () => {
      await refresh();
      if (!access.member) return;
      const localState = JSON.parse(await getServices().storage.getText(WORKSPACE_KEYS.state) || "{}");
      for (const row of rows) {
        if(getServices().blocked())return;
        if (localState.archivedProfileIds?.includes(row.id)) continue;
        const bound = meta[row.id];
        if (!bound) {
          if (row.data)
            await receiveRow(row);
          continue;
        }
        if (bound.paused || bound.conflict) continue;
        const local = await localTeamPacket(getServices().storage, row.id);
        const changed = local.fingerprint !== bound.fingerprint;
        if (row.revision > bound.revision) {
          if (changed) {
            bound.conflict = true;
            await saveMeta();
            status(
              "Hay cambios locales y remotos en " +
                (row.data?.definition?.name || row.id) +
                ". Abre Cuenta y equipos para elegir cuál conservar.",
              true,
            );
            continue;
          }
          if (row.data) await receiveRow(row);
        } else if (changed && canPublish(access, row.id)) {
          try {
            await publishTeam(row.id, bound.revision);
          } catch (e) {
            if (e.code === "conflict") {
              bound.conflict = true;
              await saveMeta();
            }
            throw e;
          }
        }
      }
    },{background:true});
  }
  const schedule = () => {
    if (applying) return;
    clearTimeout(timer);
    timer = setTimeout(() => void tick(), 2500);
  };
  const storage = getServices().storage,
    originalPut = storage.putText.bind(storage);
  storage.putText = async (key, value) => {
    const result = await originalPut(key, value);
    if (
      [WORKSPACE_KEYS.state, REPORT_PREFS_KEY, REPORT_STYLES_KEY].includes(key)
    )
      schedule();
    return result;
  };
  const openCloud = () => {
    getServices().syncViewport?.();
    $("web-settings-dialog")?.close();
    if(!dialog.open)dialog.showModal();
    render();
    void corporateBoard?.openAccount();
    void updateAccountRole();
    void tick();
  };
  $("open-cloud").addEventListener("click", openCloud);
  window.addEventListener("mn1:open-cloud", openCloud);
  $("close-cloud").addEventListener("click", () => dialog.close());
  $("cloud-login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("cloud-email").value,
      password = $("cloud-password").value;
    $("cloud-password").value = "";
    void action(async () => {
      access = await client.login(email, password);
      await refresh();
      status(
        access.member
          ? (access.admin?"Cuenta conectada. Administración disponible.":"Cuenta conectada.")
          : "Cuenta sin permisos. Solicita asignación de equipo.",
        !access.member,
      );
    });
  });
  $("cloud-logout").addEventListener(
    "click",
    () =>
      void action(async () => {
        await client.logout();
        access = null;adminOffered=false;
        rows = [];
        await refresh();
        status("Sesión cerrada.");
      }),
  );
  $("cloud-refresh").addEventListener(
    "click",
    () =>
      void action(async () => {
        await refresh();
        status("Lista de versiones actualizada.");
      }),
  );
  $("cloud-grant").addEventListener("submit", (e) => {
    e.preventDefault();
    void action(async () => {
      await client.grant(
        $("cloud-editor-team").value,
        $("cloud-editor-email").value,
        $("cloud-editor-enabled").checked,
      );
      status("Permisos de equipo actualizados.");
    });
  });
  $("cloud-create-account").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("cloud-new-email").value,
      password = $("cloud-new-password").value;
    $("cloud-new-password").value = "";
    void action(async () => {
      const result = await client.createAccount(email, password);
      status(result.message);
    });
  });
  $("cloud-change-password").addEventListener("submit", (e) => {
    e.preventDefault();
    const password = $("cloud-own-password").value;
    $("cloud-own-password").value = "";
    void action(async () => {
      await client.changePassword(password);
      status("Contraseña actualizada.");
    });
  });
  installCompanyLogo({getServices,client});
  creatorInfo=installCreatorInfo({getServices,client});
  let creatorRevision=0,creatorBusy=false;const creatorCacheKey='mn1.creator.photo';
  const defaultCreatorSrc=$('creator-photo').getAttribute('src');
  function showCreatorPhoto(photo){$('creator-photo').src=photo||defaultCreatorSrc;$('creator-photo').classList.toggle('is-custom',Boolean(photo));}
  async function loadCreatorPhoto(){
    if(creatorBusy)return;
    try{const rows=await client.creatorProfile();const row=rows?.[0];if(creatorBusy||!row||!Number.isSafeInteger(row.revision)||row.revision<creatorRevision||(row.photo!==null&&!isCreatorPhoto(row.photo)))return;creatorRevision=row.revision;showCreatorPhoto(row.photo);await storage.putText(creatorCacheKey,JSON.stringify(row));}catch{/* Conserva la foto anterior cuando no hay conexión. */}
  }
  async function saveCreatorPhoto(dataUrl){
    if(!(await client.access()).admin)throw Error('Sólo el administrador puede cambiar esta foto.');
    const image=await loadImageElement(dataUrl),canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la foto.');const side=Math.min(image.naturalWidth,image.naturalHeight);
    ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,256,256);
    const photo=canvas.toDataURL('image/jpeg',.85);if(!isCreatorPhoto(photo))throw Error('La foto es demasiado grande.');
    creatorRevision=await client.setCreatorPhoto(creatorRevision,photo);showCreatorPhoto(photo);
    try{await storage.putText(creatorCacheKey,JSON.stringify({revision:creatorRevision,photo}));}catch{/* La publicación ya se confirmó en el servidor. */}
    $('creator-photo-status').textContent='Foto actualizada para todos los teléfonos.';
  }
  async function runCreatorChange(task){if(creatorBusy)return;creatorBusy=true;$('creator-photo-change').disabled=true;$('creator-photo-status').textContent='Preparando tu foto…';try{await task();}catch(e){$('creator-photo-status').textContent=e.code==='conflict'?'La foto cambió en otro teléfono. Cierra y abre Acerca de antes de reintentar.':(e.message||'No se pudo confirmar el cambio; la foto anterior se conserva.');}finally{creatorBusy=false;$('creator-photo-change').disabled=false;}}
  $('creator-photo-change').addEventListener('click',()=>{
    const service=getServices();if(service.mode!=='native'){$('creator-photo-input').value='';$('creator-photo-input').click();return;}
    void runCreatorChange(async()=>{const result=await service.bridge.request('IMPORT_IMAGE',{}, {timeoutMs:300000});if(!result.ok||!result.data?.imageDataUrl)throw Error(result.message||'Selección cancelada.');await saveCreatorPhoto(result.data.imageDataUrl);});
  });
  $('creator-photo-input').addEventListener('change',()=>{const file=$('creator-photo-input').files?.[0];if(file)void runCreatorChange(async()=>{const result=await prepareImageFile(file);await saveCreatorPhoto(result.dataUrl);});});
  if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{if($('about-dialog').open)void loadCreatorPhoto();}).observe($('about-dialog'),{attributes:true,attributeFilter:['open']});
  async function restoreCreatorPhoto(){try{const row=JSON.parse(await storage.getText(creatorCacheKey)||'null');if(row&&Number.isSafeInteger(row.revision)&&(row.photo===null||isCreatorPhoto(row.photo))){creatorRevision=row.revision;showCreatorPhoto(row.photo);}}catch{}void loadCreatorPhoto();}
  void restoreCreatorPhoto();
  const ideasDialog=$('ideas-dialog'),ideaStatus=$('ideas-status');
  let ideaImage=null;
  let ideaBusy=false,ideaRequest=null,ideaOffset=0,ideaDraftLoaded=false,ideaTeamId=null;
  const ideaDraftKey=id=>'mn1.idea.draft.'+id;
  const ideaImageKey=id=>'mn1.idea.pic.'+id;
  const renderIdeaImage=()=>{const preview=$('idea-image-preview');preview.hidden=!ideaImage;$('idea-image-remove').hidden=!ideaImage;if(ideaImage)preview.src=ideaImage;else preview.removeAttribute('src');};
  const ideaRequestKey=id=>'mn1.idea.req.'+id;
  const ideasLock=value=>{ideaBusy=value;for(const control of ideasDialog.querySelectorAll('button,input,select,textarea'))control.disabled=value;$('idea-send').disabled=value||!IDEAS_ENABLED||!ideaDraftLoaded;};
  $('ideas-close').addEventListener('click',()=>{if(!ideaBusy)ideasDialog.close();});
  ideasDialog.addEventListener('cancel',event=>{if(ideaBusy)event.preventDefault();});
  async function openIdeas({toolId=null,teamId=null}={}) {
    if(ideaBusy||ideasDialog.open)return false;
    const services=getServices(),team=services.catalog.find(t=>t.id===services.activeProfileId);
    if(!team||(teamId&&teamId!==team.id))return false;
    const requestNote=toolId?toolRequestNote(toolId,team):null;
    ideaStatus.textContent=IDEAS_ENABLED?'':'Buzón preparado. El envío estará disponible cuando se active la nube de ideas.';ideaRequest=null;ideaDraftLoaded=false;ideaTeamId=team.id;
    $('my-ideas-panel').hidden=true;$('ideas-form').hidden=false;$('ideas-inbox').hidden=true;$('ideas-team').textContent='Equipo: '+team.name;
    $('idea-note').value='';ideaImage=null;renderIdeaImage();$('idea-image-input').value='';ideasDialog.showModal();ideasLock(true);
    try{
      const existing=await services.storage.getText(ideaDraftKey(team.id))||'';
      const merged=requestNote?mergeToolRequestDraft(existing,requestNote):existing;
      const image=await services.storage.getText(ideaImageKey(team.id));if(image&&!isIdeaImage(image))throw Error('Adjunto anterior no válido');
      $('idea-note').value=merged??existing;ideaImage=image||null;renderIdeaImage();ideaDraftLoaded=true;
      if(merged===null)ideaStatus.textContent='Tu borrador anterior se conserva. Hay que acortarlo para añadir la solicitud de adaptación.';
    }catch{ideaStatus.textContent='No se pudo leer tu borrador anterior. No se reemplazará al cerrar.';}finally{ideasLock(false);}
    return true;
  }
  $('open-ideas').addEventListener('click',()=>void openIdeas());
  $('idea-note').addEventListener('input',()=>{ideaRequest=null;});
  $('idea-image-add').addEventListener('click',async()=>{
    if(ideaBusy||!ideaDraftLoaded)return;const services=getServices();
    if(services.mode!=='native'){$('idea-image-input').click();return;}
    ideasLock(true);ideaStatus.textContent='Elige la imagen que quieres adjuntar…';
    try{const result=await services.bridge.request('IMPORT_IMAGE',{}, {timeoutMs:300000});if(!result?.ok)throw Error(result?.message||'No se eligió una imagen.');const image=await prepareNativeIdeaImage(result.data?.imageDataUrl);await services.storage.putText(ideaImageKey(ideaTeamId),image);ideaImage=image;ideaRequest=null;renderIdeaImage();ideaStatus.textContent='Imagen lista. Se enviará junto con tu idea.';}
    catch(e){ideaStatus.textContent=e.message+' El adjunto anterior se conserva.';}finally{ideasLock(false);}
  });
  $('idea-image-input').addEventListener('change',async()=>{
    const file=$('idea-image-input').files?.[0];if(!file||ideaBusy||!ideaDraftLoaded)return;ideasLock(true);ideaStatus.textContent='Preparando imagen…';
    try{const image=await prepareIdeaImage(file);await getServices().storage.putText(ideaImageKey(ideaTeamId),image);ideaImage=image;ideaRequest=null;renderIdeaImage();ideaStatus.textContent='Imagen lista. Se enviará junto con tu idea.';}
    catch(e){ideaStatus.textContent=e.message+' El adjunto anterior se conserva.';}finally{$('idea-image-input').value='';ideasLock(false);}
  });
  $('idea-image-remove').addEventListener('click',async()=>{if(ideaBusy||!ideaDraftLoaded)return;ideasLock(true);try{await getServices().storage.putText(ideaImageKey(ideaTeamId),'');ideaImage=null;ideaRequest=null;renderIdeaImage();ideaStatus.textContent='Imagen quitada del borrador.';}catch{ideaStatus.textContent='No se pudo quitar la imagen. El borrador se conserva.';}finally{ideasLock(false);}});
  ideasDialog.addEventListener('close',()=>{
    if(!$('ideas-form').hidden&&ideaDraftLoaded){const id=ideaTeamId;void getServices().storage.putText(ideaDraftKey(id),$('idea-note').value).catch(()=>{});}
  });
  $('ideas-form').addEventListener('submit',async event=>{
    event.preventDefault();if(ideaBusy||!IDEAS_ENABLED||!ideaDraftLoaded)return;
    const note=$('idea-note').value.trim(),team=getServices().activeProfileId;
    if(team!==ideaTeamId){ideaStatus.textContent='Vuelve a abrir el buzón desde el equipo correspondiente.';return;}
    if(note.length<10||note.length>1500){ideaStatus.textContent='Describe la idea entre 10 y 1500 caracteres.';return;}
    ideasLock(true);ideaStatus.textContent='Enviando tu propuesta…';
    try{
      await getServices().storage.putText(ideaDraftKey(team),note);
      let device=await getServices().storage.getText('mn1.idea.client');
      if(!/^[0-9a-f-]{36}$/.test(device||'')){device=crypto.randomUUID();await getServices().storage.putText('mn1.idea.client',device);}
      const imageHash=ideaImage?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ideaImage)))).map(n=>n.toString(16).padStart(2,'0')).join(''):null;
      if(!ideaRequest){let pending=null;try{pending=JSON.parse(await getServices().storage.getText(ideaRequestKey(team)));}catch{}ideaRequest=pending?.note===note&&(pending.imageHash||null)===imageHash&&/^[0-9a-f-]{36}$/.test(pending.id)?pending.id:crypto.randomUUID();await getServices().storage.putText(ideaRequestKey(team),JSON.stringify({id:ideaRequest,note,imageHash}));}
      await client.submitIdea(ideaRequest,device,team,note,ideaImage);
      await getServices().storage.putText(ideaDraftKey(team),'');await getServices().storage.putText(ideaImageKey(team),'');await getServices().storage.putText(ideaRequestKey(team),'');$('idea-note').value='';ideaImage=null;renderIdeaImage();
      ideaStatus.textContent='Idea enviada al administrador general. Gracias por ayudar a mejorar SuperTools.';ideaRequest=null;
    }catch(e){ideaStatus.textContent=e.message+' Tu nota y la imagen se conservan. Si el equipo es nuevo, el administrador debe publicarlo primero.';}finally{ideasLock(false);}
  });
  async function loadIdeas(append=false){
    if(ideaBusy)return;ideasLock(true);ideaStatus.textContent='Cargando bandeja…';
    try{
      if(!(await client.access()).admin)throw Error('Sólo el administrador general puede leer esta bandeja.');
      if(!append){ideaOffset=0;$('ideas-list').replaceChildren();}
      const ideas=await client.listIdeas(ideaOffset);ideaOffset+=ideas.length;$('ideas-more').hidden=ideas.length<50;
      for(const idea of ideas){const card=document.createElement('article');card.className='idea-card';const title=document.createElement('strong');title.textContent=idea.team_name+' · '+(idea.plant_id==='polietileno'?'Polietileno':'Sacos');const date=document.createElement('small');date.textContent=new Date(idea.created_at).toLocaleString('es-HN');const note=document.createElement('p');note.textContent=idea.note;const select=document.createElement('select');select.setAttribute('aria-label','Estado de la idea de '+idea.team_name);for(const [value,label] of Object.entries(IDEA_STATES)){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}select.value=idea.status;select.addEventListener('change',async()=>{const previous=idea.status;ideasLock(true);try{await client.updateIdea(idea.id,previous,select.value);idea.status=select.value;ideaStatus.textContent='Estado guardado.';}catch{select.value=previous;ideaStatus.textContent='No se pudo cambiar el estado. Recarga la bandeja antes de reintentar.';}finally{ideasLock(false);}});card.append(title,date,note,select);appendIdeaAttachment(card,idea,{client});$('ideas-list').append(card);}
      ideaStatus.textContent=ideaOffset?ideaOffset+' propuestas cargadas.':'Todavía no hay propuestas.';
    }catch(e){ideaStatus.textContent=e.message;}finally{ideasLock(false);}
  }
  $('cloud-ideas-admin').addEventListener('click',()=>void openAdmin());
  $('ideas-refresh').addEventListener('click',()=>void loadIdeas());$('ideas-more').addEventListener('click',()=>void loadIdeas(true));

  const adminDashboard=$('admin-dashboard');
  const adminIsOpen=()=>!adminDashboard.hidden;
  const siteLogin=$('site-admin-login');
  const siteLoginStatus=$('site-admin-login-status');
  const siteControl=document.createElement('section');
  siteControl.className='site-admin-control';
  const siteHeading=document.createElement('h2');siteHeading.textContent='Administración del sitio';
  const siteInfo=document.createElement('p');siteInfo.className='hint';
  const siteForm=document.createElement('form');
  const siteLabel=document.createElement('label');siteLabel.className='field';siteLabel.textContent='Aviso visible en la app';
  const siteMessage=document.createElement('textarea');siteMessage.className='input';siteMessage.maxLength=240;siteMessage.rows=3;siteLabel.append(siteMessage);
  const siteSave=document.createElement('button');siteSave.className='button button-primary';siteSave.type='submit';siteSave.textContent='Publicar aviso';
  const siteSignOut=document.createElement('button');siteSignOut.className='button button-secondary';siteSignOut.type='button';siteSignOut.textContent='Cerrar sesión de administración';
  const siteResult=document.createElement('p');siteResult.setAttribute('role','status');siteResult.setAttribute('aria-live','polite');
  siteForm.append(siteLabel,siteSave);siteControl.append(siteHeading,siteInfo,siteForm,siteSignOut,siteResult);
  adminDashboard.querySelector('[data-admin-panel="overview"]').prepend(siteControl);
  const settingsPanel=document.createElement('details'),settingsTitle=document.createElement('summary');
  settingsTitle.textContent='Configuración compartida de producción';
  const sourceLabel=document.createElement('label');sourceLabel.textContent='Equipo de origen';
  const sourceSelect=document.createElement('select');sourceLabel.append(sourceSelect);
  const reviewSettings=document.createElement('button'),publishSettings=document.createElement('button'),settingsResult=document.createElement('p');
  for(const button of [reviewSettings,publishSettings]){button.type='button';button.className='button button-secondary';}
  reviewSettings.textContent='Revisar configuración';publishSettings.textContent='Publicar para supervisores';
  settingsResult.setAttribute('role','status');publishSettings.hidden=true;
  settingsPanel.append(settingsTitle,sourceLabel,reviewSettings,settingsResult,publishSettings);siteControl.append(settingsPanel);
  let reviewed=null;
  function resetSettingsReview(){reviewed=null;publishSettings.hidden=true;settingsResult.textContent='';}
  sourceSelect.addEventListener('change',resetSettingsReview);
  settingsPanel.addEventListener('toggle',()=>{
    resetSettingsReview();if(!settingsPanel.open)return;
    const svc=getServices();sourceSelect.replaceChildren();
    for(const team of svc.catalog.filter(t=>isToolEnabledForTeam('production',t)||isToolEnabledForTeam('looms',t)||isToolEnabledForTeam('lamination',t))){
      const option=document.createElement('option');option.value=team.id;option.textContent=team.name;sourceSelect.append(option);
    }
    if([...sourceSelect.options].some(option=>option.value===svc.activeProfileId))sourceSelect.value=svc.activeProfileId;
  });
  reviewSettings.addEventListener('click',async()=>{
    resetSettingsReview();reviewSettings.disabled=true;sourceSelect.disabled=true;
    try{
      const svc=getServices(),team=svc.catalog.find(t=>t.id===sourceSelect.value);if(!team)throw Error('Selecciona el equipo de origen.');
      const plant=plantForTeam(team);
      const [remote,data]=await Promise.all([productionSettingsApi.read(plant),collectProductionSettings(svc.storage,plant,team.id)]);
      if(!remote.canPublish)throw Error('Inicia sesión como administrador.');
      reviewed={plant,id:team.id,revision:remote.item?.revision||0,data};
      settingsResult.textContent=team.name+' · '+data.catalog.processes.length+' procesos, '+data.looms.machines.length+' telares. Se compartirán el catálogo, el orden, los valores fijos y los factores de laminado de este dispositivo.'+(remote.item?' Sustituirá la configuración publicada de esta planta.':'');
      publishSettings.hidden=false;
    }catch(error){settingsResult.textContent=error.message;}finally{reviewSettings.disabled=false;sourceSelect.disabled=false;}
  });
  publishSettings.addEventListener('click',async()=>{
    const selected=reviewed;if(!selected)return;sourceSelect.disabled=true;publishSettings.disabled=true;reviewSettings.disabled=true;
    try{
      const rev=await publishProductionSettings(getServices().storage,productionSettingsApi,selected.plant,selected.id,selected.revision,selected.data);
      resetSettingsReview();settingsResult.textContent='Configuración publicada · revisión '+rev+'. Los cambios guardados desde este equipo se compartirán al abrir las herramientas.';
    }catch(error){resetSettingsReview();settingsResult.textContent=error.message;}finally{sourceSelect.disabled=false;publishSettings.disabled=false;reviewSettings.disabled=false;}
  });
  const showAdmin=()=>{setAdminScreenVisible(adminDashboard,true);adminDashboard.scrollTop=0;renderAdminTeams();selectAdminView('overview');siteControl.hidden=!siteAdminAccess;siteInfo.textContent=siteAdminAccess?'Conectado como '+siteAdminEmail+'. Los perfiles, imágenes y artes de equipos permanecen fuera de InsForge.':'Los datos de equipos permanecen en su servicio actual.';adminDashboard.querySelector('[data-admin-jump="inbox"]').hidden=!access?.admin;$('admin-to-inbox').hidden=!access?.admin;adminDashboard.querySelector('[data-admin-view="catalog"]').hidden=!access?.admin;adminDashboard.querySelector('[data-admin-view="staff"]').hidden=!siteAdminAccess;};
  const hideAdmin=()=>setAdminScreenVisible(adminDashboard,false);
  const screenCloser={close:hideAdmin};
  registry=createRegistryAdmin($('admin-registry'),{client,onAccessLost:()=>{access={...access,admin:false};render();}});
  const staff=createStaffAdmin($('admin-staff'),personnelCatalog);
  function selectAdminView(view){const changed=applyAdminDashboardView(adminDashboard,view);if(changed&&view==='staff'&&siteAdminAccess)void staff.open();if(changed&&view==='catalog'&&access?.admin)void registry.open();if(changed&&view==='catalog'&&!access?.admin)$('admin-registry').textContent='El catálogo compartido sigue en Supabase. No se puede editar desde la conexión actual; los datos existentes se conservan.';if(changed&&view==='inbox'&&!access?.admin)$('admin-status').textContent='El buzón sigue en Supabase y no está disponible con la conexión actual. Las solicitudes existentes se conservan.';return changed;}
  function renderAdminTeams(){
    const all=definitions(),plant=$('admin-plant').value;
    $('admin-team-count').textContent=String(all.length);$('admin-tool-count').textContent=String(TEAM_TOOLS.length);$('admin-published-count').textContent=access?.admin?String(rows.filter(row=>row.revision).length):'—';
    const host=$('admin-team-list');host.replaceChildren();
    for(const team of all.filter(t=>!plant||(t.plantId||'sacos')===plant)){
      const card=document.createElement('article');card.className='admin-team-card';const name=document.createElement('h3');name.textContent=team.name;
      const detail=document.createElement('p'),row=rows.find(r=>r.id===team.id);detail.className='hint';detail.textContent=((team.plantId||'sacos')==='polietileno'?'Polietileno':'Sacos')+' · '+(row?.revision?'Publicación '+row.revision:'Copia local');
      const tools=document.createElement('p');tools.textContent=toolsForTeam(team).map(t=>t.name).join(' · ');
      const button=document.createElement('button');button.className='button button-secondary';button.textContent='Abrir vista del equipo';button.addEventListener('click',async()=>{button.disabled=true;try{if(!(access?.admin||siteAdminAccess))throw Error('Vuelve a iniciar sesión como administrador.');if(await getServices().openTeamSpace(team.id))hideAdmin();else throw Error('Guarda la edición pendiente antes de cambiar de equipo.');}catch(e){$('admin-feedback').textContent=e.message;}finally{button.disabled=false;}});const badge=document.createElement('span');badge.className='admin-team-avatar';badge.textContent=team.name.replace(/^Los /i,'').split(' ').slice(0,2).map(word=>word[0]).join('').toUpperCase();card.append(badge,name,detail,tools,button);host.append(card);
    }
    $('admin-team-empty').hidden=host.childElementCount>0;
    const toolsHost=$('admin-tool-list');toolsHost.replaceChildren();for(const tool of TEAM_TOOLS){const card=document.createElement('article');card.className='admin-team-card';const title=document.createElement('h3');title.textContent=tool.name;const text=document.createElement('p');text.textContent=tool.description;const note=document.createElement('p');note.className='hint';note.textContent=tool.scope==='general'?'General · Todos los equipos':'Exclusiva · Cuatro equipos originales de Sacos';const button=document.createElement('button');button.className='button button-secondary';button.textContent='Elegir equipo';button.addEventListener('click',()=>selectAdminView('overview'));card.append(title,text,note,button);toolsHost.append(card);}
  }
  for(const button of adminDashboard.querySelectorAll('[data-admin-view]'))button.addEventListener('click',()=>selectAdminView(button.dataset.adminView));
  for(const button of adminDashboard.querySelectorAll('[data-admin-jump]'))button.addEventListener('click',()=>{selectAdminView(button.dataset.adminJump);adminDashboard.querySelector('[data-admin-view="'+button.dataset.adminJump+'"]')?.focus();});
  $('admin-to-themes').addEventListener('click',()=>window.dispatchEvent(new Event('mn1:open-themes')));
  $('admin-plant').addEventListener('change',renderAdminTeams);let adminOffered=false,adminBusy=false,adminOffset=0,seenCursor=0,myOffset=0;
  const seenKey='mn1.ideas.seen';
  function incoming(summary){
    const unread=Number(summary.unread)||0;$('admin-unread').hidden=unread===0;$('admin-unread').textContent=String(unread);
    $('admin-incoming').hidden=unread===0||adminIsOpen();
    $('admin-incoming').textContent=unread===1?'Nueva solicitud en el buzón':unread+' solicitudes nuevas en el buzón';
  }
  async function pollAdmin(){
    if(!access?.admin||document.hidden||adminBusy)return;
    try{incoming(await client.ideaDashboard(seenCursor));}catch(e){if(['401','403'].includes(e.code)){access={...access,admin:false};$('open-admin-dashboard').hidden=true;$('admin-incoming').hidden=true;hideAdmin();render();}}
  }
  function appendRequest(host,idea,{editable=false,receipt=null}={}){
    const card=document.createElement('article');card.className='idea-card';card.dataset.state=idea.status;
    const title=document.createElement('strong');title.textContent=idea.team_name+' · '+(idea.plant_id==='polietileno'?'Polietileno':'Sacos');
    const date=document.createElement('small');date.textContent=new Date(idea.created_at).toLocaleString('es-HN');
    const note=document.createElement('p');note.textContent=idea.note;
    const badge=document.createElement('span');badge.className='idea-state';badge.textContent=IDEA_STATES[idea.status]||'Pendiente';card.append(title,date,note,badge);appendIdeaAttachment(card,idea,{client,receipt});
    if(editable){
      const label=document.createElement('label');label.className='field';label.textContent='Cambiar estado';const select=document.createElement('select');select.className='select';
      for(const [value,text] of Object.entries(IDEA_STATES)){const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);}select.value=idea.status;
      select.addEventListener('change',async()=>{const previous=idea.status;select.disabled=true;try{await client.updateIdea(idea.id,previous,select.value);idea.status=select.value;badge.textContent=IDEA_STATES[idea.status];$('admin-status').textContent='Estado guardado. El remitente podrá ver el avance.';const summary=await client.ideaDashboard(seenCursor);renderAdminTeams();for(const key of Object.keys(IDEA_STATES))$('count-'+key).textContent=String(summary.counts[key]||0);}catch{select.value=previous;$('admin-status').textContent='No se guardó el cambio. Actualiza la bandeja e inténtalo de nuevo.';}finally{select.disabled=false;}});
      label.append(select);card.append(label);
    }
    if(Array.isArray(idea.history)){const history=document.createElement('ol');history.className='idea-history';for(const item of idea.history){const entry=document.createElement('li');entry.textContent=(IDEA_STATES[item.status]||item.status)+' · '+new Date(item.at).toLocaleString('es-HN');history.append(entry);}card.append(history);}
    host.append(card);
  }
  async function loadAdmin(append=false){
    if(!access?.admin){$('admin-status').textContent='El buzón sigue en Supabase y no está disponible con la conexión actual. Las solicitudes existentes se conservan.';return;}
    if(adminBusy)return;adminBusy=true;$('admin-refresh').disabled=true;$('admin-filter').disabled=true;$('admin-more').disabled=true;$('admin-status').textContent='Cargando solicitudes…';$('admin-feedback').textContent='';
    try{
      if(!(await client.access()).admin)throw Error('Esta pantalla es exclusiva del administrador general.');
      const summary=await client.ideaDashboard(seenCursor);for(const key of Object.keys(IDEA_STATES))$('count-'+key).textContent=String(summary.counts[key]||0);
      if(!append){adminOffset=0;$('admin-ideas-list').replaceChildren();}
      const ideas=await client.listIdeas(adminOffset,$('admin-filter').value);adminOffset+=ideas.length;
      for(const idea of ideas)appendRequest($('admin-ideas-list'),idea,{editable:true});
      $('admin-more').hidden=ideas.length<50;$('admin-status').textContent=adminOffset?adminOffset+' solicitudes cargadas.':'No hay solicitudes en este estado.';
      seenCursor=Number(summary.cursor)||0;await getServices().storage.putText(seenKey,String(seenCursor));incoming({...summary,unread:0});
    }catch(e){$('admin-status').textContent=e.message;$('admin-feedback').textContent=e.message;}finally{adminBusy=false;$('admin-refresh').disabled=false;$('admin-filter').disabled=false;$('admin-more').disabled=false;}
  }
  let adminCheckId=0;
  async function updateAccountRole(){
    const checkId=++adminCheckId;
    try{const identity=await siteAdmin.status();if(checkId!==adminCheckId)return;siteAdminAccess=identity.authorized;siteAdminEmail=identity.email;$('site-admin-entry').hidden=Boolean(identity.email)&&!identity.authorized;render();}
    catch{/* La verificación se repetirá al abrir Administración. */}
  }
  async function openAdmin(){
    if(!siteAdminAccess){
      const checkId=++adminCheckId;
      try{const identity=await siteAdmin.status();if(checkId!==adminCheckId)return;siteAdminAccess=identity.authorized;siteAdminEmail=identity.email;}
      catch(e){if(checkId===adminCheckId){openCloud();$('board-login-status').textContent=e.message||'Inicia sesión con tu cuenta autorizada.';}return;}
      if(!siteAdminAccess){openCloud();$('board-login-status').textContent='Inicia sesión con tu cuenta de administrador.';return;}
    }
    let verified;
    try{verified=await siteAdmin.status();}
    catch(e){siteAdminAccess=false;siteAdminEmail=null;render();openCloud();$('board-login-status').textContent=e.message||'Inicia sesión de nuevo.';return;}
    if(!verified.authorized){siteAdminAccess=false;siteAdminEmail=null;render();openCloud();$('board-login-status').textContent='Tu sesión venció. Inicia sesión de nuevo.';return;}
    siteAdminEmail=verified.email;
    if(dialog.open)dialog.close();if(siteLogin.open)siteLogin.close();if(!adminIsOpen())showAdmin();
    if(siteAdminAccess){try{await refreshSiteNotice({force:true});}catch(e){siteResult.textContent='No se pudo actualizar el aviso: '+e.message;}}
    if(access?.admin)await loadAdmin();else $('admin-feedback').textContent='Administración del sitio conectada. El buzón y el catálogo compartido siguen en Supabase; sus datos se conservan.';
  }
  siteLogin.addEventListener('close',()=>{adminCheckId++;});
  $('site-admin-close').addEventListener('click',()=>siteLogin.close());
  $('site-admin-send-code').addEventListener('click',async()=>{
    const email=$('site-admin-email');if(!email.reportValidity())return;
    const button=$('site-admin-send-code');button.disabled=true;siteLoginStatus.textContent='Enviando código…';
    try{await siteAdmin.requestCode(email.value);siteLoginStatus.textContent='Enlace enviado. Ábrelo en este equipo; si recibiste un código, introdúcelo aquí.';}
    catch(e){siteLoginStatus.textContent=e.message;}finally{button.disabled=false;}
  });
  $('site-admin-code-form').addEventListener('submit',async event=>{
    event.preventDefault();const button=siteLogin.querySelector('button[type="submit"]');button.disabled=true;siteLoginStatus.textContent='Verificando acceso…';
    try{const identity=await siteAdmin.verifyCode($('site-admin-email').value,$('site-admin-code').value);if(!identity.authorized)throw Error('Esta cuenta no tiene acceso administrativo.');await client.restore();await refresh();adminCheckId++;siteAdminAccess=true;siteAdminEmail=identity.email;render();await openAdmin();}
    catch(e){siteLoginStatus.textContent=e.message;}finally{button.disabled=false;}
  });
  $('site-admin-password-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const email=$('site-admin-email');if(!email.reportValidity())return;
    const password=$('site-admin-password'),button=event.currentTarget.querySelector('button[type="submit"]');
    button.disabled=true;siteLoginStatus.textContent='Verificando acceso…';
    try{const account=await siteAdmin.signIn(email.value,password.value);if(!account.authorized)throw Error('Esta cuenta no tiene acceso administrativo.');await client.restore();await refresh();adminCheckId++;siteAdminAccess=true;siteAdminEmail=account.email;password.value='';render();await openAdmin();}
    catch(e){siteLoginStatus.textContent=e.message;}
    finally{button.disabled=false;password.value='';}
  });
  async function refreshSiteNotice({force=false}={}){
    const notice=await siteAdmin.notice({force});noticeRevision=notice.revision;siteMessage.value=notice.message;
    const banner=$('site-notice-public');banner.textContent=notice.message;banner.hidden=!notice.message;
  }
  siteForm.addEventListener('submit',async event=>{
    event.preventDefault();siteSave.disabled=true;siteResult.textContent='Guardando aviso…';
    try{const identity=await siteAdmin.status();if(!identity.authorized)throw Error('Vuelve a iniciar sesión como administrador.');await siteAdmin.saveNotice(noticeRevision,siteMessage.value.trim());await refreshSiteNotice({force:true});siteResult.textContent='Aviso publicado. Aparecerá al abrir la app.';}
    catch(e){siteResult.textContent=e.message;}finally{siteSave.disabled=false;}
  });
  siteSignOut.addEventListener('click',async()=>{try{await siteAdmin.signOut();await client.restore();access=null;rows=[];adminOffered=false;siteAdminAccess=false;siteAdminEmail=null;siteResult.textContent='Sesión cerrada.';hideAdmin();render();}catch(e){siteResult.textContent=e.message;}});
  $('cloud-dashboard-access').addEventListener('click',()=>void openAdmin());
  $('cloud-site-admin-access').addEventListener('click',()=>void openAdmin());
  $('settings-admin').addEventListener('click',()=>{ $('web-settings-dialog')?.close();void openAdmin(); });
  $('open-admin-dashboard').addEventListener('click',()=>void openAdmin());$('admin-incoming').addEventListener('click',()=>void openAdmin());
  $('admin-close').addEventListener('click',async()=>{const button=$('admin-close');button.disabled=true;try{if(!(await leaveAdminDashboard(screenCloser,()=>getServices().openPersonalSpace())))$('admin-feedback').textContent='Guarda la edición pendiente antes de abrir la vista de usuario.';}catch{$('admin-status').textContent='No se pudo volver a Mi espacio. Tu trabajo se conserva; inténtalo de nuevo.';}finally{button.disabled=false;}});$('admin-refresh').addEventListener('click',()=>void loadAdmin());$('admin-filter').addEventListener('change',()=>void loadAdmin());$('admin-more').addEventListener('click',()=>void loadAdmin(true));
  for(const button of adminDashboard.querySelectorAll('[data-admin-state]'))button.addEventListener('click',()=>{$('admin-filter').value=button.dataset.adminState;selectAdminView('inbox');void loadAdmin();});
  $('admin-to-inbox').addEventListener('click',()=>{selectAdminView('inbox');$('admin-filter').focus();});
  $('admin-to-accounts').addEventListener('click',()=>{hideAdmin();void openCloud();});
  $('admin-to-about').addEventListener('click',()=>{hideAdmin();$('open-about').click();});
  async function loadMine(append=false){
    if(ideaBusy)return;ideasLock(true);ideaStatus.textContent='Consultando tus solicitudes…';
    try{if(!append){myOffset=0;$('my-ideas-list').replaceChildren();}const device=await getServices().storage.getText('mn1.idea.client');const ideas=device?await client.myIdeas(device,myOffset):[];myOffset+=ideas.length;for(const idea of ideas)appendRequest($('my-ideas-list'),idea,{receipt:device});$('my-ideas-more').hidden=ideas.length<50;ideaStatus.textContent=myOffset?myOffset+' solicitudes cargadas.':'Todavía no has enviado solicitudes desde este teléfono.';}catch(e){ideaStatus.textContent=e.message;}finally{ideasLock(false);}
  }
  $('my-ideas-open').addEventListener('click',async()=>{
    if(!ideaDraftLoaded){ideaStatus.textContent='Vuelve a abrir el buzón para recuperar tu borrador.';return;}
    try{await getServices().storage.putText(ideaDraftKey(getServices().activeProfileId),$('idea-note').value);$('ideas-form').hidden=true;$('ideas-inbox').hidden=true;$('my-ideas-panel').hidden=false;await loadMine();}catch{ideaStatus.textContent='No se pudo conservar el borrador. No se cambió de pantalla.';}
  });
  $('my-ideas-refresh').addEventListener('click',()=>void loadMine());$('my-ideas-more').addEventListener('click',()=>void loadMine(true));

  corporateBoard=installCorporateBoard({client:assignmentBoard,syncViewport:()=>getServices().syncViewport?.(),onSessionChange:async user=>{
    siteAdminAccess=false;siteAdminEmail=null;hideAdmin();
    $('site-admin-entry').hidden=true;
    await client.restore();access=null;rows=[];adminOffered=false;
    render();
    void refresh().catch(error=>status(error.message,true));
    if(user)void updateAccountRole();
  }});
  async function start() {
    render();
    const link=await emailLinkResult();
    const callbackError=new URLSearchParams(window.location.search).get('error_code');
    if(link.accepted)$('board-connected-password-setup').open=true;
    if(callbackError||link.error){
      void corporateBoard.openAccount().then(()=>{$('board-login-status').textContent=callbackError==='otp_expired'?'El enlace venció o ya se utilizó. Solicita uno nuevo en Primera vez u olvidé mi contraseña.':link.error||'No se pudo usar el enlace. Solicita uno nuevo en Mi cuenta.';});
    }else if(new URLSearchParams(window.location.search).get('acceso')==='supervisor'||link.accepted)void corporateBoard.openAccount();
    const cloudInit=(async()=>{try {
      const raw = await storage.getText(CLOUD_META_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
          meta = parsed;
      }
      seenCursor=Number(await storage.getText(seenKey))||0;
      await client.restore();
      await refresh();
    } catch (e) {
      status(e.message, true);
    }finally{render();}})();
    const siteInit=(async()=>{
      try{await refreshSiteNotice();}
      catch(e){siteResult.textContent='No se pudo leer el aviso del sitio: '+e.message;}
      render();
    })();
    await Promise.allSettled([cloudInit,siteInit]);
    setInterval(() => void tick(), 60000);
    setInterval(()=>void pollAdmin(),30000);
    void pollAdmin();
    window.addEventListener("online", schedule);
    window.addEventListener("focus", schedule);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) schedule();
    });
    void tick();
  }
  async function readLoomRoster(plantId){
    if(!siteAdminAccess){
      const identity=await siteAdmin.status();
      if(!identity.authorized)return null;
      siteAdminAccess=true;
      siteAdminEmail=identity.email;
    }
    return (await personnelCatalog.read(plantId)).workers;
  }
  return { start, tick, loomSharing, openSupervisorLogin:afterSignIn=>corporateBoard.open({afterSignIn}), openAdmin, readLoomRoster, canConfigureLooms:()=>siteAdminAccess, canManageCatalog:()=>siteAdminAccess&&access?.admin===true,readRegistry:async plantId=>{if(!siteAdminAccess||!access?.admin)throw Error('Inicia sesión como administrador para consultar el catálogo.');return client.registry(plantId);}, requestTool:(toolId,teamId)=>{const team=getServices().catalog.find(t=>t.id===teamId);if(!team||isToolEnabledForTeam(toolId,team)||!TEAM_TOOLS.some(t=>t.id===toolId))return false;return openIdeas({toolId,teamId});} };
}
