// BannerSnort opslagdienst. Cloudflare Worker + D1, zonder afhankelijkheden.
//
// Uitgangspunten:
// - Elke speler heeft een eigen pagina (page) met eigen uploadsleutel en eigen wachtwoord.
// - De dienst vertrouwt niets wat binnenkomt: grootte, vorm en tempo worden hier afgedwongen.
// - Alles moet binnen het gratis plan blijven, ook als iemand de dienst probeert te misbruiken.

const MAX_BODY = 400 * 1024;            // bytes per ongecomprimeerde upload
const MAX_GZIP = 160 * 1024;            // bytes van een gzip-upload zoals hij binnenkomt
const MAX_RAW = 512 * 1024;             // bytes van een gzip-upload na het uitpakken (CPU: zie docs/veiligheid.md)
const MAX_STORED = 560 * 1024;          // bytes van de opgeslagen JSON van één upload: groeit t.o.v. de invoer (1e20, kapotte UTF-8)
const MAX_DEPTH = 32;                   // nesting van de opgeslagen JSON; SQLite houdt bij 1000 op, de echte upload haalt 8
const MIN_UPLOAD_INTERVAL = 25;         // seconden tussen uploads per pagina
const MAX_SESSIONS_PER_PAGE = 40;
const TOKEN_TTL = 30 * 24 * 3600;       // inlogsessie op de site
const NEW_PAGES_PER_IP_PER_DAY = 5;
const NEW_PAGES_PER_DAY = 300;
const LOGIN_FAILS_PER_IP = 8;           // per 15 minuten, per pagina
const LOGIN_FAILS_PER_PAGE = 60;        // per uur, alle IP's samen
const INACTIVE_DAYS = 120;
const MAX_NOTES = 20000;
const SHARE_CREATES_PER_HOUR = 20;      // nieuwe deellinks per pagina per uur
const CHRONICLE_PER_HOUR = 60;          // tijdlijnen per pagina per uur: de query is zwaar voor D1 (docs/veiligheid.md)
const MAX_PORTRAIT = 60 * 1024;         // bytes JPEG
const PORTRAIT_INTERVAL = 600;          // seconden tussen portretten per pagina
const PUBLIC_MAX_AGE = 30;              // seconden cache op de openbare routes
// /v1/chronicle: bytes events plus dagpunten samen, nieuwste sessie eerst. Minstens MAX_STORED, zodat de
// nieuwste sessie altijd past. Gemeten rekentijd: docs/veiligheid.md.
const MAX_CHRONICLE = 1024 * 1024;
// Vanaf zoveel events of dagpunten is een sessie vol: de mod (MaxEvents en MaxSeries in TrackerBehavior.cs)
// houdt er 400 en gooit de oudste weg.
const SESSION_FULL = 400;
// Ruime grenzen op alles in de snapshot dat de dienst niet zelf opbouwt: de site (ook die van een kijker via een
// deellink) rendert het, en een naam van 400.000 tekens of 8000 oorlogen hangt het tabblad op. Echte uploads
// halen 37 tekens en 60 rijen.
const MAX_TEXT = 200;
const MAX_ROWS = 500;
// Een door de beheerder geblokkeerde pagina (pages.blocked, zie docs/veiligheid.md).
const BLOCKED = 'This page has been blocked by the service owner.';
// Wat er van een pagina weg is als er alleen een blokkade overblijft. view_hash leeg: tokens en inloggen dood.
const WIPE_PAGE = `notes = '', portrait = NULL, portrait_campaign = NULL, portrait_at = NULL, share_hash = NULL,
  share_created_at = NULL, latest_session = NULL, view_hash = ''`;
// Grote blokken van de snapshot die alleen de nieuwste sessie van een pagina bewaart (zie ingest).
const HEAVY_PATHS = ['$.snapshot.relations.lords', '$.snapshot.relations.notables', '$.snapshot.relations.localNotables', '$.snapshot.world', '$.snapshot.policyInfo', '$.snapshot.party.cargo', '$.snapshot.marriage', '$.snapshot.captives',
  '$.staged'];                          // de eerste helft van de lords die nooit af kwam (ingestPart)
// De blokken die een lichte upload ("heavy": false) met opzet weglaat; de dienst houdt ze dan vast voor
// dezelfde sessie. Een deel van HEAVY_PATHS. Zelfde lijst als in withoutHeavy.
const LIGHT_PATHS = ['$.snapshot.world', '$.snapshot.policyInfo', '$.snapshot.captives', '$.snapshot.relations.lords', '$.snapshot.relations.notables'];
// SQL: heeft de kolom data minstens een van die blokken? Vijf gebonden parameters: ...LIGHT_PATHS.
const HAS_LIGHT_BLOCKS = `(${LIGHT_PATHS.map(() => 'json_type(data, ?) IS NOT NULL').join(' OR ')})`;

// Een volle stand in delen (docs/veiligheid.md, "Volle upload in delen"): de kern is een lichte upload, daarna
// komen de grote blokken in vier verzoeken, altijd in deze volgorde. Samen precies LIGHT_PATHS. Zo blijft elk
// verzoek onder de 10 ms rekentijd. De lords gaan in twee helften: de eerste wacht in data.staged tot de tweede
// er is, zodat de site nooit een halve lijst ziet.
const PART_ORDER = ['lords-a', 'lords-b', 'world-a', 'world-b'];
const PART_PATHS = {
  'lords-a': ['$.snapshot.policyInfo'],
  'lords-b': ['$.snapshot.captives'],
  'world-a': ['$.snapshot.world.trade', '$.snapshot.world.wanderers', '$.snapshot.world.towns'],
  'world-b': ['$.snapshot.relations.notables', '$.snapshot.world.kingdoms', '$.snapshot.world.clans', '$.snapshot.world.places',
    '$.snapshot.world.rules', '$.snapshot.world.workshopTypes', '$.snapshot.world.tournaments', '$.snapshot.world.issues',
    '$.snapshot.world.workshopSlots'],
};
const LORDS_PATH = '$.snapshot.relations.lords';
const PART_REFUSED = 9;                 // data.parts na een geweigerd deel: hoger dan elk deelnummer
const MAX_PART = 200 * 1024;            // bytes van de opgeschoonde blokken van één deel: een rij blijft onder de 2 MB van D1

const RE_PAGE = /^[A-HJKMNP-Z2-9]{16}$/;
const RE_SESSION = /^[0-9A-Za-z-]{8,40}$/;
const RE_SHARE = /^[A-Za-z0-9_-]{43}$/;
const RE_BASE64 = /^[A-Za-z0-9+/]+=*$/;
const RE_HASH = /^[0-9a-f]{64}$/;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(request, env);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      if (!res.headers.has('Cache-Control')) res.headers.set('Cache-Control', 'no-store');
      res.headers.set('X-Content-Type-Options', 'nosniff');
      return res;
    } catch (e) {
      const safe = { ...cors, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
      if (e instanceof HttpError) return json({ error: e.message, ...(e.code && { code: e.code }) }, e.status, { ...safe, ...e.headers });
      console.error(e && e.stack ? e.stack : e);
      return json({ error: 'interne fout' }, 500, safe);
    }
  },

  async scheduled(event, env) {
    const now = unix();
    const cutoff = now - INACTIVE_DAYS * 86400;
    await env.DB.batch([
      env.DB.prepare('DELETE FROM limits WHERE reset_at < ?').bind(now),
      env.DB.prepare('DELETE FROM sessions WHERE page_id IN (SELECT id FROM pages WHERE last_upload_at < ?)').bind(cutoff),
      // Een geblokkeerde pagina houdt haar rij (anders is de paginacode weer vrij), maar niet haar inhoud.
      env.DB.prepare('DELETE FROM pages WHERE last_upload_at < ? AND blocked = 0').bind(cutoff),
      env.DB.prepare(`UPDATE pages SET ${WIPE_PAGE} WHERE last_upload_at < ? AND blocked != 0 AND view_hash != ''`).bind(cutoff),
    ]);
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const m = request.method;

  if (path === '' || path === '/v1') return json({ service: 'bannersnort', ok: true });
  if (path === '/v1/ingest' && m === 'POST') return ingest(request, env);
  if (path === '/v1/ingest/part' && m === 'POST') return ingestPart(request, env, url);
  if (path === '/v1/login' && m === 'POST') return login(request, env);
  if (path === '/v1/portrait' && m === 'PUT') return putPortrait(request, env, url);

  // Deellink: alleen de laatste stand, zonder sessie, tijden of notities. Het token staat in het pad.
  const sh = path.match(/^\/v1\/shared\/([^/]+)\/state$/);
  if (sh) {
    if (m !== 'GET') throw new HttpError(405, 'alleen lezen');
    return shared(env, sh[1]);
  }
  if (path.startsWith('/v1/shared/')) throw new HttpError(404, 'onbekend pad');

  // Alles hieronder vereist een geldige inlogtoken van de site.
  const page = await requireToken(request, env);
  if (path === '/v1/state' && m === 'GET') return state(env, page, url.searchParams.get('campaign'));
  if (path === '/v1/sessions' && m === 'GET') return sessions(env, page);
  if (path === '/v1/session' && m === 'GET') return session(env, page, url.searchParams.get('id'));
  if (path === '/v1/chronicle' && m === 'GET') return chronicle(env, page, url.searchParams.get('campaign'));
  if (path === '/v1/share' && m === 'GET') return shareStatus(env, page);
  if (path === '/v1/share' && m === 'POST') return shareCreate(env, page);
  if (path === '/v1/share' && m === 'DELETE') return shareDelete(env, page);
  if (path === '/v1/notes' && m === 'GET') return json({ notes: page.notes });
  if (path === '/v1/notes' && m === 'PUT') return putNotes(request, env, page);
  if (path === '/v1/page' && m === 'DELETE') return deletePage(env, page);
  throw new HttpError(404, 'onbekend pad');
}

// ---------------------------------------------------------------- upload vanuit de mod

