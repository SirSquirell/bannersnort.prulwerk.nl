// Praten met de opslagdienst, of met demo.json in de demo-stand.
// Het token staat zoals altijd in localStorage onder bs.token, de paginacode onder bs.page.
import { API as RAW_API } from './config.js';
import { T } from './text.js';
import { arr, obj, plural, yes } from './format.js';
import { campaignKey } from './model.js';

const API = String(RAW_API || '').replace(/\/+$/, '');
const params = new URLSearchParams(window.location.search);
export const DEMO = params.has('demo');
export const DEMO_OLD = params.get('demo') === 'old';
// ?demo=bad: een upload vol verkeerde types, om te zien dat niets omvalt.
export const DEMO_BAD = params.get('demo') === 'bad';
// ?demo=ruler: dezelfde demo, maar de speler is vorst van zijn rijk (voor wat alleen een vorst ziet).
export const DEMO_RULER = params.get('demo') === 'ruler';
export const HAS_API = Boolean(API);

// localStorage kan ontbreken of weigeren (privévenster): dan gewoon niets onthouden.
export const store = {
  get(k) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch { /* privévenster */ } },
  del(k) { try { window.localStorage.removeItem(k); } catch { /* idem */ } },
};

export class AuthError extends Error {}

// Fout van de dienst, al vertaald naar een Engelse zin. De tekst die de dienst zelf meestuurt
// (Nederlands, voor de beheerder) tonen we nooit.
export class ApiError extends Error {
  constructor(status, message, wait = null) { super(message); this.status = status; this.wait = wait; }
}

// Retry-After in seconden (of een datum) naar "3 minutes". Leest de browser hem niet, dan null.
function waitText(retryAfter) {
  if (retryAfter == null || retryAfter === '') return null;
  let secs = Number(retryAfter);
  if (!Number.isFinite(secs)) {
    const at = Date.parse(retryAfter);
    secs = Number.isFinite(at) ? (at - Date.now()) / 1000 : NaN;
  }
  if (!Number.isFinite(secs) || secs <= 0) return null;
  return plural(Math.max(1, Math.ceil(secs / 60)), 'minute');
}

export function errorText(status, { login = false, retryAfter = null } = {}) {
  const E = T.errors;
  if (status === 0) return E.network;
  if (status === 401 && login) return E.wrongLogin;
  if (status === 404) return E.notFound;
  if (status === 429) return E.tooMany(waitText(retryAfter));
  if (status === 503) return E.paused;
  return E.general;
}

// Voor alles wat in beeld komt: een ApiError heeft al een nette zin, al het andere wordt algemeen.
export const messageOf = (e) => (e instanceof ApiError ? e.message : T.errors.general);

let onExpired = () => {};
export function setOnExpired(fn) { onExpired = fn; }

export async function api(path, opts = {}) {
  if (DEMO) return demoApi(path, opts);
  const headers = { 'Content-Type': 'application/json' };
  const token = store.get('bs.token');
  if (token && !opts.noAuth) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(API + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: opts.timeout ? AbortSignal.timeout(opts.timeout) : undefined,
    });
  } catch {
    throw new ApiError(0, errorText(0));
  }
  if (res.status === 401 && !opts.noAuth) {
    store.del('bs.token');
    onExpired();
    throw new AuthError('401');
  }
  if (!res.ok) {
    throw new ApiError(res.status, errorText(res.status, { login: Boolean(opts.noAuth), retryAfter: res.headers.get('Retry-After') }), waitText(res.headers.get('Retry-After')));
  }
  try { return obj(await res.json()); } catch { return {}; }
}

// Het portret uit het antwoord van /v1/state: een JPEG van hooguit 60 kB als base64 (81920 tekens).
// Alleen strikt base64 wordt een data:-URL, al het andere geeft null (dan de badge). De waarde komt
// verder nergens terecht: niet in een class, een style of localStorage.
const PORTRAIT_MAX = 81920;
export function portraitUrl(v) {
  if (typeof v !== 'string' || v.length > PORTRAIT_MAX || !/^[A-Za-z0-9+/]+={0,2}$/.test(v)) return null;
  return 'data:image/jpeg;base64,' + v;
}

