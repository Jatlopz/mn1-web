import {isIdeaImage} from './idea-attachment.js';
// Public client configuration, not a secret. Permissions are enforced in PostgreSQL.
export const CLOUD_CONFIG = Object.freeze({
  url: "https://wnfqqqorktjiruxlzvlr.supabase.co",
  key: "sb_publishable_R3Ct93XQ0mOPeH1ZeVxxnA_LB9MiwCk",
});
export const CLOUD_SESSION_KEY = "mn1.cloud.session";
export function isSupabaseAuthCallbackHash(hash) {
  if (!hash?.startsWith('#')) return false;
  const params = new URLSearchParams(hash.slice(1));
  return Boolean(params.get('access_token') && params.get('refresh_token'));
}
export class CloudError extends Error {
  constructor(message, code = "cloud_error") {
    super(message);
    this.code = code;
  }
}
export class CloudClient {
  constructor(
    storage,
    { config = CLOUD_CONFIG, fetcher = globalThis.fetch.bind(globalThis) } = {},
  ) {
    this.storage = storage;
    this.config = config;
    this.fetcher = fetcher;
    this.session = null;
    this.refreshing = null;
  }
  async restore() {
    try {
      const raw = await this.storage.getText(CLOUD_SESSION_KEY);
      this.session = raw ? JSON.parse(raw) : null;
    } catch {
      this.session = null;
    }
    return Boolean(this.session?.refresh_token);
  }
  async saveSession(value) {
    if (!value?.access_token || !value?.refresh_token || !value?.user?.id)
      throw new CloudError("La sesión no es válida.");
    await this.storage.putText(CLOUD_SESSION_KEY, JSON.stringify(value));
    this.session = value;
  }
  async adoptEmailLink() {
    const hash = globalThis.location?.hash || "";
    if (!isSupabaseAuthCallbackHash(hash)) return false;
    const params = new URLSearchParams(hash.slice(1));
    const access = params.get("access_token");
    const refresh = params.get("refresh_token");
    if (!access || !refresh) return false;
    try {
      const response = await this.fetcher(this.config.url + "/auth/v1/user", {
        method: "GET",
        headers: { apikey: this.config.key, Authorization: "Bearer " + access },
        redirect: "error",
        cache: "no-store",
      });
      if (!response.ok) throw new CloudError("El enlace de acceso venció. Solicita uno nuevo.");
      const user = await response.json();
      await this.saveSession({
        access_token: access,
        refresh_token: refresh,
        expires_at: Math.floor(Date.now() / 1000) + Number(params.get("expires_in") || 3600),
        user,
      });
      globalThis.history?.replaceState?.(null, "", globalThis.location.pathname + globalThis.location.search);
      return true;
    } catch (error) {
      globalThis.history?.replaceState?.(null, "", globalThis.location.pathname + globalThis.location.search);
      throw error;
    }
  }
  async token() {
    if (!this.session)
      throw new CloudError("Inicia sesión para sincronizar.", "login");
    if ((this.session.expires_at || 0) * 1000 > Date.now() + 60000)
      return this.session.access_token;
    if (!this.refreshing)
      this.refreshing = (async () => {
        try {
          const value = await this.request(
            "/auth/v1/token?grant_type=refresh_token",
            {
              auth: false,
              body: { refresh_token: this.session.refresh_token },
            },
          );
          await this.saveSession(value);
          return value.access_token;
        } catch (e) {
          if (e.code === "401" || e.code === "400") {
            try {
              const stored = await this.storage.getText(CLOUD_SESSION_KEY);
              const latest = stored ? JSON.parse(stored) : null;
              if (latest?.refresh_token && latest.refresh_token !== this.session?.refresh_token) {
                this.session = latest;
                return latest.access_token;
              }
            } catch { /* La sesión local se vuelve a validar al entrar. */ }
            this.session = null;
            await this.storage.removeText(CLOUD_SESSION_KEY);
          }
          throw e;
        } finally {
          this.refreshing = null;
        }
      })();
    return this.refreshing;
  }
  async request(
    path,
    { method = "POST", body, auth = true, blob = false, raw = false } = {},
  ) {
    if (
      !path.startsWith("/") ||
      path.startsWith("//") ||
      !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(this.config.url)
    )
      throw new CloudError("Servidor no válido.");
    const headers = { apikey: this.config.key };
    if (auth) headers.Authorization = "Bearer " + (await this.token());
    if (body !== undefined)
      headers["Content-Type"] = raw ? "image/png" : "application/json";
    let result;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
    try {
      result = await this.fetcher(this.config.url + path, {
        method,
        headers,
        body:
          body === undefined ? undefined : raw ? body : JSON.stringify(body),
        redirect: "error",
        cache: "no-store",
        signal: controller.signal,
      });
    } catch {
        throw new CloudError(
        "Sin conexión con la nube. Tu copia local se conserva.",
        "offline",
      );
    }
    if (!result.ok) {
      let code = String(result.status);
      let authCode = "";
      try {
        const error = await result.json();
        if (error.code === "40001") code = "conflict";
        authCode = error.code || error.error_code || "";
      } catch {}
      throw new CloudError(
        result.status === 402
          ? "La nube está restringida por su límite de uso. El administrador debe revisar el servicio. Tu borrador se conserva."
          : path.startsWith("/auth/v1/token?grant_type=password") && (authCode === "invalid_credentials" || result.status === 400)
          ? "Correo o contraseña incorrectos. Revisa tus datos e intenta de nuevo."
          : result.status === 429
          ? "El servidor recibió demasiados intentos. Espera un momento antes de volver a entrar."
          : code === "conflict"
          ? "El equipo cambió en otro teléfono. Revisa las versiones antes de publicar."
          : result.status === 401
            ? "Tu sesión venció. Vuelve a entrar."
            : result.status === 403
              ? "Tu cuenta no tiene permiso para esta acción."
              : "No se completó la operación en la nube. Revisa tus datos y permisos.",
        code,
      );
    }
    if (blob) {
      const length = Number(result.headers.get("content-length"));
      if (length > 6291456) throw new CloudError("Imagen demasiado grande.");
      const b = await result.arrayBuffer();
      if (b.byteLength > 6291456)
        throw new CloudError("Imagen demasiado grande.");
      return new Uint8Array(b);
    }
    if (result.status === 204) return null;
    const text = await result.text();
    return text ? JSON.parse(text) : null;
    } finally { clearTimeout(timeout); }
  }
  async login(email, password) {
    const value = await this.request("/auth/v1/token?grant_type=password", {
      auth: false,
      body: { email: email.trim().toLowerCase(), password },
    });
    await this.saveSession(value);
    return this.access();
  }
  async logout() {
    try {
      if (this.session) await this.request("/auth/v1/logout?scope=local", {});
    } finally {
      this.session = null;
      await this.storage.removeText(CLOUD_SESSION_KEY);
    }
  }
  boardFeed(archived=false,offset=0){return this.request('/rest/v1/rpc/mn1_board_feed',{body:{p_archived:archived,p_offset:offset}});}
  saveBoardNote(id,expected,value){return this.request('/rest/v1/rpc/mn1_board_save',{body:{p_id:id,p_expected:expected,p_title:value.title,p_body:value.body,p_priority:value.priority,p_pinned:value.pinned,p_due_at:value.due_at,p_archived:value.archived}});}
  boardPublishers(){return this.request('/rest/v1/rpc/mn1_board_publishers',{body:{}});}
  grantBoardPublisher(email,allowed){return this.request('/rest/v1/rpc/mn1_board_grant',{body:{p_email:email,p_allowed:allowed}});}
  creatorInfo(){return this.request('/rest/v1/rpc/mn1_creator_info',{auth:false,body:{}});}
  creatorSettings(){return this.request('/rest/v1/rpc/mn1_creator_settings',{body:{}});}
  setCreatorInfo(expected,info){return this.request('/rest/v1/rpc/mn1_set_creator_info',{body:{p_expected:expected,p_info:info}});}
  creatorProfile(){return this.request('/rest/v1/mn1_creator_profile?select=revision,photo&id=eq.1',{method:'GET',auth:false});}
  setCreatorPhoto(expected,photo){return this.request('/rest/v1/rpc/mn1_set_creator_photo',{body:{p_expected:expected,p_photo:photo}});}
  companyLogo(){return this.request('/rest/v1/mn1_creator_profile?select=logo_revision,logo&id=eq.1',{method:'GET',auth:false});}
  setCompanyLogo(expected,logo){return this.request('/rest/v1/rpc/mn1_set_company_logo',{body:{p_expected:expected,p_logo:logo}});}
  registry(plantId){return this.request('/rest/v1/rpc/mn1_plant_registry',{body:{p_plant:plantId}});}
  saveRegistryProcess(value){return this.request('/rest/v1/rpc/mn1_save_registry_process',{body:{p_plant:value.plantId,p_expected:value.revision,p_id:value.id,p_create:value.create,p_name:value.name,p_flow:value.flow,p_cycle:value.cycle,p_default_kind:value.defaultKind,p_enabled:value.enabled}});}
  saveRegistryResource(value){return this.request('/rest/v1/rpc/mn1_save_registry_resource',{body:{p_plant:value.plantId,p_expected:value.revision,p_process:value.processId,p_id:value.id,p_create:value.create,p_name:value.name,p_kind:value.kind,p_enabled:value.enabled}});}
  access() {
    return this.request("/rest/v1/rpc/mn1_access", { body: {} });
  }
  publicList() {
    return this.request('/functions/v1/team-catalog', {method:'GET',auth:false});
  }
  submitIdea(id,client,team,note,image=null) {
    if(image!==null){if(!isIdeaImage(image))throw new CloudError('La imagen adjunta no es válida.');return this.request('/rest/v1/rpc/mn1_submit_idea_image',{auth:false,body:{p_id:id,p_client:client,p_team:team,p_note:note,p_image:image}}); }
    return this.request('/rest/v1/rpc/mn1_submit_idea',{auth:false,body:{p_id:id,p_client:client,p_team:team,p_note:note}});
  }
  ideaImage(id,client=null){return this.request('/rest/v1/rpc/mn1_idea_image',{auth:client===null,body:{p_id:id,p_client:client}});}
  ideaDashboard(after=0) {return this.request('/rest/v1/rpc/mn1_idea_dashboard',{body:{p_after:after}});}
  myIdeas(client,offset=0) {return this.request('/rest/v1/rpc/mn1_my_ideas',{auth:false,body:{p_client:client,p_offset:offset}});}
  listIdeas(offset=0,status='') {
    return this.request('/rest/v1/mn1_ideas?select=id,team_id,team_name,plant_id,note,has_attachment,status,created_at,updated_at&order=created_at.desc,id.desc&limit=50&offset='+offset+(status?'&status=eq.'+encodeURIComponent(status):''),{method:'GET'});
  }
  updateIdea(id,expected,status) {
    return this.request('/rest/v1/rpc/mn1_update_idea',{body:{p_id:id,p_expected:expected,p_status:status}});
  }
  list() {
    return this.request(
      "/rest/v1/mn1_teams?select=id,revision,data,updated_at&order=id",
      { method: "GET" },
    );
  }
  publish(id, revision, data) {
    return this.request("/rest/v1/rpc/mn1_publish", {
      body: { p_team: id, p_expected: revision, p_data: data },
    });
  }
  grant(team, email, enabled) {
    return this.request("/rest/v1/rpc/mn1_grant_editor", {
      body: {
        p_team: team,
        p_email: email.trim().toLowerCase(),
        p_enabled: enabled,
      },
    });
  }
  createAccount(email, password) {
    return this.request("/functions/v1/create-team-account", {
      body: { email, password },
    });
  }
  changePassword(password) {
    if (password.length < 12 || password.length > 128)
      throw new CloudError("Usa una contraseña de 12 a 128 caracteres.");
    return this.request("/auth/v1/user", { method: "PUT", body: { password } });
  }
  upload(path, bytes) {
    return this.request("/storage/v1/object/mn1-team-art/" + path, {
      body: bytes,
      raw: true,
    });
  }
  download(path) {
    return this.request(
      "/functions/v1/team-catalog?asset=" + encodeURIComponent(path),
      { method: "GET", blob: true, auth:false },
    );
  }
}