async function ingest(request, env) {
  if (env.PAUSED === '1') throw new HttpError(503, 'uploads staan tijdelijk uit', { 'Retry-After': '3600' });

  const key = bearer(request);
  if (!key || key.length < 32 || key.length > 128) throw new HttpError(401, 'geen geldige uploadsleutel');

  const body = await readJson(request, MAX_BODY, { allowGzip: true, maxGzip: MAX_GZIP });
  const pageId = body.page;
  const s = body.session;
  if (body.schema !== 1) throw new HttpError(400, 'onbekende schemaversie');
  if (typeof pageId !== 'string' || !RE_PAGE.test(pageId)) throw new HttpError(400, 'ongeldige paginacode');
  if (typeof body.viewHash !== 'string' || !RE_HASH.test(body.viewHash)) throw new HttpError(400, 'ongeldige viewHash');
  if (!s || typeof s.id !== 'string' || !RE_SESSION.test(s.id)) throw new HttpError(400, 'ongeldige sessie');
  if (!body.snapshot || typeof body.snapshot !== 'object') throw new HttpError(400, 'geen snapshot');
  if (!Array.isArray(s.events) || s.events.length > 500) throw new HttpError(400, 'ongeldige events');
  if (s.series !== undefined && (!Array.isArray(s.series) || s.series.length > 500)) throw new HttpError(400, 'ongeldige reeks');

  const now = unix();
  const uploadHash = await sha256(key);
  let page = await env.DB.prepare('SELECT id, upload_hash, last_upload_at, blocked FROM pages WHERE id = ?').bind(pageId).first();

  if (!page) {
    // Eerste upload van een nieuwe pagina: de sleutel die nu meekomt is voortaan de enige geldige.
    // Tijdelijke grens tot de Workshop-release: MAX_PAGES (geheel getal > 0) is het hoogste aantal
    // pagina's. Leeg, "0" of geen getal betekent geen grens. Geweigerd telt niet mee voor de remmen.
    const maxPages = /^[0-9]{1,9}$/.test(String(env.MAX_PAGES ?? '').trim()) ? Number(String(env.MAX_PAGES).trim()) : 0;
    if (maxPages > 0) {
      const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM pages').first();
      if (n >= maxPages) throw new HttpError(403, 'nieuwe pagina\'s staan nog dicht', {}, 'full');
    }
    const ip = await ipKey(request, env);
    await hit(env, `np:${ip}`, NEW_PAGES_PER_IP_PER_DAY, 86400, 'te veel nieuwe pagina\'s vanaf dit adres');
    await hit(env, 'np:all', NEW_PAGES_PER_DAY, 86400, 'vandaag kunnen er geen nieuwe pagina\'s meer bij');
    await env.DB.prepare(
      'INSERT INTO pages (id, upload_hash, view_hash, created_at, last_upload_at) VALUES (?, ?, ?, ?, 0)'
    ).bind(pageId, uploadHash, body.viewHash, now).run();
    page = { id: pageId, upload_hash: uploadHash, view_hash: body.viewHash, last_upload_at: 0 };
  } else if (!safeEqual(page.upload_hash, uploadHash)) {
    throw new HttpError(403, 'uploadsleutel hoort niet bij deze pagina', {}, 'key');
  }
  if (page.blocked) throw new HttpError(403, BLOCKED, {}, 'blocked');

  const wait = page.last_upload_at + MIN_UPLOAD_INTERVAL - now;
  if (wait > 0) throw new HttpError(429, 'te snel', { 'Retry-After': String(wait) });

  for (const e of s.events) {
    // Alleen de scheepsevents hebben een hullId; wat er niet in de vorm past wordt weggelaten.
    if (e && (e.type === 'shipGained' || e.type === 'shipLost') && e.hullId !== undefined && !(typeof e.hullId === 'string' && RE_ID.test(e.hullId))) delete e.hullId;
  }
  const startedAt = clampInt(s.startedAt, 0, now + 300, now);
  // Alleen precies false is licht. Elk ander geval is een volle upload.
  const light = body.heavy === false;
  const data = {
    receivedAt: now,
    mod: str(body.mod, 20),
    session: { id: s.id, campaignId: str(s.campaignId, 80), startedAt, start: s.start || {}, events: s.events, series: s.series || [] },
    snapshot: cleanSnapshot(light ? withoutHeavy(body.snapshot) : body.snapshot),
  };
  // Eerst de diepte (JSON.stringify is zelf recursief), dan de grootte zoals hij wordt opgeslagen.
  if (tooDeep(data.session, MAX_DEPTH - 1) || limitSnapshot(data.snapshot)) await refuse(env, pageId, now, 400, 'te diep geneste JSON');
  const text = JSON.stringify(data);
  if (enc.encode(text).byteLength > MAX_STORED) await refuse(env, pageId, now, 413, 'te groot om op te slaan');
  const summary = summarize(data);

  const existing = await env.DB.prepare('SELECT 1 AS found FROM sessions WHERE page_id = ? AND id = ?').bind(pageId, s.id).first();
  const stmts = [
    upsertSession(env, light, [pageId, s.id, startedAt, now, JSON.stringify(summary), text]),
    // Een ander wachtwoord (viewHash) zet de deellink uit. SQLite rekent in de SET met de oude waarden.
    env.DB.prepare(
      `UPDATE pages SET last_upload_at = ?, latest_session = ?,
         share_hash = CASE WHEN view_hash = ? THEN share_hash ELSE NULL END,
         share_created_at = CASE WHEN view_hash = ? THEN share_created_at ELSE NULL END,
         view_hash = ? WHERE id = ?`
    ).bind(now, s.id, body.viewHash, body.viewHash, body.viewHash, pageId),
  ];
  // De zware blokken blijven alleen in de nieuwste sessie van elke campagne staan. Dat gebeurt bij elke volle
  // upload, niet bij een lichte: anders verliest de campagne haar blokken voordat de nieuwe sessie ze heeft.
  // Niet alleen bij de eerste: na een half verstuurde stand in delen heeft de sessie al blokken. Alleen een rij
  // die ze nog heeft wordt herschreven (normaal de vorige sessie van die campagne: 1 geschreven rij, daarna
  // geen; wel leest elke volle upload de sessies van de pagina, hooguit 40). Zonder campaignId (nieuwe of
  // oudere sessie) geldt de campagne niet als grens.
  if (!light) stmts.push(slim(env, pageId, s.id, data.session.campaignId || null));
  if (!existing) {
    stmts.push(env.DB.prepare(
      `DELETE FROM sessions WHERE page_id = ? AND id NOT IN
         (SELECT id FROM sessions WHERE page_id = ? ORDER BY started_at DESC LIMIT ?)`
    ).bind(pageId, pageId, MAX_SESSIONS_PER_PAGE));
  }
  const [saved] = await env.DB.batch(stmts);
  // heavy: heeft de dienst nu de zware blokken van deze sessie? Zo niet, dan stuurt de mod alles.
  // parts: deze dienst neemt de grote blokken ook in delen aan (/v1/ingest/part).
  return json({ ok: true, minInterval: MIN_UPLOAD_INTERVAL, heavy: light ? !!saved.results[0].heavy : true, parts: true });
}

// Haalt de zware blokken uit de andere sessies van dezelfde campagne. Met `saved` (het laatste deel van een
// stand): alleen als dat deel zojuist is opgeslagen en de sessie nog de laatste van de pagina is.
function slim(env, pageId, sessionId, cid, saved = null) {
  const guard = saved ? `
       AND EXISTS (SELECT 1 FROM sessions s, pages p WHERE s.page_id = ? AND s.id = ? AND json_extract(s.data, '$.parts') = ?
         AND p.id = s.page_id AND p.latest_session = s.id AND p.last_upload_at = ? AND p.blocked = 0)` : '';
  return env.DB.prepare(
    `UPDATE sessions SET data = json_remove(data, ${HEAVY_PATHS.map(() => '?').join(', ')})
     WHERE page_id = ? AND id != ?
       AND (? IS NULL OR json_extract(summary, '$.campaignId') IS NULL OR json_extract(summary, '$.campaignId') = ?)
       AND (${HEAVY_PATHS.map(() => 'json_type(data, ?) IS NOT NULL').join(' OR ')})${guard}`
  ).bind(...HEAVY_PATHS, pageId, sessionId, cid, cid, ...HEAVY_PATHS, ...(saved ? [pageId, sessionId, saved.state, saved.core] : []));
}

// Een deel van de grote blokken bij de laatst geüploade sessie. Alles wat beslist staat in het adres, dus
// sleutel, blokkade en rem gaan vóór het lezen van de body. De rem kost geen schrijfactie: per geaccepteerde
// kern mag elk deel één keer, in volgorde. De stand daarvan (data.parts, "<tijd van de kern>:<aantal>") gaat
// mee in de ene rij die het deel toch al schrijft.
async function ingestPart(request, env, url) {
  if (env.PAUSED === '1') throw new HttpError(503, 'uploads staan tijdelijk uit', { 'Retry-After': '3600' });
  const key = bearer(request);
  if (!key || key.length < 32 || key.length > 128) throw new HttpError(401, 'geen geldige uploadsleutel');
  const q = url.searchParams;
  const pageId = q.get('page') || '';
  const sessionId = q.get('session') || '';
  const campaign = q.get('campaign') || '';
  const part = q.get('part') || '';
  const n = PART_ORDER.indexOf(part) + 1;
  if (!RE_PAGE.test(pageId)) throw new HttpError(400, 'ongeldige paginacode');
  if (!RE_SESSION.test(sessionId)) throw new HttpError(400, 'ongeldige sessie');
  if (campaign.length > 80) throw new HttpError(400, 'ongeldige campagne');
  if (!n) throw new HttpError(400, 'onbekend deel');

  const uploadHash = await sha256(key);
  const page = await env.DB.prepare('SELECT upload_hash, last_upload_at, latest_session, blocked FROM pages WHERE id = ?').bind(pageId).first();
  if (!page || !safeEqual(page.upload_hash, uploadHash)) throw new HttpError(403, 'uploadsleutel hoort niet bij deze pagina', {}, 'key');
  if (page.blocked) throw new HttpError(403, BLOCKED, {}, 'blocked');
  const row = page.latest_session === sessionId ? await env.DB.prepare(
    "SELECT json_extract(summary, '$.campaignId') AS cid, json_extract(data, '$.parts') AS parts FROM sessions WHERE page_id = ? AND id = ?"
  ).bind(pageId, sessionId).first() : null;
  if (!row || (row.cid || '') !== campaign) throw new HttpError(409, 'stuur eerst de upload van deze sessie');
  const [core, have] = String(row.parts || '').split(':');
  const done = Number(core) === page.last_upload_at ? Number(have) : 0;
  if (done >= n) throw new HttpError(429, 'dit deel is er al', { 'Retry-After': String(MIN_UPLOAD_INTERVAL) });
  if (done !== n - 1) throw new HttpError(409, 'stuur de delen op volgorde');

  let content;
  try {
    content = await readPart(request, part);
  } catch (e) {
    // Een geweigerde body kostte al het dure werk. Dan is deze kern op: elk volgend deel stopt bij de 429,
    // voor het lezen. Kost 1 geschreven rij, alleen als er iets mis is.
    if (e instanceof HttpError) {
      // Alleen als data.parts nog is wat hierboven gelezen werd: een late weigering sluit zo geen nieuwere kern
      // af, en van gelijktijdige weigeringen schrijft alleen de eerste.
      await env.DB.prepare("UPDATE sessions SET data = json_set(data, '$.parts', ?) WHERE page_id = ? AND id = ? AND IFNULL(json_extract(data, '$.parts'), '') = ?")
        .bind(`${page.last_upload_at}:${PART_REFUSED}`, pageId, sessionId, row.parts || '').run();
    }
    throw e;
  }
  const { set, remove, lords } = content;

  // json_set maakt geen tussenliggende objecten: die eerst, als ze er niet zijn.
  const args = [];
  const fromArgs = [];
  let from = '';
  let expr = 'data';
  if (lords !== null || set.some((v, i) => i % 2 === 0 && v.startsWith('$.snapshot.relations.'))) expr = `json_insert(${expr}, '$.snapshot.relations', json('{}'))`;
  if (set.some((v, i) => i % 2 === 0 && v.startsWith('$.snapshot.world.'))) expr = `json_insert(${expr}, '$.snapshot.world', json('{}'))`;
  if (remove.length) { expr = `json_remove(${expr}, ${remove.map(() => '?').join(', ')})`; args.push(...remove); }
  if (set.length) { expr = `json_set(${expr}, ${'?, json(?), '.repeat(set.length / 2 - 1)}?, json(?))`; args.push(...set); }
  if (part === 'lords-a') {
    // De eerste helft staat klaar; de oude lijst blijft staan tot de tweede er is.
    expr = `json_set(${expr}, '$.staged', json(?))`;
    args.push(lords ?? 'null');             // null = niet meegestuurd, iets anders dan een lege lijst
  } else if (part === 'lords-b') {
    // Twee JSON-lijsten als tekst aan elkaar. Is er in beide helften geen, dan gaat de lijst weg. De tweede
    // helft komt via FROM binnen (n.t), zodat ze maar één keer gebonden wordt: ±64 kB per keer.
    const a = "json_extract(data, '$.staged')";
    const join = `CASE WHEN ${a} IS NULL THEN n.t WHEN n.t IS NULL OR n.t = '[]' THEN ${a} WHEN ${a} = '[]' THEN n.t
      ELSE substr(${a}, 1, length(${a}) - 1) || ',' || substr(n.t, 2) END`;
    expr = `json_insert(json_remove(${expr}, '${LORDS_PATH}', '$.staged'), iif(${a} IS NULL AND n.t IS NULL, '$', '${LORDS_PATH}'), json(${join}))`;
    from = 'FROM (SELECT ? AS t) AS n';
    fromArgs.push(lords);
  }
  const state = `${page.last_upload_at}:${n}`;
  const last = n === PART_ORDER.length;
  const update = env.DB.prepare(
    `UPDATE sessions SET ${last ? 'updated_at = ?, ' : ''}data = json_set(${expr}, '$.parts', ?) ${from}
     WHERE page_id = ? AND id = ? AND IFNULL(json_extract(data, '$.parts'), '') ${n === 1 ? 'NOT LIKE' : '='} ?
       AND EXISTS (SELECT 1 FROM pages WHERE id = ? AND blocked = 0 AND latest_session = ? AND last_upload_at = ?)
     RETURNING 1 AS ok`
  ).bind(...(last ? [unix()] : []), ...args, state, ...fromArgs, pageId, sessionId,
    n === 1 ? `${page.last_upload_at}:%` : `${page.last_upload_at}:${n - 1}`, pageId, sessionId, page.last_upload_at);
  // Pas met het laatste deel is de stand compleet en verliezen de andere sessies hun zware blokken.
  const [saved] = await env.DB.batch(last
    ? [update, slim(env, pageId, sessionId, campaign || null, { state, core: page.last_upload_at })] : [update]);
  if (!saved.results.length) throw new HttpError(429, 'dit deel is er al', { 'Retry-After': String(MIN_UPLOAD_INTERVAL) });
  return json({ ok: true });
}