export const getState = () => api('/v1/state');
export const getCampaignState = (id) => api('/v1/state?campaign=' + encodeURIComponent(id));
export const getSession = (id) => api('/v1/session?id=' + encodeURIComponent(id));
export const getSessions = () => api('/v1/sessions');
// Events en dagpunten van een campagne. Ook met een lege sleutel: dat zijn de sessies zonder campaignId.
export const getChronicle = (key) => api('/v1/chronicle?campaign=' + encodeURIComponent(key));
// Met een tijdslimiet: zonder antwoord moet de speler zien dat het niet bewaard is (useNotes.js).
const NOTES_TIMEOUT = 20000;
export const getNotes = () => api('/v1/notes', { timeout: NOTES_TIMEOUT });
export const putNotes = (notes) => api('/v1/notes', { method: 'PUT', body: { notes }, timeout: NOTES_TIMEOUT });
// Wist de pagina met alle sessies en notities. In de demo wordt dit nooit aangeroepen.
export const deletePage = () => api('/v1/page', { method: 'DELETE' });
export const login = (page, password) => api('/v1/login', { method: 'POST', noAuth: true, body: { page, password } });

/* ---------------------------------------------------------------- demo */

// Bootst de dienst na met demo.json, ook de lege antwoorden en foutcodes.
let demoData = null;
async function demoLoad() {
  if (!demoData) {
    const res = await fetch(DEMO_BAD ? 'demo-bad.json' : 'demo.json');
    demoData = obj(await res.json());
    if (DEMO_RULER) asRuler(demoData);
  }
  return demoData;
}

// Maakt van de speler in de nieuwste upload de vorst van zijn eigen rijk. Alles komt uit de demo zelf
// (naam van de held en de clan, kingdomId), zodat er geen naam vast in de site staat.
function asRuler(d) {
  const snap = obj(obj(d.data).snapshot);
  const clan = obj(snap.clan);
  const kid = clan.kingdomId;
  const hero = obj(snap.hero).name;
  if (typeof kid !== 'string' || !kid) return;
  clan.role = 'ruler';
  Object.assign(obj(snap.kingdom), { isRuler: true, ruler: hero, rulingClan: clan.name });
  const world = obj(snap.world);
  arr(world.kingdoms).forEach((k) => { if (k.id === kid) Object.assign(k, { rulerName: hero, rulingClan: clan.name }); });
  arr(world.clans).forEach((c) => { if (c.kingdomId === kid) c.leaderRelationWithRuler = yes(c.isPlayer) ? null : c.leaderRelation; });
  arr(obj(snap.relations).lords).forEach((l) => { if (l.kingdomId === kid) Object.assign(l, { isRuler: false, relationWithRuler: l.relation }); });
}

async function demoApi(path, opts) {
  const d = await demoLoad();
  const extra = obj(d.sessionData);
  const latest = obj(d.data);
  const oldId = d.oldExample;
  const all = arr(d.sessions);
  // ?demo=old: alleen de upload van een oudere mod, zonder de nieuwe velden.
  const list = DEMO_OLD ? all.filter((s) => s.id === oldId) : all;
  const dataOf = (id) => {
    if (!list.some((s) => s.id === id)) return null;
    if (Object.hasOwn(extra, id)) return extra[id];
    return obj(latest.session).id === id ? latest : null;
  };
  const [p, q] = path.split('?');
  const qs = new URLSearchParams(q || '');

  if (p === '/v1/sessions') return { sessions: list };
  if (p === '/v1/state') {
    if (qs.has('campaign')) {
      const c = qs.get('campaign');
      if (c.length > 80) throw new ApiError(400, errorText(400));
      const s = list.find((x) => x.campaignId === c); // lijst is nieuwste eerst
      const data = s ? dataOf(s.id) : null;
      return data ? { lastUploadAt: s.updatedAt, data } : { empty: true };
    }
    const data = DEMO_OLD ? dataOf(oldId) : latest;
    return data ? { lastUploadAt: d.lastUploadAt, data } : { empty: true };
  }
  if (p === '/v1/session') {
    const data = dataOf(qs.get('id'));
    if (!data) throw new ApiError(404, errorText(404));
    return { data };
  }
  if (p === '/v1/chronicle') {
    const own = list.filter((s) => typeof s.id === 'string' && campaignKey(s.campaignId) === qs.get('campaign'));
    return { sessions: own.map((s) => { const { events, series } = obj(obj(dataOf(s.id)).session); return { ...s, events, series }; }) };
  }
  if (p === '/v1/notes') {
    if (opts && opts.method === 'PUT') d.notes = opts.body.notes;
    return { notes: typeof d.notes === 'string' ? d.notes : '' };
  }
  return {};
}