// De body van een deel: gelezen, opgeschoond en als tekst per pad, klaar voor D1.
async function readPart(request, part) {
  const body = await readJson(request, MAX_BODY, { allowGzip: true, maxGzip: MAX_GZIP });
  if (body.schema !== 1) throw new HttpError(400, 'onbekende schemaversie');
  if (!isObj(body.snapshot)) throw new HttpError(400, 'geen snapshot');
  // Alleen de blokken van dit deel; wat er verder in staat wordt niet eens opgeschoond.
  const paths = part.startsWith('lords') ? [...PART_PATHS[part], LORDS_PATH] : PART_PATHS[part];
  const wanted = {};
  for (const path of paths) {
    const [, , block, sub] = path.split('.');
    let v = sub ? body.snapshot[block]?.[sub] : body.snapshot[block];
    if (v === undefined) continue;
    if (path === LORDS_PATH) v = capRows(v, MAX_LORDS / 2);
    if (sub) (wanted[block] ||= {})[sub] = v; else wanted[block] = v;
  }
  const clean = cleanSnapshot(wanted);
  let size = 0;
  const textOf = (path) => {
    const [, , block, sub] = path.split('.');
    const v = sub ? clean[block]?.[sub] : clean[block];
    if (v === undefined) return null;
    const text = JSON.stringify(v);
    size += enc.encode(text).byteLength;
    return text;
  };
  // Het deel vervangt zijn blokken in hun geheel, net als een volle upload: wat ontbreekt gaat weg.
  const set = [];
  const remove = [];
  for (const path of PART_PATHS[part]) {
    const text = textOf(path);
    if (text === null) remove.push(path); else set.push(path, text);
  }
  const lords = part.startsWith('lords') ? textOf(LORDS_PATH) : null;
  if (size > MAX_PART) throw new HttpError(413, 'te groot om op te slaan');
  return { set, remove, lords };
}

// Weigeren na de rem, als het dure werk al gedaan is: de rem gaat dan toch lopen (1 geschreven rij), zodat
// herhalen binnen 25 s al bij de 429 stopt, voor het opschonen en opslaan.
async function refuse(env, pageId, now, status, message) {
  await env.DB.prepare('UPDATE pages SET last_upload_at = ? WHERE id = ?').bind(now, pageId).run();
  throw new HttpError(status, message);
}

// Alleen wat ongewijzigd doorgaat kan diep, lang of breed zijn: de sessie en de blokken van de snapshot die de
// dienst niet zelf opbouwt. CLEANED_BLOCKS overslaan scheelt het meeste werk. Kapt in de snapshot teksten en
// lijsten af (in de blokken zelf, vers uit JSON.parse); geeft true als er iets te diep zit.
function limitSnapshot(snapshot) {
  for (const k in snapshot) {
    if (CLEANED_BLOCKS.has(k)) continue;
    const v = snapshot[k];
    if (typeof v === 'string') { if (v.length > MAX_TEXT) snapshot[k] = v.slice(0, MAX_TEXT); }
    else if (limit(v, MAX_DEPTH - 2)) return true;
  }
  return false;
}

function limit(v, left) {
  if (v === null || typeof v !== 'object') return false;
  if (left === 0) return true;
  if (Array.isArray(v) && v.length > MAX_ROWS) v.length = MAX_ROWS;
  for (const k in v) {
    const c = v[k];
    if (typeof c === 'string') { if (c.length > MAX_TEXT) v[k] = c.slice(0, MAX_TEXT); }
    else if (typeof c === 'object' && limit(c, left - 1)) return true;
  }
  return false;
}

// Meer dan `left` niveaus van objecten en lijsten? Gaat zelf nooit dieper dan die grens.
function tooDeep(v, left) {
  if (v === null || typeof v !== 'object') return false;
  if (left === 0) return true;
  for (const k in v) if (typeof v[k] === 'object' && tooDeep(v[k], left - 1)) return true;
  return false;
}

// De vijf blokken van LIGHT_PATHS horen niet in een lichte upload. Komen ze toch mee, dan negeert de dienst
// ze (voor het opschonen, dus zonder rekenwerk) en houdt wat er staat: zo bevat een rij nooit meer dan de
// blokken van een volle upload plus de rest van een lichte.
function withoutHeavy(snapshot) {
  const { world, policyInfo, captives, ...rest } = snapshot;
  if (isObj(rest.relations)) {
    const { lords, notables, ...relations } = rest.relations;
    rest.relations = relations;
  }
  return rest;
}

// Sessie opslaan. Bij een lichte upload zet D1 zelf de ontbrekende blokken uit de oude rij van dezelfde
// pagina en sessie (en dezelfde campagne) terug, zodat de Worker die rij niet hoeft te lezen. json_insert
// voegt alleen toe wat er nog niet is; een blok dat de oude rij niet heeft krijgt pad '$' en doet niets.
function upsertSession(env, light, values) {
  const head = `INSERT INTO sessions (page_id, id, started_at, updated_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (page_id, id) DO UPDATE SET updated_at = excluded.updated_at, summary = excluded.summary, data = `;
  if (!light) return env.DB.prepare(`${head}excluded.data`).bind(...values);
  return env.DB.prepare(
    `${head}CASE WHEN json_extract(sessions.summary, '$.campaignId') IS json_extract(excluded.summary, '$.campaignId')
         THEN json_insert(excluded.data, ${LIGHT_PATHS.map(() => "iif(json_type(sessions.data, ?) IS NULL, '$', ?), json_extract(sessions.data, ?)").join(', ')})
         ELSE excluded.data END
       RETURNING ${HAS_LIGHT_BLOCKS} AS heavy`
  ).bind(...values, ...LIGHT_PATHS.flatMap((p) => [p, p, p]), ...LIGHT_PATHS);
}

// Portret van de hoofdheld: één per pagina, overschreven, als base64 in de rij van pages.
async function putPortrait(request, env, url) {
  if (env.PAUSED === '1') throw new HttpError(503, 'uploads staan tijdelijk uit', { 'Retry-After': '3600' });
  const key = bearer(request);
  if (!key || key.length < 32 || key.length > 128) throw new HttpError(401, 'geen geldige uploadsleutel');
  const pageId = url.searchParams.get('page') || '';
  const campaign = url.searchParams.get('campaign') || '';
  if (!RE_PAGE.test(pageId)) throw new HttpError(400, 'ongeldige paginacode');
  if (campaign.length < 1 || campaign.length > 80) throw new HttpError(400, 'ongeldige campagne');
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_PORTRAIT) throw new HttpError(413, 'portret is te groot');

  // Sleutel en rem eerst, dan pas de body lezen. Onbekende pagina en foute sleutel zijn niet te onderscheiden.
  const now = unix();
  const uploadHash = await sha256(key);
  const page = await env.DB.prepare('SELECT upload_hash, portrait_at, blocked FROM pages WHERE id = ?').bind(pageId).first();
  if (!page || !safeEqual(page.upload_hash, uploadHash)) throw new HttpError(403, 'uploadsleutel hoort niet bij deze pagina');
  if (page.blocked) throw new HttpError(403, BLOCKED);
  const wait = (page.portrait_at || 0) + PORTRAIT_INTERVAL - now;
  if (wait > 0) throw new HttpError(429, 'te snel', { 'Retry-After': String(wait) });

  const bytes = await readCapped(request, MAX_PORTRAIT);
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new HttpError(400, 'geen JPEG');

  // Eén atomaire UPDATE: twee gelijktijdige uploads kunnen de rem niet allebei passeren.
  const res = await env.DB.prepare(
    `UPDATE pages SET portrait = ?, portrait_campaign = ?, portrait_at = ?
     WHERE id = ? AND upload_hash = ? AND blocked = 0 AND (portrait_at IS NULL OR portrait_at <= ?)`
  ).bind(toBase64(bytes), campaign, now, pageId, uploadHash, now - PORTRAIT_INTERVAL).run();
  if (!res || !res.meta || res.meta.changes !== 1) {
    // Niets gewijzigd: intussen geblokkeerd, of een gelijktijdige upload was eerst. Alleen dan een extra leesactie.
    const after = await env.DB.prepare('SELECT blocked FROM pages WHERE id = ?').bind(pageId).first();
    if (after && after.blocked) throw new HttpError(403, BLOCKED);
    throw new HttpError(429, 'te snel', { 'Retry-After': String(PORTRAIT_INTERVAL) });
  }
  return json({ ok: true });
}

async function readCapped(request, max) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel(); throw new HttpError(413, 'portret is te groot'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}

function summarize(data) {
  const ev = data.session.events;
  const battles = ev.filter((e) => e && e.type === 'battle');
  const trades = ev.filter((e) => e && e.type === 'trade');
  const snap = data.snapshot;
  return {
    id: data.session.id,
    ...(data.session.campaignId ? { campaignId: data.session.campaignId } : {}),
    startedAt: data.session.startedAt,
    updatedAt: data.receivedAt,
    character: str(snap.hero && snap.hero.name, 80),
    clan: str(snap.clan && snap.clan.name, 80),
    // Alleen deze twee clanvelden: de site kiest er de look mee zonder de volledige upload te laden.
    ...(snap.clan && snap.clan.cultureId ? { cultureId: snap.clan.cultureId } : {}),
    ...(snap.clan && snap.clan.kingdomId ? { kingdomId: snap.clan.kingdomId } : {}),
    start: pickKey(data.session.start),
    end: pickKey(snap.key),
    battles: battles.length,
    won: battles.filter((b) => b.result === 'won').length,
    lost: battles.filter((b) => b.result === 'lost').length,
    trades: trades.length,
    tradeBalance: trades.reduce((sum, t) => sum + num(t.earned) - num(t.spent), 0),
    events: ev.length,
  };
}

// Optionele uiterlijkvelden in snapshot.clan. Een veld in een andere vorm wordt weggelaten, de upload niet geweigerd.
const RE_ID = /^[a-z0-9_]{1,40}$/;
const RE_COLOR = /^#[0-9a-fA-F]{6}$/;
const CLAN_COLORS = ['color', 'color2', 'kingdomColor', 'kingdomColor2', 'cultureColor', 'cultureColor2'];

const CLAN_ROLES = ['ruler', 'vassal', 'mercenary', 'none'];

// Blokken die helemaal door de dienst worden opgeschoond: alleen bekende velden blijven over.
// Geen object (of een lijst waar een lijst hoort) → het blok gaat weg, de rest van de upload blijft.
const CLEAN_BLOCKS = { finance: cleanFinance, relations: cleanRelations, world: cleanWorld, policyInfo: cleanPolicyInfo,
  prisonerHeroes: cleanPrisonerHeroes, marriage: cleanMarriage, captives: cleanCaptives, storyHeroes: cleanStoryHeroes,
  armies: cleanArmies, sieges: cleanSieges, clanParties: cleanClanParties };
// Deze blokken bouwt cleanSnapshot veld voor veld op (ook warStatus), dus hun diepte staat vast.
const CLEANED_BLOCKS = new Set([...Object.keys(CLEAN_BLOCKS), 'warStatus']);

function cleanSnapshot(snap) {
  const fleet = cleanFleet(snap.fleet);
  snap = fleet !== snap.fleet ? { ...snap, fleet } : { ...snap };
  for (const [f, clean] of Object.entries(CLEAN_BLOCKS)) {
    if (snap[f] === undefined) continue;
    const v = clean(snap[f]);
    if (v === undefined) delete snap[f]; else snap[f] = v;
  }
  if (isObj(snap.kingdom)) {
    const k = { ...snap.kingdom };
    if (k.playerInfluence !== undefined && !finite(k.playerInfluence)) delete k.playerInfluence;
    if (finite(k.policyProposalCost)) k.policyProposalCost = Math.round(k.policyProposalCost);
    else delete k.policyProposalCost;
    snap.kingdom = k;
  }
  if (snap.party !== undefined) snap.party = cleanParty(snap.party);
  if (snap.fiefs !== undefined) snap.fiefs = cleanFiefs(snap.fiefs);
  if (Array.isArray(snap.quests)) for (const q of snap.quests) if (isObj(q)) dropOutside(q, QUEST_RANGES);
  // Deze lijsten blijven verder zoals ze kwamen; de grens staat er tegen rekentijd op foute rijen.
  if (snap.members !== undefined) snap.members = capRows(snap.members, MAX_MEMBERS);
  if (snap.caravans !== undefined) snap.caravans = capRows(snap.caravans, MAX_CARAVANS);
  if (snap.workshops !== undefined) snap.workshops = capRows(snap.workshops, MAX_OWN_WORKSHOPS);
  dropBadCounts(snap.members, ['unspentFocus', 'unspentAttributes', 'unspentPerks']);
  dropBadCounts(snap.caravans, ['wage']);
  dropBadFields(snap.workshops, F_OWN_WORKSHOP);
  if (snap.warStatus !== undefined) {
    const ws = cleanWarStatus(snap.warStatus);
    if (ws === undefined) delete snap.warStatus; else snap.warStatus = ws;
  }
  if (isObj(snap.hero) && snap.hero.traits !== undefined) {
    const traits = cleanTraits(snap.hero.traits);
    snap.hero = { ...snap.hero };
    if (traits) snap.hero.traits = traits; else delete snap.hero.traits;
  }
  if (!isObj(snap.clan)) return snap;
  const clan = { ...snap.clan };
  if (typeof clan.cultureId !== 'string' || !RE_ID.test(clan.cultureId)) delete clan.cultureId;
  if (clan.kingdomId !== null && (typeof clan.kingdomId !== 'string' || !RE_ID.test(clan.kingdomId))) delete clan.kingdomId;
  for (const f of CLAN_COLORS) {
    if (typeof clan[f] === 'string' && RE_COLOR.test(clan[f])) clan[f] = clan[f].toLowerCase();
    else delete clan[f];
  }
  if (!CLAN_ROLES.includes(clan.role)) delete clan.role;
  return { ...snap, clan };
}

// Getallen die een speler letterlijk te zien krijgt en waar het spel een uiterste (int.MinValue, int.MaxValue,
// CampaignTime.Never) kan geven: buiten het bereik valt het veld weg. Ruim genomen; 10.000 speldagen is ruim
// 100 speljaren. Iets anders dan een getal blijft staan: de site toont dat niet als getal.
const MAX_GAME_DAYS = 10000;
const FOOD_RANGES = { food: [0, 1e6], foodChange: [-1e5, 1e5] };
const PARTY_RANGES = { ...FOOD_RANGES, foodDays: [0, 100000] };   // een kleine party kan ver boven 1000 dagen komen
const QUEST_RANGES = { daysLeft: [-1, MAX_GAME_DAYS] };      // net verlopen mag nog
const WAR_RANGES = { days: [0, MAX_GAME_DAYS], peaceDays: [0, MAX_GAME_DAYS], tributeDaysLeft: [0, MAX_GAME_DAYS],
  tributeTheyPay: [0, 1e7], tributeWePay: [0, 1e7] };

function dropOutside(row, ranges) {
  for (const f in ranges) {
    const v = row[f];
    if (typeof v === 'number' && !(v >= ranges[f][0] && v <= ranges[f][1])) delete row[f];
  }
}

// Het blok party blijft zoals het kwam (oude velden als roster blijven werken); alleen de velden voor de
// handelsroute worden gecontroleerd. Een veld dat niet past valt weg.
const MAX_CARGO = 40;
const MAX_UPGRADES = 4;
const roundTo = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

function cleanParty(p) {
  if (!isObj(p)) return undefined;
  const out = { ...p };
  // Bij honger geeft het spel kleine negatieve waarden: 0, anders verdwijnt het voedselalarm op de site.
  for (const f of ['food', 'foodDays']) if (typeof out[f] === 'number' && out[f] >= -1000 && out[f] < 0) out[f] = 0;
  dropOutside(out, PARTY_RANGES);
  if (finite(out.capacity) && out.capacity >= 0) out.capacity = Math.round(out.capacity); else delete out.capacity;
  if (finite(out.weight) && out.weight >= 0) out.weight = roundTo(out.weight, 1); else delete out.weight;
  for (const f of ['x', 'y']) {
    if (isCoord(out[f])) out[f] = roundTo(out[f], 1); else delete out[f];
  }
  if (Array.isArray(out.cargo)) {
    out.cargo = out.cargo.slice(0, MAX_CARGO).filter(isObj).map((c) => {
      if (typeof c.item !== 'string' || !RE_ID.test(c.item)) return undefined;
      if (!Number.isInteger(c.count) || c.count < 1 || c.count > 100000) return undefined;
      const row = { item: c.item, name: str(c.name, 80), count: c.count };
      if (finite(c.weight) && c.weight >= 0) row.weight = roundTo(c.weight, 2);
      return row;
    }).filter(Boolean);
  } else delete out.cargo;
  if (Array.isArray(out.roster)) cleanUpgrades(out.roster);
  return out;
}

// Upgrades per regel van de party (mod 0.10.0): hooguit 4, alleen bekende velden. Zit in elke upload, dus in de
// rij zelf (vers uit JSON.parse) en zonder kopie: met pickList kostte dit koud 1,5 ms bij 120 regels.
function cleanUpgrades(roster) {
  const n = Math.min(roster.length, MAX_ROWS);
  for (let i = 0; i < n; i++) {
    const row = roster[i];
    if (!row || row.upgrades === undefined) continue;
    if (!Array.isArray(row.upgrades)) { delete row.upgrades; continue; }
    if (row.upgrades.length > MAX_UPGRADES) row.upgrades.length = MAX_UPGRADES;
    let bad = false;
    for (const u of row.upgrades) {
      if (!isObj(u)) { bad = true; continue; }
      for (const f in u) {
        const v = u[f];
        if (f === 'ready' || f === 'gold' || f === 'itemHave') { if (!isCount(v)) delete u[f]; }
        else if (f === 'name' || f === 'item' || f === 'perk') {
          if (typeof v !== 'string') delete u[f]; else if (v.length > 80) u[f] = v.slice(0, 80);
        } else if (f !== 'perkMissing' || typeof v !== 'boolean') delete u[f];
      }
    }
    if (bad) row.upgrades = row.upgrades.filter(isObj);
  }
}

// Ruime grenzen (vanilla blijft ver onder de 100 leden, 10 karavanen en werkplaatsen en 4 dorpen per fief),
// zodat ook een grote clan met mods er niet tegenaan loopt. Wat erboven komt valt weg.
const MAX_MEMBERS = 500;
const MAX_CARAVANS = 200;
const MAX_OWN_WORKSHOPS = 200;
const MAX_VILLAGES = 20;            // per fief
const capRows = (list, max) => (Array.isArray(list) && list.length > max ? list.slice(0, max) : list);

// Fiefs blijven zoals ze kwamen (oude velden blijven werken); gecontroleerd worden alleen "explain" (vijf
// bekende onderdelen, elk hooguit 20 regels { name, value } met value op 2 decimalen) en de bedragen van
// mod 0.9.0: garrisonWage, income en villages[].income.
const MAX_EXPLAIN_LINES = 20;
const EXPLAIN_KEYS = ['loyalty', 'security', 'food', 'prosperity', 'militia'];

const MAX_FIEFS = 100;

function cleanFiefs(list) {
  if (!Array.isArray(list)) return list;
  return list.slice(0, MAX_FIEFS).map((f) => {
    if (!isObj(f)) return f;
    cleanFiefMoney(f);
    dropOutside(f, FOOD_RANGES);
    if (f.explain === undefined) return f;
    const out = { ...f };
    const ex = cleanExplain(f.explain);
    if (ex) out.explain = ex; else delete out.explain;
    return out;
  });
}

// Rijen die verder blijven zoals ze kwamen (members, caravans): alleen deze velden moeten een geheel getal >= 0
// zijn, anders gaan ze weg. Past in de rij zelf aan (vers uit JSON.parse): kost bij goede invoer geen kopie.
function dropBadCounts(rows, fields) {
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!isObj(row)) continue;
    for (const f of fields) if (row[f] !== undefined && !isCount(row[f])) delete row[f];
  }
}

// Zelfde aanpak, met de vormregels van pick: alleen de velden uit `fields` worden gecontroleerd.
function dropBadFields(rows, fields) {
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!isObj(row)) continue;
    const ok = pick(row, fields);
    for (const f in fields) if (row[f] !== undefined && ok[f] === undefined) delete row[f];
  }
}

// Ook in de rij zelf. income: alleen de drie bekende bedragen; blijft er geen over, dan valt het veld weg.
function cleanFiefMoney(f) {
  if (f.garrisonWage !== undefined && !isCount(f.garrisonWage)) delete f.garrisonWage;
  if (f.income !== undefined) {
    const income = pick(f.income, F_FIEF_INCOME);
    if (income && Object.keys(income).length) f.income = income; else delete f.income;
  }
  if (!Array.isArray(f.villages)) return;
  f.villages = capRows(f.villages, MAX_VILLAGES);
  for (const v of f.villages) if (isObj(v) && v.income !== undefined && !Number.isSafeInteger(v.income)) delete v.income;
}

function cleanExplain(ex) {
  if (!isObj(ex)) return undefined;
  const out = {};
  for (const k of EXPLAIN_KEYS) {
    if (!Array.isArray(ex[k])) continue;
    const lines = ex[k].slice(0, MAX_EXPLAIN_LINES)
      .filter((l) => isObj(l) && finite(l.value) && typeof l.name === 'string' && l.name !== '')
      .map((l) => ({ name: str(l.name, 80), value: roundTo(l.value, 2) }));
    if (lines.length) out[k] = lines;
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanFleet(fleet) {
  if (!fleet || typeof fleet !== 'object' || !Array.isArray(fleet.ships)) return fleet;
  const ships = fleet.ships.map((sh) => {
    if (!sh || typeof sh !== 'object') return sh;
    const out = { ...sh };
    for (const f of ['hullId', 'class']) {
      if (out[f] !== undefined && !(typeof out[f] === 'string' && RE_ID.test(out[f]))) delete out[f];
    }
    return out;
  });
  return { ...fleet, ships };
}

// Dagelijkse geldstroom uit snapshot.finance. Alleen bekende velden, getallen afgerond, hooguit 40 regels.
const MAX_FINANCE_LINES = 40;
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

function cleanFinance(fin) {
  if (!fin || typeof fin !== 'object' || Array.isArray(fin)) return undefined;
  const out = {};
  for (const f of ['dailyChange', 'income', 'expenses']) {
    if (finite(fin[f])) out[f] = Math.round(fin[f]);
  }
  if (Array.isArray(fin.lines)) {
    out.lines = fin.lines.slice(0, MAX_FINANCE_LINES)
      .filter((l) => l && typeof l === 'object' && !Array.isArray(l) && finite(l.value))
      .map((l) => ({ name: str(l.name, 80), value: Math.round(l.value) }));
  }
  return out;
}

// Relaties, wereld en beleid. Vormregels per veld: een getal is de maximale tekstlengte, ID moet
// RE_ID halen, NUM een eindig getal zijn, BOOL true of false. Een veld dat niet past, valt weg; de
// site leest een ontbrekend ja/nee-veld als false en een ander ontbrekend veld als null.
const ID = 'id';
const NUM = 'num';
const BOOL = 'bool';
const TRAITS = 'traits';
const NN = 'nonneg';        // eindig getal >= 0
const COORD = 'coord';      // kaartcoordinaat: |v| <= MAX_COORD
const MAX_COORD = 100000;
const isCoord = (v) => finite(v) && Math.abs(v) <= MAX_COORD;
const INT10 = 'int10';      // geheel getal van 0 tot en met 10
const RECRUITS = 'recruits';
const RATIO = 'ratio';      // getal van 0 tot en met 1
const INT = 'int';          // geheel getal (veilig)
const NNINT = 'nnint';      // geheel getal >= 0
const intRange = (lo, hi) => ({ lo, hi });   // geheel getal van lo tot en met hi
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

function pick(o, fields) {
  if (!isObj(o)) return undefined;
  const out = {};
  // for-in en niet Object.entries: die maakt per regel een lijst paren, koud ruim een derde van het opschonen.
  for (const f in fields) {
    const v = o[f];
    const t = fields[f];
    if (t === BOOL) { if (typeof v === 'boolean') out[f] = v; }
    else if (t === NUM) { if (finite(v)) out[f] = v; }
    else if (t === ID) { if (typeof v === 'string' && RE_ID.test(v)) out[f] = v; }
    else if (t === TRAITS) { const c = cleanTraits(v); if (c) out[f] = c; }
    else if (t === NN) { if (finite(v) && v >= 0) out[f] = v; }
    else if (t === COORD) { if (isCoord(v)) out[f] = v; }
    else if (t === INT10) { if (Number.isInteger(v) && v >= 0 && v <= 10) out[f] = v; }
    else if (t === RECRUITS) { const c = cleanRecruits(v); if (c) out[f] = c; }
    else if (t === RATIO) { if (finite(v) && v >= 0 && v <= 1) out[f] = v; }
    else if (t === INT) { if (Number.isSafeInteger(v)) out[f] = v; }
    else if (t === NNINT) { if (isCount(v)) out[f] = v; }
    else if (Array.isArray(t)) { if (t.includes(v)) out[f] = v; }   // vaste waarden (enum)
    else if (typeof t === 'object') { if (Number.isInteger(v) && v >= t.lo && v <= t.hi) out[f] = v; }
    else if (typeof v === 'string') out[f] = v.slice(0, t);
  }
  return out;
}

// Karaktertrekken van een lord of de held: alleen deze vijf sleutels, elk een geheel getal van -3 tot 3.
const TRAIT_KEYS = ['honor', 'mercy', 'valor', 'generosity', 'calculating'];
function cleanTraits(t) {
  if (!isObj(t)) return undefined;
  const out = {};
  for (const k of TRAIT_KEYS) {
    const v = t[k];
    if (Number.isInteger(v) && v >= -3 && v <= 3) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

// Rekruten bij een notable: hooguit 6 { name, tier, index }; een lege uitkomst laat het veld weg.
const MAX_RECRUITS = 6;
const F_RECRUIT = { name: 80, tier: INT10, index: INT10 };
function cleanRecruits(arr) {
  if (!Array.isArray(arr)) return undefined;
  const out = arr.slice(0, MAX_RECRUITS).map((r) => pick(r, F_RECRUIT)).filter((r) => r && Object.keys(r).length);
  return out.length ? out : undefined;
}

// Eerst afkappen, dan opschonen: een te lange lijst kost zo niet meer werk dan de grens.
const pickList = (arr, max, fields) => (Array.isArray(arr) ? arr.slice(0, max).map((x) => pick(x, fields)).filter(Boolean) : undefined);
const idList = (arr, max) => (Array.isArray(arr) ? arr.slice(0, max).filter((x) => typeof x === 'string' && RE_ID.test(x)) : undefined);

const MAX_LORDS = 600;
const MAX_NOTABLES = 200;
const MAX_LOCAL_NOTABLES = 40;
const MAX_TOP = 10;           // friends en enemies
const MAX_KINGDOMS = 50;
const MAX_WORLD_CLANS = 200;
const MAX_POLICIES = 100;

const F_TOP = { name: 80, faction: 80, value: NUM };
const F_LORD = { name: 80, clan: 80, clanId: ID, kingdom: 80, kingdomId: ID, relation: NUM, relationWithRuler: NUM,
  isClanLeader: BOOL, atWarWithYou: BOOL, isRuler: BOOL, isPrisoner: BOOL, isMercenary: BOOL, clanTier: NUM, traits: TRAITS, age: intRange(0, 150),
  // Laatst bekende plek van de heer: hooguit 80 tekens + ~15 bytes sleutel = ~95 B per heer, bij 600 heren ~57 kB per upload
  // (binnen MAX_RAW, zelfde rij: geen extra geschreven rijen).
  settlement: 80 };
const F_NOTABLE = { name: 80, settlement: 80, relation: NUM, power: NUM, occupation: 80, recruits: RECRUITS, canRecruit: INT10 };
const F_KINGDOM = { name: 80, id: ID, rulerName: 80, rulingClan: 80, strength: NUM, fiefs: NUM, clans: NUM };
const F_WORLD_CLAN = { name: 80, id: ID, kingdomId: ID, tier: NUM, strength: NUM, fiefs: NUM, leader: 80,
  leaderRelation: NUM, leaderRelationWithRuler: NUM, isMercenary: BOOL, isMinorFaction: BOOL, isPlayer: BOOL,
  // Laatst bekende plek van de clanleider. Grootte: hooguit 80 tekens + ~35 bytes sleutels/bool = ~130 B per clan,
  // bij 200 clans ~26 kB per upload (binnen MAX_RAW van 512 kB, zelfde rij: geen extra geschreven rijen).
  // Mag de clanleider van koninkrijk wisselen: +~25 B per clan (200 clans: 5 kB).
  leaderSettlement: 80, leaderIsPrisoner: BOOL, leaderCanDefect: BOOL,
  // Prijs om over te stappen in denar (mod 0.10.2): ~28 B per clan (200 clans: 6 kB).
  leaderJoinPrice: intRange(0, 2147483647),
  // Leider al ontmoet, zetel en kaartpositie (mod 0.7.0): tot ~140 B per clan, met een zetel van 80 ASCII-tekens,
  // bij 200 clans ~28 kB (binnen MAX_RAW, zelfde rij: geen extra geschreven rijen).
  leaderMet: BOOL, seat: 80, x: COORD, y: COORD };
const F_POLICY = { id: ID, name: 80, secondaryEffects: 600, active: BOOL,
  authoritarianWeight: NUM, oligarchicWeight: NUM, egalitarianWeight: NUM };

// Zet alleen de velden die een waarde hebben: een ontbrekend deel blijft ontbreken.
function defined(obj) {
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  return obj;
}

function cleanRelations(rel) {
  if (!isObj(rel)) return undefined;
  return defined({
    friends: pickList(rel.friends, MAX_TOP, F_TOP),
    enemies: pickList(rel.enemies, MAX_TOP, F_TOP),
    lords: pickList(rel.lords, MAX_LORDS, F_LORD),
    limits: pick(rel.limits, { friendAbove: NUM, enemyBelow: NUM }),
    counts: pick(rel.counts, { friends: NUM, neutral: NUM, enemies: NUM }),
    notables: pickList(rel.notables, MAX_NOTABLES, F_NOTABLE),
    localNotables: pickList(rel.localNotables, MAX_LOCAL_NOTABLES, F_NOTABLE),
  });
}

// Wanderers die nog niet geworven zijn. Skill-id's zijn SkillObject.StringId's met hoofdletters.
const MAX_WANDERERS = 60;
const MAX_WANDERER_SKILLS = 8;
const RE_SKILL_ID = /^[A-Za-z0-9_]{1,40}$/;
const F_WANDERER = { name: 80, cultureId: ID, culture: 80, level: NUM, age: NUM, settlement: 80, price: NUM };

function cleanWanderers(arr) {
  if (!Array.isArray(arr)) return undefined;
  return arr.slice(0, MAX_WANDERERS).filter(isObj).map((x) => {
    const out = pick(x, F_WANDERER);
    if (out.price !== undefined) out.price = Math.round(out.price);
    if (Array.isArray(x.skills)) {
      out.skills = x.skills.slice(0, MAX_WANDERER_SKILLS)
        .filter((s) => isObj(s) && typeof s.id === 'string' && RE_SKILL_ID.test(s.id) && finite(s.value))
        .map((s) => ({ id: s.id, name: str(s.name, 80), value: s.value }));
    }
    return out;
  });
}

// Handelsprijzen per stad. Hooguit 60 items, 60 steden en 40 goederen per stad; prijzen afgerond.
const MAX_TRADE_ITEMS = 60;
const MAX_TRADE_TOWNS = 60;
const MAX_TRADE_GOODS = 40;

function cleanTrade(t) {
  if (!isObj(t)) return undefined;
  const items = pickList(t.items, MAX_TRADE_ITEMS, { id: ID, name: 80, weight: NUM })?.filter((i) => i.id).map((i) => {
    if (i.weight !== undefined) { if (i.weight >= 0) i.weight = roundTo(i.weight, 2); else delete i.weight; }
    return i;
  });
  const towns = Array.isArray(t.towns) ? t.towns.slice(0, MAX_TRADE_TOWNS).filter(isObj).map((x) => {
    const town = pick(x, { id: ID, name: 80, x: COORD, y: COORD, hostile: BOOL });
    if (!town.id) return undefined;
    for (const f of ['x', 'y']) if (town[f] !== undefined) town[f] = roundTo(town[f], 1);
    if (Array.isArray(x.goods)) {
      town.goods = x.goods.slice(0, MAX_TRADE_GOODS).filter(isObj).map((g) => {
        if (typeof g.item !== 'string' || !RE_ID.test(g.item)) return undefined;
        const out = { item: g.item };
        if (finite(g.buy)) out.buy = Math.round(g.buy);
        if (finite(g.sell)) out.sell = Math.round(g.sell);
        if (finite(g.until)) out.until = g.until;
        return out;
      }).filter(Boolean);
    }
    return town;
  }).filter(Boolean) : undefined;
  return defined({ items, towns });
}

// Kaartpositie op 1 decimaal, zoals bij world.trade.towns.
function cleanWorldClans(list) {
  return pickList(list, MAX_WORLD_CLANS, F_WORLD_CLAN)?.map((c) => {
    for (const f of ['x', 'y']) if (c[f] !== undefined) c[f] = roundTo(c[f], 1);
    return c;
  });
}

// Plekken voor de kaart (world.places): hooguit 250. Zonder id, naam, type of geldige x en y valt een plek weg.
// Grootte per upload: ~130 B per plek met gewone namen (250: ~32 kB); in het slechtste geval (ASCII, alle
// teksten op lengte) ~330 B, samen ~80 kB. Blijft binnen MAX_RAW, zelfde rij: geen extra geschreven rijen.
const MAX_PLACES = 250;
const F_PLACE = { id: ID, name: 80, type: ['town', 'castle'], x: COORD, y: COORD, kingdomId: ID, clan: 80, mine: [true] };

function cleanPlaces(list) {
  return pickList(list, MAX_PLACES, F_PLACE)?.map((p) => {
    for (const f of ['x', 'y']) if (p[f] !== undefined) p[f] = roundTo(p[f], 1);
    return p;
  }).filter((p) => p.id && p.name && p.type && p.x !== undefined && p.y !== undefined);
}

function cleanWorld(w) {
  if (!isObj(w)) return undefined;
  const kingdoms = Array.isArray(w.kingdoms)
    ? w.kingdoms.slice(0, MAX_KINGDOMS).filter(isObj).map((k) => defined({ ...pick(k, F_KINGDOM), wars: idList(k.wars, MAX_KINGDOMS) }))
    : undefined;
  return defined({
    kingdoms,
    clans: cleanWorldClans(w.clans),
    places: cleanPlaces(w.places),
    rules: pick(w.rules, { kingdomMinTier: NUM, kingdomMinFiefs: NUM, kingdomMinTroops: NUM }),
    wanderers: cleanWanderers(w.wanderers),
    workshopTypes: cleanWorkshopTypes(w.workshopTypes),
    trade: cleanTrade(w.trade),
    tournaments: pickList(w.tournaments, MAX_TOURNAMENTS, F_TOURNAMENT),
    issues: pickList(w.issues, MAX_ISSUES, F_ISSUE),
    towns: cleanTowns(w.towns),
    workshopSlots: pick(w.workshopSlots, { owned: intRange(0, 50), max: intRange(0, 50) }),
  });
}

// Werkplaatsen (mod 0.9.1). F_OWN_WORKSHOP: de nieuwe velden van een eigen werkplaats (snapshot.workshops[]).
const F_OWN_WORKSHOP = { typeId: ID, initialCapital: NNINT, lowLimit: NNINT, expense: NNINT, idleDays: NN,
  toWarehouse: RATIO, rebellious: BOOL, inputsInMarket: BOOL, inputsFromWarehouse: BOOL };

// world.workshopTypes: waaruit de speler kan kiezen. Grootte met gewone namen: ~4 kB bij de 11 soorten van het
// spel. Zit in world, dus alleen in volle uploads en in de nieuwste sessie van elke campagne.
const MAX_WORKSHOP_TYPES = 30;
const MAX_WORKSHOP_LINES = 20;
const MAX_LINE_GOODS = 6;
const MAX_GOOD_ITEMS = 8;

function cleanWorkshopTypes(list) {
  if (!Array.isArray(list)) return undefined;
  return list.slice(0, MAX_WORKSHOP_TYPES).filter(isObj).map((t) => {
    const out = pick(t, { id: ID, name: 80, cost: NNINT });
    if (!out.id) return undefined;
    if (Array.isArray(t.lines)) out.lines = t.lines.slice(0, MAX_WORKSHOP_LINES).map(cleanLine).filter(Boolean);
    return out;
  }).filter(Boolean);
}

// Een productielijn gaat er in zijn geheel in of niet: met een ontbrekende grondstof of opbrengst klopt de marge
// niet. Dus ook geen lijn afkappen die te veel goederen heeft.
function cleanLine(line) {
  if (!isObj(line) || !finite(line.speed) || line.speed < 0) return undefined;
  const inputs = cleanGoods(line.inputs);
  const outputs = cleanGoods(line.outputs);
  return inputs && outputs ? { speed: line.speed, inputs, outputs } : undefined;
}

function cleanGoods(list) {
  if (!Array.isArray(list) || list.length > MAX_LINE_GOODS) return undefined;
  const out = [];
  for (const g of list) {
    const good = pick(g, { category: ID, name: 80, count: NNINT });
    if (!good || good.category === undefined || good.count === undefined) return undefined;
    const items = idList(g.items, MAX_GOOD_ITEMS);
    if (items && items.length) good.items = items;
    out.push(good);
  }
  return out;
}

// Legers, belegeringen en de andere parties van de clan (mod 0.9.0). Een lege lijst blijft leeg ("geen legers").
// Staan in elke upload, licht of vol, en horen dus niet in LIGHT_PATHS of HEAVY_PATHS.
const MAX_ARMIES = 20;
const MAX_SIEGES = 20;
const MAX_CLAN_PARTIES = 40;
const F_ARMY = { name: 80, leader: 80, mine: BOOL, parties: NNINT, men: NNINT, objective: 200, target: 80, targetId: ID,
  x: COORD, y: COORD, near: 80 };
const F_SIEGE = { settlement: 80, settlementId: ID, attacking: BOOL, mine: BOOL, by: 80, byFaction: 80, byFactionId: ID };
const F_CLAN_PARTY = { name: 80, leader: 80, troops: NNINT, wage: NNINT };
const F_FIEF_INCOME = { tax: INT, tariffs: INT, projects: INT };
function cleanArmies(list) { return pickList(list, MAX_ARMIES, F_ARMY); }
function cleanSieges(list) { return pickList(list, MAX_SIEGES, F_SIEGE); }
function cleanClanParties(list) { return pickList(list, MAX_CLAN_PARTIES, F_CLAN_PARTY); }

// Huwelijk (snapshot.marriage): { married, spouse, candidates: hooguit 40 }. Zonder geldig object valt het blok weg.
const MAX_MARRIAGE_CANDIDATES = 40;
const F_CANDIDATE = { name: 80, clan: 80, clanId: ID, kingdomId: ID, age: intRange(0, 150), relation: intRange(-100, 100),
  clanTier: INT10, traits: TRAITS };
function cleanMarriage(m) {
  if (!isObj(m)) return undefined;
  return defined({ ...pick(m, { married: BOOL, spouse: 80 }), candidates: pickList(m.candidates, MAX_MARRIAGE_CANDIDATES, F_CANDIDATE) });
}

// Gevangen lords (snapshot.captives): hooguit 60. Losgeld een geheel getal >= 0.
const MAX_CAPTIVES = 60;
const F_CAPTIVE = { name: 80, clan: 80, clanId: ID, kingdomId: ID, heldBy: 80, heldByFaction: 80, heldByFactionId: ID,
  inSettlement: BOOL, ownClan: BOOL, heldByYou: BOOL, ransom: NNINT };
function cleanCaptives(list) {
  return pickList(list, MAX_CAPTIVES, F_CAPTIVE);
}

// Gevangen helden in je eigen party (snapshot.prisonerHeroes): hooguit 40, alleen deze velden.
const MAX_PRISONER_HEROES = 40;
function cleanPrisonerHeroes(list) {
  return pickList(list, MAX_PRISONER_HEROES, { name: 80, faction: 80, ransom: NNINT });
}

// Verhaalhelden (snapshot.storyHeroes): hooguit 4 (de mod stuurt er 2), role is een van twee vaste waarden.
// Een ander role laat alleen dat veld wegvallen. Klein (~120 B per held), dus niet in HEAVY_PATHS.
const MAX_STORY_HEROES = 4;
const F_STORY_HERO = { role: ['imperial', 'antiImperial'], name: 80, settlement: 80, isPrisoner: BOOL, isDead: BOOL };
function cleanStoryHeroes(list) {
  return pickList(list, MAX_STORY_HEROES, F_STORY_HERO);
}

// Wereldblokken tournaments, issues, towns en workshopSlots (zie cleanWorld).
const MAX_TOURNAMENTS = 30;
const MAX_ISSUES = 60;
const MAX_TOWNS = 60;
const MAX_TOWN_VILLAGES = 12;
const MAX_TOWN_WORKSHOPS = 8;
const F_TOURNAMENT = { town: 80, townId: ID, prize: 80, prizeValue: NNINT, hostile: BOOL };
const F_ISSUE = { title: 80, giver: 80, settlement: 80, settlementId: ID, relation: INT, isLord: BOOL };
const F_VILLAGE = { name: 80, produces: 80 };
const F_WORKSHOP = { type: 80, owner: 80, forSale: BOOL, price: NNINT, mine: BOOL };
function cleanTowns(list) {
  if (!Array.isArray(list)) return undefined;
  return list.slice(0, MAX_TOWNS).filter(isObj).map((x) => defined({
    ...pick(x, { town: 80, townId: ID }),
    villages: pickList(x.villages, MAX_TOWN_VILLAGES, F_VILLAGE),
    workshops: pickList(x.workshops, MAX_TOWN_WORKSHOPS, F_WORKSHOP),
  }));
}

function cleanPolicyInfo(list) {
  return pickList(list, MAX_POLICIES, F_POLICY);
}

// Oorlogsstand per rijk (snapshot.warStatus): hooguit 20, alleen bekende velden, getallen eindig en >= 0.
// Dagen op 1 decimaal, de rest hele getallen. Staat hier (na ID, NN en BOOL) omdat F_WAR ze bij het laden gebruikt.
const MAX_WAR_STATUS = 20;
const F_WAR = { id: ID, name: 80, atWar: BOOL, days: NN, ourLosses: NN, theirLosses: NN, ourShipLosses: NN, theirShipLosses: NN,
  ourSieges: NN, theirSieges: NN, ourTownSieges: NN, theirTownSieges: NN, peaceDays: NN, tributeTheyPay: NN, tributeWePay: NN, tributeDaysLeft: NN };
const WAR_DECIMAL_FIELDS = ['days', 'peaceDays'];

function cleanWarStatus(list) {
  if (!Array.isArray(list)) return undefined;
  return list.slice(0, MAX_WAR_STATUS).filter(isObj).map((x) => {
    const out = pick(x, F_WAR);
    dropOutside(out, WAR_RANGES);
    for (const f of Object.keys(F_WAR)) {
      if (out[f] !== undefined && F_WAR[f] === NN) out[f] = WAR_DECIMAL_FIELDS.includes(f) ? roundTo(out[f], 1) : Math.round(out[f]);
    }
    return out;
  });
}

function pickKey(k) {
  const out = {};
  if (!k || typeof k !== 'object') return out;
  for (const f of ['day', 'gold', 'level', 'renown', 'influence', 'tier', 'fiefs', 'troops', 'wounded', 'prisoners',
    'wage', 'food', 'morale', 'prosperity', 'netWorth', 'workshopIncome', 'caravanGold', 'bank']) {
    if (typeof k[f] === 'number' && Number.isFinite(k[f])) out[f] = k[f];
  }
  if (typeof k.date === 'string') out.date = k.date.slice(0, 60);
  return out;
}

// ---------------------------------------------------------------- inloggen op de site

async function login(request, env) {
  const body = await readJson(request, 2048);
  const pageId = typeof body.page === 'string' ? body.page.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!RE_PAGE.test(pageId) || password.length < 1 || password.length > 200) throw new HttpError(400, 'vul paginacode en wachtwoord in');

  const now = unix();
  const ip = await ipKey(request, env);
  const kIp = `lf:${pageId}:${ip}`;
  const kPage = `lf:${pageId}`;
  await assertBelow(env, kIp, LOGIN_FAILS_PER_IP);
  await assertBelow(env, kPage, LOGIN_FAILS_PER_PAGE);

  const page = await env.DB.prepare('SELECT id, view_hash, blocked FROM pages WHERE id = ?').bind(pageId).first();
  const given = await sha256(`bannersnort:${pageId}:${password}`);
  // Ook zonder pagina een vergelijking doen, zodat het antwoord niet verraadt of de code bestaat.
  const ok = safeEqual(page ? page.view_hash : '0'.repeat(64), given) && !!page;
  if (!ok) {
    // De paginacode is openbaar: een verzonnen code mag geen schrijfacties kosten.
    if (page) {
      await bump(env, kIp, 900);
      await bump(env, kPage, 3600);
    }
    throw new HttpError(401, 'paginacode of wachtwoord klopt niet');
  }
  // Pas na het wachtwoord: wie raadt, hoort niet dat een pagina geblokkeerd is.
  if (page.blocked) throw new HttpError(403, BLOCKED);
  const exp = now + TOKEN_TTL;
  const token = await signToken(env, pageId, exp, page.view_hash);
  return json({ token, exp });
}

async function signToken(env, pageId, exp, viewHash) {
  // Het wachtwoord zit (via de hash) in de handtekening: wijzig je het, dan vervallen alle oude tokens.
  const sig = await hmac(env.TOKEN_SECRET, `${pageId}.${exp}.${viewHash}`);
  return `${pageId}.${exp}.${sig}`;
}

async function requireToken(request, env) {
  if (!env.TOKEN_SECRET || env.TOKEN_SECRET.length < 32) throw new HttpError(500, 'dienst is niet goed ingesteld');
  const token = bearer(request) || '';
  const parts = token.split('.');
  if (parts.length !== 3 || !RE_PAGE.test(parts[0]) || !/^\d{1,12}$/.test(parts[1])) throw new HttpError(401, 'niet ingelogd');
  const [pageId, expStr, sig] = parts;
  if (Number(expStr) < unix()) throw new HttpError(401, 'inlog verlopen');
  const page = await env.DB.prepare('SELECT id, view_hash, latest_session, last_upload_at, notes, blocked FROM pages WHERE id = ?').bind(pageId).first();
  if (!page) throw new HttpError(401, 'niet ingelogd');
  const expected = await hmac(env.TOKEN_SECRET, `${pageId}.${expStr}.${page.view_hash}`);
  if (!safeEqual(expected, sig)) throw new HttpError(401, 'niet ingelogd');
  return page;
}

// ---------------------------------------------------------------- lezen voor de site

async function state(env, page, campaign) {
  let row;
  if (campaign !== null && campaign !== undefined) {
    // Laatste upload van één campagne. campaignId staat in de samenvatting; maximaal 40 rijen per pagina, dus geen index nodig.
    if (typeof campaign !== 'string' || campaign.length < 1 || campaign.length > 80) throw new HttpError(400, 'ongeldige campagne');
    row = await env.DB.prepare(
      "SELECT data, updated_at, json_extract(summary, '$.campaignId') AS cid FROM sessions WHERE page_id = ? AND json_extract(summary, '$.campaignId') = ? ORDER BY updated_at DESC LIMIT 1"
    ).bind(page.id, campaign).first();
    if (!row) return json({ empty: true });
  } else {
    if (!page.latest_session) return json({ empty: true });
    row = await env.DB.prepare(
      "SELECT data, updated_at, json_extract(summary, '$.campaignId') AS cid FROM sessions WHERE page_id = ? AND id = ?"
    ).bind(page.id, page.latest_session).first();
    if (!row) return json({ empty: true });
  }
  const portrait = await portraitOf(env, page.id, row.cid);
  return raw(`{"lastUploadAt":${row.updated_at}${portrait ? `,"portrait":"${portrait}"` : ''},"data":${row.data}}`);
}

// Het portret hoort bij één campagne: alleen meesturen als het die van deze sessie is. De voorwaarde zit in
// de query, dus een ander portret wordt niet eens gelezen.
async function portraitOf(env, pageId, cid) {
  if (typeof cid !== 'string' || !cid) return '';
  const p = await env.DB.prepare('SELECT portrait FROM pages WHERE id = ? AND portrait_campaign = ?').bind(pageId, cid).first();
  return p && typeof p.portrait === 'string' && RE_BASE64.test(p.portrait) ? p.portrait : '';
}

async function sessions(env, page) {
  const { results } = await env.DB.prepare(
    'SELECT summary FROM sessions WHERE page_id = ? ORDER BY started_at DESC LIMIT ?'
  ).bind(page.id, MAX_SESSIONS_PER_PAGE).all();
  return raw(`{"sessions":[${results.map((r) => r.summary).join(',')}]}`);
}

async function session(env, page, id) {
  if (!id || !RE_SESSION.test(id)) throw new HttpError(400, 'ongeldige sessie');
  const row = await env.DB.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').bind(page.id, id).first();
  if (!row) throw new HttpError(404, 'sessie niet gevonden');
  return raw(`{"data":${row.data}}`);
}

// De tijdlijn van één campagne: van elke bewaarde sessie alleen de kengetallen, events en dagpunten. D1 doet
// al het JSON-werk en de Worker plakt de teksten aan elkaar, zonder ze te ontleden. Geen snapshot, geen portret.
// campaign: een id zoals bij /v1/state; leeg = de sessies zonder campaignId (oude mod); niet meegegeven = de
// campagne van de laatste upload.
async function chronicle(env, page, campaign) {
  await hit(env, `ch:${page.id}`, CHRONICLE_PER_HOUR, 3600, 'te vaak de tijdlijn geopend, probeer het later opnieuw');
  // Een kapotte samenvatting of upload mag de andere sessies niet meenemen: eerst json_valid, anders faalt
  // json_extract de hele query.
  // Is de samenvatting geen object, dan staat de campagne ook in de upload zelf.
  const cidSql = `CASE WHEN CASE WHEN json_valid(summary) THEN json_type(summary) = 'object' END THEN json_extract(summary, '$.campaignId')
    WHEN json_valid(data) THEN nullif(json_extract(data, '$.session.campaignId'), '') END`;
  let cid;
  if (campaign !== null) {
    if (campaign.length > 80) throw new HttpError(400, 'ongeldige campagne');
    cid = campaign || null;
  } else {
    if (!page.latest_session) return json({ empty: true });
    const latest = await env.DB.prepare(`SELECT ${cidSql} AS cid FROM sessions WHERE page_id = ? AND id = ?`)
      .bind(page.id, page.latest_session).first();
    if (!latest) return json({ empty: true });
    cid = latest.cid ?? null;
  }
  const part = (col, path, type) => `CASE WHEN json_valid(${col}) THEN CASE WHEN json_type(${col}, '${path}') = '${type}' THEN json_extract(${col}, '${path}') END END`;
  const { results } = await env.DB.prepare(
    `WITH r AS MATERIALIZED (
       SELECT id, started_at, updated_at,
         ${part('summary', '$.start', 'object')} AS st, ${part('summary', '$.end', 'object')} AS en,
         ${part('data', '$.session.events', 'array')} AS ev, ${part('data', '$.session.series', 'array')} AS se
       FROM sessions WHERE page_id = ? AND (${cidSql}) IS ?
     ), s AS (
       SELECT *, SUM(IFNULL(length(CAST(ev AS BLOB)), 0) + IFNULL(length(CAST(se AS BLOB)), 0))
         OVER (ORDER BY started_at DESC, id DESC) AS used FROM r
     )
     SELECT id, started_at, updated_at, st, en, used > ? AS omitted,
       CASE WHEN used <= ? THEN ev END AS ev, CASE WHEN used <= ? THEN se END AS se,
       json_array_length(ev) AS events, json_array_length(se) AS points,
       (SELECT COUNT(*) FROM sessions WHERE page_id = ?) AS kept
     FROM s ORDER BY started_at DESC, id DESC`
  ).bind(page.id, cid, MAX_CHRONICLE, MAX_CHRONICLE, MAX_CHRONICLE, page.id).all();
  if (!results.length) return json({ empty: true });
  let completeFrom = null;
  let oldestWhole = null;
  const list = results.map((r) => {
    const head = { id: r.id, startedAt: r.started_at, updatedAt: r.updated_at };
    if (r.omitted) { head.omitted = true; completeFrom = oldestWhole; } else oldestWhole = r.started_at;
    if (r.events === null || r.points === null) head.unreadable = true;
    if (r.events >= SESSION_FULL) head.eventsCapped = true;
    if (r.points >= SESSION_FULL) head.seriesCapped = true;
    const body = r.omitted ? '' : `,"events":${r.ev ?? '[]'},"series":${r.se ?? '[]'}`;
    return `${JSON.stringify(head).slice(0, -1)},"start":${r.st ?? '{}'},"end":${r.en ?? '{}'}${body}}`;
  });
  const sessionLimit = results[0].kept >= MAX_SESSIONS_PER_PAGE;
  return raw(`{"campaign":${JSON.stringify(cid)},"sessionLimit":${sessionLimit},"completeFrom":${completeFrom},"sessions":[${list.join(',')}]}`);
}

async function putNotes(request, env, page) {
  const body = await readJson(request, MAX_NOTES * 4 + 1024);
  if (typeof body.notes !== 'string' || body.notes.length > MAX_NOTES) throw new HttpError(400, 'notities zijn te lang');
  // Zelfde voorwaarde als bij shareCreate: na een wachtwoordwissel schrijft een oud token niets meer.
  const res = await env.DB.prepare('UPDATE pages SET notes = ? WHERE id = ? AND view_hash = ?').bind(body.notes, page.id, page.view_hash).run();
  if (res.meta.changes !== 1) throw new HttpError(401, 'niet ingelogd');
  return json({ ok: true });
}

async function deletePage(env, page) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE page_id = ?').bind(page.id),
    // Geblokkeerd: de rij blijft zonder inhoud, zodat wissen en opnieuw uploaden de blokkade niet omzeilt. De
    // database beslist welke van de twee het wordt: een blokkade van na de tokencontrole telt ook.
    env.DB.prepare('DELETE FROM pages WHERE id = ? AND blocked = 0').bind(page.id),
    env.DB.prepare(`UPDATE pages SET ${WIPE_PAGE} WHERE id = ? AND blocked != 0`).bind(page.id),
  ]);
  return json({ ok: true });
}

// ---------------------------------------------------------------- deellinks

async function shareStatus(env, page) {
  const row = await env.DB.prepare('SELECT share_hash, share_created_at FROM pages WHERE id = ?').bind(page.id).first();
  const on = !!(row && row.share_hash);
  return json(on ? { enabled: true, createdAt: row.share_created_at } : { enabled: false });
}

async function shareCreate(env, page) {
  await hit(env, `sc:${page.id}`, SHARE_CREATES_PER_HOUR, 3600, 'te veel nieuwe deellinks, probeer het later opnieuw');
  const bytes = crypto.getRandomValues(new Uint8Array(32)); // 256 bit
  const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  // Overschrijft de vorige hash: de oude link is daarmee meteen ongeldig. Alleen de hash wordt bewaard.
  // Alleen als het wachtwoord nog hetzelfde is als bij de controle van het inlogtoken: komt er intussen een
  // upload met een nieuw wachtwoord binnen, dan houdt een oud (gestolen) token geen werkende link over.
  const res = await env.DB.prepare('UPDATE pages SET share_hash = ?, share_created_at = ? WHERE id = ? AND view_hash = ?')
    .bind(await sha256(`share:${token}`), unix(), page.id, page.view_hash).run();
  if (res.meta.changes !== 1) throw new HttpError(401, 'niet ingelogd');
  return json({ token, path: `/v1/shared/${token}` });
}

async function shareDelete(env, page) {
  await env.DB.prepare('UPDATE pages SET share_hash = NULL, share_created_at = NULL WHERE id = ? AND share_hash IS NOT NULL').bind(page.id).run();
  return json({ ok: true });
}

// Een kijker krijgt alleen de snapshot van de nieuwste sessie en de dag van de laatste upload: niet wanneer de
// speler speelt (events, dagpunten, tijden) en geen eerdere sessies. D1 knipt de snapshot uit de rij, zodat de
// Worker hem niet hoeft te ontleden.
async function shared(env, token) {
  // Bewust geen rem: een token van 256 bit valt niet te raden en een rem kost schrijfacties.
  const hash = RE_SHARE.test(token) ? await sha256(`share:${token}`) : null;
  const page = hash
    ? await env.DB.prepare('SELECT id, latest_session, share_hash, blocked FROM pages WHERE share_hash = ?').bind(hash).first()
    : null;
  if (!page || !safeEqual(page.share_hash, hash) || page.blocked) {
    throw new HttpError(404, 'deellink bestaat niet (meer)');
  }
  // Eerst json_valid: op een kapotte rij faalt json_type de hele query. Geen object als snapshot = leeg.
  const row = page.latest_session ? await env.DB.prepare(
    `SELECT updated_at,
       CASE WHEN json_valid(summary) THEN json_extract(summary, '$.campaignId') END AS cid,
       CASE WHEN json_valid(data) THEN CASE WHEN json_type(data, '$.snapshot') = 'object' THEN json_extract(data, '$.snapshot') END END AS snapshot
     FROM sessions WHERE page_id = ? AND id = ?`
  ).bind(page.id, page.latest_session).first() : null;
  let res;
  if (row && row.snapshot) {
    const portrait = await portraitOf(env, page.id, row.cid);
    const day = row.updated_at - (row.updated_at % 86400);
    res = raw(`{"lastUploadAt":${day}${portrait ? `,"portrait":"${portrait}"` : ''},"data":{"snapshot":${row.snapshot}}}`);
  } else res = json({ empty: true });
  res.headers.set('Cache-Control', `private, max-age=${PUBLIC_MAX_AGE}`);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
}

// ---------------------------------------------------------------- remmen

async function count(env, key) {
  const row = await env.DB.prepare('SELECT count, reset_at FROM limits WHERE key = ?').bind(key).first();
  return row && row.reset_at > unix() ? row : null;
}

async function assertBelow(env, key, max) {
  const row = await count(env, key);
  if (row && row.count >= max) {
    throw new HttpError(429, 'te veel pogingen, probeer het later opnieuw', { 'Retry-After': String(row.reset_at - unix()) });
  }
}

async function bump(env, key, windowSec) {
  const now = unix();
  await env.DB.prepare(
    `INSERT INTO limits (key, count, reset_at) VALUES (?, 1, ?)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN limits.reset_at < ? THEN 1 ELSE limits.count + 1 END,
       reset_at = CASE WHEN limits.reset_at < ? THEN excluded.reset_at ELSE limits.reset_at END`
  ).bind(key, now + windowSec, now, now).run();
}

async function hit(env, key, max, windowSec, message) {
  const row = await count(env, key);
  if (row && row.count >= max) throw new HttpError(429, message, { 'Retry-After': String(row.reset_at - unix()) });
  await bump(env, key, windowSec);
}

// Waar de rem op telt: een IPv4-adres zoals het is, een IPv6-adres per /64 (wie er een heeft, heeft ze
// allemaal). IPv4 in IPv6-vorm (::ffff:a.b.c.d) telt als dat IPv4-adres. Wat geen van beide is, telt als zichzelf.
function network(address) {
  const ip = String(address || '').trim().toLowerCase().slice(0, 60);
  if (!ip) return 'onbekend';
  if (!ip.includes(':')) return ip;
  const mapped = ip.match(/^(?:0{0,4}:){2,5}ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return mapped[1];
  // Zone (%eth0) en een IPv4-staart horen niet bij de eerste vier groepen; de staart telt voor twee.
  const halves = ip.split('%')[0].replace(/\d{1,3}(?:\.\d{1,3}){3}$/, '0:0').split('::');
  if (halves.length > 2) return ip;
  const [head, tail = []] = halves.map((h) => (h ? h.split(':') : []));
  const gap = 8 - head.length - tail.length;
  if (halves.length === 2 ? gap < 1 : gap !== 0) return ip;
  const groups = [...head, ...Array(halves.length === 2 ? gap : 0).fill('0'), ...tail];
  if (!groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip;
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

async function ipKey(request, env) {
  const ip = network(request.headers.get('CF-Connecting-IP'));
  return (await hmac(env.TOKEN_SECRET || 'dev', `ip:${ip}`)).slice(0, 24);
}

// ---------------------------------------------------------------- hulp

class HttpError extends Error {
  constructor(status, message, headers = {}, code) {
    super(message);
    this.code = code;
    this.status = status;
    this.headers = headers;
  }
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const headers = { Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Max-Age'] = '86400';
    headers['Access-Control-Expose-Headers'] = 'Retry-After';
  }
  return headers;
}

function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}

function raw(text) {
  return new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

function bearer(request) {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

// Met allowGzip (alleen de upload) mag de body gzip zijn: `Content-Encoding: gzip`. Gecomprimeerd hooguit
// maxBytes, uitgepakt hooguit maxRaw; het uitpakken stopt zodra dat overschreden wordt (zip-bom).
async function readJson(request, maxBytes, { allowGzip = false, maxGzip = maxBytes, maxRaw = MAX_RAW } = {}) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > maxBytes) throw new HttpError(413, 'te groot');
  let buf;
  const encoding = (request.headers.get('Content-Encoding') || '').trim().toLowerCase();
  if (allowGzip && encoding && encoding !== 'identity') {
    if (encoding !== 'gzip') throw new HttpError(415, 'alleen gzip als Content-Encoding');
    buf = await gunzipLimited(request, maxGzip, maxRaw);
  } else {
    buf = await request.arrayBuffer();
    if (buf.byteLength > maxBytes) throw new HttpError(413, 'te groot');
  }
  try {
    const v = JSON.parse(new TextDecoder().decode(buf));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
    return v;
  } catch {
    throw new HttpError(400, 'geen geldige JSON');
  }
}

async function gunzipLimited(request, maxIn, maxOut) {
  if (!request.body) throw new HttpError(400, 'lege body');
  let inBytes = 0;
  let tooBig = null;
  const guard = new TransformStream({
    transform(chunk, ctl) {
      inBytes += chunk.byteLength;
      if (inBytes > maxIn) { tooBig = new HttpError(413, 'te groot'); ctl.error(tooBig); }
      else ctl.enqueue(chunk);
    },
  });
  const reader = request.body.pipeThrough(guard).pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxOut) { tooBig = new HttpError(413, 'te groot'); await reader.cancel().catch(() => {}); throw tooBig; }
      chunks.push(value);
    }
  } catch (e) {
    if (tooBig) throw tooBig;
    throw new HttpError(400, 'kapotte gzip');
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function sha256(text) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const unix = () => Math.floor(Date.now() / 1000);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const clampInt = (v, min, max, fallback) => (Number.isInteger(v) && v >= min && v <= max ? v : fallback);
