// Test de Worker zonder Cloudflare: D1 wordt nagebootst met de ingebouwde SQLite van Node (22.5+).
//   node worker/test.mjs
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import worker from './src/index.js';

const sqlite = new DatabaseSync(':memory:');
sqlite.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

const stmt = (sql, args = []) => ({
  bind: (...a) => stmt(sql, a),
  first: async () => sqlite.prepare(sql).get(...args) ?? null,
  all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
  run: async () => { const r = sqlite.prepare(sql).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
});
// Zoals D1: batch geeft per statement de rijen terug (nodig voor RETURNING).
const DB = { prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.all()); return out; } };
const env = { DB, TOKEN_SECRET: 'x'.repeat(40), ALLOWED_ORIGINS: 'https://bannersnort.prulwerk.nl', PAUSED: '0' };

const ORIGIN = 'https://bannersnort.prulwerk.nl';
async function call(method, path, { body, auth, ip = '1.2.3.4', origin = ORIGIN, type, headers: extra = {} } = {}) {
  const headers = { 'CF-Connecting-IP': ip, Origin: origin, ...extra };
  if (type) headers['Content-Type'] = type;
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await worker.fetch(new Request(`https://api.test${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body),
  }), env);
  let data = null;
  try { data = await res.json(); } catch { /* leeg */ }
  return { status: res.status, data, headers: res.headers };
}

const PAGE = 'ABCDEFGHJKMNPQRS';
const KEY = 'K'.repeat(40);
const PASS = 'ABCD-EFGH-JKMN-PQRS';
const viewHash = (page, pass) => createHash('sha256').update(`bannersnort:${page}:${pass}`).digest('hex');
const upload = (over = {}) => ({
  schema: 1, mod: '0.1.0', page: PAGE, viewHash: viewHash(PAGE, PASS), sentAt: 1,
  session: {
    id: '20261203-190500-abc123', campaignId: 'c1', startedAt: Math.floor(Date.now() / 1000) - 100,
    start: { day: 10, gold: 1000, troops: 50 },
    events: [{ type: 'battle', result: 'won' }, { type: 'trade', earned: 500, spent: 200 }, '<script>', null],
    series: [],
  },
  snapshot: { key: { day: 12, gold: 1500, troops: 48 }, hero: { name: 'Adwa' }, clan: { name: '<img src=x onerror=alert(1)>' } },
  ...over,
});
const forgetThrottle = () => sqlite.exec('UPDATE pages SET last_upload_at = 0');

let r;

// --- upload
r = await call('POST', '/v1/ingest', { body: upload() });
assert.equal(r.status, 401, 'zonder sleutel geweigerd');
r = await call('POST', '/v1/ingest', { body: upload(), auth: KEY });
assert.equal(r.status, 200, 'eerste upload maakt de pagina aan');
assert.deepEqual(r.data, { ok: true, minInterval: 25, heavy: true, parts: true }, 'succesantwoord: minInterval (seconden) en heavy voor de mod');
r = await call('POST', '/v1/ingest', { body: upload(), auth: KEY });
assert.equal(r.status, 429, 'direct opnieuw uploaden wordt geremd');
assert.ok(Number(r.headers.get('Retry-After')) > 0);
forgetThrottle();
r = await call('POST', '/v1/ingest', { body: upload(), auth: 'Z'.repeat(40) });
assert.equal(r.status, 403, 'andere sleutel kan de pagina niet overschrijven');
r = await call('POST', '/v1/ingest', { body: upload({ page: 'abc' }), auth: KEY });
assert.equal(r.status, 400, 'ongeldige paginacode');
r = await call('POST', '/v1/ingest', { body: upload({ schema: 2 }), auth: KEY });
assert.equal(r.status, 400, 'onbekend schema');
r = await call('POST', '/v1/ingest', { body: 'x'.repeat(500 * 1024), auth: KEY });
assert.equal(r.status, 413, 'te grote upload');
r = await call('POST', '/v1/ingest', { body: '{kapot', auth: KEY });
assert.equal(r.status, 400, 'kapotte JSON');

// --- gzip-upload (Content-Encoding: gzip)
const GZ = { 'Content-Encoding': 'gzip' };
const storedSession = () => { const row = sqlite.prepare('SELECT data, summary FROM sessions WHERE id = ?').get('20261203-190500-abc123'); const d = JSON.parse(row.data); delete d.receivedAt; delete d.session.startedAt; const summary = JSON.parse(row.summary); delete summary.updatedAt; delete summary.startedAt; return { d, summary }; }; // tijden weg: twee uploads kunnen over een secondegrens vallen
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload() });
assert.equal(r.status, 200, 'ongecomprimeerd (oude mod, geen header)');
const plainStored = storedSession();
sqlite.exec("DELETE FROM sessions");
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync(JSON.stringify(upload())), headers: GZ });
assert.equal(r.status, 200, 'gzip-upload slaagt');
assert.deepEqual(storedSession(), plainStored, 'gzip geeft dezelfde opgeslagen sessie als ongecomprimeerd');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync(JSON.stringify(upload())), headers: { 'Content-Encoding': 'GZip' } });
assert.equal(r.status, 200, 'Content-Encoding is niet hoofdlettergevoelig');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: JSON.stringify(upload()), headers: { 'Content-Encoding': 'identity' } });
assert.equal(r.status, 200, 'identity telt als geen codering');
forgetThrottle();
// Zip-bom: ~25 kB gecomprimeerd, 40 MB uitgepakt. Moet stoppen zodra MAX_RAW (512 kB) is bereikt.
const bomb = gzipSync(Buffer.from('{"a":"' + 'a'.repeat(40 * 1024 * 1024) + '"}'));
assert.ok(bomb.length < 100 * 1024, 'testbom is klein gecomprimeerd');
r = await call('POST', '/v1/ingest', { auth: KEY, body: bomb, headers: GZ });
assert.equal(r.status, 413, 'zip-bom wordt geweigerd');
// Net boven de grens uitgepakt: 413. Net eronder: de JSON-controle (geen 413).
const padded = (n) => gzipSync(Buffer.from(JSON.stringify({ ...upload(), pad: 'a'.repeat(n) })));
const overhead = Buffer.byteLength(JSON.stringify({ ...upload(), pad: '' }));
r = await call('POST', '/v1/ingest', { auth: KEY, body: padded(512 * 1024 - overhead + 1), headers: GZ });
assert.equal(r.status, 413, 'één byte boven MAX_RAW uitgepakt');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: padded(512 * 1024 - overhead), headers: GZ });
assert.equal(r.status, 200, 'precies MAX_RAW uitgepakt mag nog');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync(randomBytes(500 * 1024)), headers: GZ });
assert.equal(r.status, 413, 'gecomprimeerd boven MAX_BODY (onsamendrukbaar)');
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync(randomBytes(170 * 1024)), headers: GZ });
assert.equal(r.status, 413, 'gzip boven MAX_GZIP (160 kB) wordt geweigerd');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync(randomBytes(100 * 1024).toString('base64').slice(0, 100)), headers: GZ });
assert.equal(r.status, 400, 'kleine gzip met onzin-JSON is 400, geen 413');
r = await call('POST', '/v1/ingest', { auth: KEY, body: Buffer.from('dit is geen gzip'), headers: GZ });
assert.equal(r.status, 400, 'header gzip maar body niet');
const good = gzipSync(JSON.stringify(upload()));
r = await call('POST', '/v1/ingest', { auth: KEY, body: good.subarray(0, good.length - 12), headers: GZ });
assert.equal(r.status, 400, 'afgekapte gzip');
const flipped = Buffer.from(good); flipped[flipped.length - 6] ^= 0xff;
r = await call('POST', '/v1/ingest', { auth: KEY, body: flipped, headers: GZ });
assert.equal(r.status, 400, 'gzip met kapotte checksum');
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync('{kapot'), headers: GZ });
assert.equal(r.status, 400, 'geldige gzip met kapotte JSON');
r = await call('POST', '/v1/ingest', { auth: KEY, body: gzipSync('[1,2]'), headers: GZ });
assert.equal(r.status, 400, 'geldige gzip met JSON die geen object is');
r = await call('POST', '/v1/ingest', { auth: KEY, body: new Uint8Array(0), headers: GZ });
assert.equal(r.status, 400, 'lege body met gzip-header');
for (const enc of ['br', 'deflate', 'gzip, br', 'zstd']) {
  r = await call('POST', '/v1/ingest', { auth: KEY, body: good, headers: { 'Content-Encoding': enc } });
  assert.equal(r.status, 415, `Content-Encoding ${enc} wordt geweigerd`);
}
// Alleen de upload pakt gzip uit: een andere route met gzip-body krijgt gewoon 'geen JSON'.
r = await call('POST', '/v1/auth', { body: gzipSync('{}'), headers: GZ });
assert.ok(r.status >= 400 && r.status < 500, 'andere routes pakken niets uit');
forgetThrottle();

// --- uiterlijkvelden in clan
const stateClan = async (over) => {
  forgetThrottle();
  const base = upload();
  const res = await call('POST', '/v1/ingest', { auth: KEY, body: { ...base, snapshot: { ...base.snapshot, clan: over } } });
  assert.equal(res.status, 200, 'upload met clanvelden wordt niet geweigerd');
  const row = sqlite.prepare('SELECT data, summary FROM sessions WHERE page_id = ?').get(PAGE);
  return { clan: JSON.parse(row.data).snapshot.clan, summary: JSON.parse(row.summary) };
};
let c = await stateClan({ name: 'Adwa', cultureId: 'aserai', kingdomId: 'battania', color: '#AABBCC', color2: '#112233',
  kingdomColor: '#Ff00aa', kingdomColor2: '#000000', cultureColor: '#123abc', cultureColor2: '#FFFFFF' });
assert.deepEqual(c.clan, { name: 'Adwa', cultureId: 'aserai', kingdomId: 'battania', color: '#aabbcc', color2: '#112233',
  kingdomColor: '#ff00aa', kingdomColor2: '#000000', cultureColor: '#123abc', cultureColor2: '#ffffff' }, 'geldige waarden komen door, kleuren in kleine letters');
assert.equal(c.summary.cultureId, 'aserai');
assert.equal(c.summary.kingdomId, 'battania');
c = await stateClan({ name: 'Adwa', cultureId: 'aserai', kingdomId: null });
assert.equal(c.clan.kingdomId, null, 'kingdomId null blijft null');
assert.equal(c.summary.kingdomId, undefined);
c = await stateClan({ name: 'Adwa', cultureId: '<script>', kingdomId: 'Aserai Culture', color: '#12345', color2: 'red',
  kingdomColor: 123, kingdomColor2: '#12345g', cultureColor: ['#aabbcc'], cultureColor2: '#aabbccdd' });
assert.deepEqual(c.clan, { name: 'Adwa' }, 'foute waarden worden weggelaten');
assert.equal(c.summary.cultureId, undefined);
assert.equal(c.summary.kingdomId, undefined);
c = await stateClan({ name: 'Adwa', cultureId: 'a'.repeat(41), kingdomId: 5 });
assert.deepEqual(c.clan, { name: 'Adwa' }, 'te lange of niet-tekst id weggelaten');
c = await stateClan({ name: 'Adwa', cultureId: 'a'.repeat(40) });
assert.equal(c.clan.cultureId, 'a'.repeat(40), 'precies 40 tekens mag');
c = await stateClan('geen object');
assert.equal(c.clan, 'geen object', 'clan zonder object blijft ongemoeid (oud gedrag)');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload() });
assert.equal(r.status, 200, 'oude upload zonder de velden werkt');
let old = JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ?').get(PAGE).data);
assert.deepEqual(old.snapshot.clan, { name: '<img src=x onerror=alert(1)>' }, 'oude upload ongewijzigd opgeslagen');
forgetThrottle();

// --- inloggen
r = await call('POST', '/v1/login', { body: { page: PAGE, password: 'fout-wachtwoord' } });
assert.equal(r.status, 401);
const unknown = await call('POST', '/v1/login', { body: { page: 'ZZZZZZZZZZZZZZZZ', password: 'fout-wachtwoord' } });
assert.equal(unknown.status, 401);
assert.equal(unknown.data.error, r.data.error, 'zelfde antwoord voor onbekende pagina als voor fout wachtwoord');
r = await call('POST', '/v1/login', { body: { page: PAGE.toLowerCase(), password: PASS } });
assert.equal(r.status, 200, 'inloggen lukt');
const token = r.data.token;

// --- lezen
r = await call('GET', '/v1/state');
assert.equal(r.status, 401, 'zonder token niets');
r = await call('GET', '/v1/state', { auth: token.slice(0, -2) + 'aa' });
assert.equal(r.status, 401, 'vervalste token');
r = await call('GET', '/v1/state', { auth: token });
assert.equal(r.status, 200);
assert.equal(r.data.data.snapshot.hero.name, 'Adwa');
assert.equal(r.data.data.viewHash, undefined, 'hash komt niet terug naar de site');
assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
r = await call('GET', '/v1/state', { auth: token, origin: 'https://evil.example' });
assert.equal(r.headers.get('Access-Control-Allow-Origin'), null, 'vreemde site krijgt geen CORS');
r = await call('GET', '/v1/sessions', { auth: token });
assert.deepEqual([r.data.sessions.length, r.data.sessions[0].battles, r.data.sessions[0].won, r.data.sessions[0].tradeBalance], [1, 1, 1, 300]);
r = await call('GET', '/v1/session?id=20261203-190500-abc123', { auth: token });
assert.equal(r.status, 200);
r = await call('GET', "/v1/session?id=x' OR 1=1 --", { auth: token });
assert.equal(r.status, 400, 'rare sessiecode geweigerd');

// --- campagnes
r = await call('GET', '/v1/sessions', { auth: token });
assert.equal(r.data.sessions[0].campaignId, 'c1', 'campaignId in de samenvatting');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ session: { ...upload().session, id: '20261204-100000-zzz999', campaignId: 'c2' }, snapshot: { key: { day: 99 }, hero: { name: 'Tweede' } } }) });
assert.equal(r.status, 200);
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ session: { ...upload().session, id: '20261204-110000-nocamp1', campaignId: undefined } }) });
assert.equal(r.status, 200);
r = await call('GET', '/v1/sessions', { auth: token });
assert.equal(r.data.sessions.find((x) => x.id === '20261204-110000-nocamp1').campaignId, undefined, 'zonder campagne geen veld');
r = await call('GET', '/v1/state?campaign=c2', { auth: token });
assert.equal(r.data.data.snapshot.hero.name, 'Tweede', 'laatste snapshot van campagne c2');
r = await call('GET', '/v1/state?campaign=c1', { auth: token });
assert.equal(r.data.data.snapshot.hero.name, 'Adwa', 'laatste snapshot van campagne c1');
r = await call('GET', '/v1/state?campaign=bestaatniet', { auth: token });
assert.equal(r.data.empty, true);
r = await call('GET', '/v1/state?campaign=' + 'x'.repeat(81), { auth: token });
assert.equal(r.status, 400, 'te lange campagne');
r = await call('GET', "/v1/state?campaign=' OR 1=1 --", { auth: token });
assert.equal(r.data.empty, true, 'campagne is gebonden parameter');

// --- deellinks
r = await call('GET', '/v1/share');
assert.equal(r.status, 401, 'deelstatus vereist inlog');
r = await call('GET', '/v1/share', { auth: token });
assert.equal(r.data.enabled, false, 'standaard uit');
r = await call('POST', '/v1/share', { auth: token });
assert.equal(r.status, 200);
const share1 = r.data.token;
assert.match(share1, /^[A-Za-z0-9_-]{43}$/, '256 bit base64url');
assert.ok(!JSON.stringify(sqlite.prepare('SELECT * FROM pages').all()).includes(share1), 'token zelf niet opgeslagen');
r = await call('GET', '/v1/share', { auth: token });
assert.equal(r.data.enabled, true);
await call('PUT', '/v1/notes', { auth: token, body: { notes: 'GEHEIME-NOTITIE' } });
// precies deze velden: geen session, events, reeks, tijden, mod-versie, notities of paginacode
{
  const res = await call('GET', `/v1/shared/${share1}/state`);
  assert.equal(res.status, 200, 'openbare state werkt zonder inlog');
  assert.deepEqual(Object.keys(res.data), ['lastUploadAt', 'data']);
  assert.deepEqual(Object.keys(res.data.data), ['snapshot']);
  const uploaded = sqlite.prepare('SELECT s.updated_at AS at FROM sessions s JOIN pages p ON p.id = s.page_id AND p.latest_session = s.id WHERE p.id = ?').get(PAGE).at;
  assert.equal(res.data.lastUploadAt, Math.floor(uploaded / 86400) * 86400, 'alleen de UTC-dag');
  const own = await call('GET', '/v1/state', { auth: token });
  assert.deepEqual(res.data.data.snapshot, own.data.data.snapshot, 'dezelfde snapshot als de eigenaar ziet');
  const text = JSON.stringify(res.data);
  for (const no of ['GEHEIME-NOTITIE', 'session', 'events', 'series', 'startedAt', 'receivedAt', 'updatedAt', '"mod"', 'campaignId', '20261204-110000-nocamp1', PAGE, KEY, viewHash(PAGE, PASS)]) {
    assert.ok(!text.includes(no), `niet in het antwoord: ${no}`);
  }
  assert.ok(!/[0-9a-f]{64}/.test(text), 'geen 64-hex waarde in een openbaar antwoord');
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(res.headers.get('Cache-Control'), 'private, max-age=30');
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.deepEqual((await call('GET', `/v1/shared/${share1}/state?campaign=c2`)).data, res.data, 'campaign wordt genegeerd');
  assert.deepEqual((await call('GET', `/v1/shared/${share1}/state?campaign=${'x'.repeat(81)}`)).data, res.data, 'ook een ongeldige campaign');
}
// de andere leesroutes bestaan niet (meer) onder een deellink
for (const path of ['sessions', 'session?id=20261203-190500-abc123', 'chronicle', 'share', 'page', 'state/x', '']) {
  for (const method of ['GET', 'DELETE']) {
    r = await call(method, `/v1/shared/${share1}/${path}`);
    assert.equal(r.status, 404, `${method} ${path}`);
    assert.deepEqual(Object.keys(r.data), ['error']);
  }
}
r = await call('GET', '/v1/shared/' + share1 + '/notes');
assert.equal(r.status, 404, 'geen openbare notities-route');
r = await call('GET', '/v1/notes', { auth: share1 });
assert.equal(r.status, 401, 'deeltoken is geen inlogtoken');
r = await call('PUT', `/v1/shared/${share1}/state`, { body: {} });
assert.equal(r.status, 405, 'alleen lezen');
r = await call('POST', '/v1/share', { auth: token });
const share2 = r.data.token;
assert.notEqual(share1, share2);
r = await call('GET', `/v1/shared/${share1}/state`);
assert.equal(r.status, 404, 'oude link ongeldig na nieuwe');
r = await call('GET', `/v1/shared/${share2}/state`);
assert.equal(r.status, 200);
r = await call('DELETE', '/v1/share', { auth: token });
assert.equal(r.status, 200);
r = await call('GET', `/v1/shared/${share2}/state`);
assert.equal(r.status, 404, 'uitgezet is meteen dood');
r = await call('GET', '/v1/share', { auth: token });
assert.equal(r.data.enabled, false);
r = await call('GET', '/v1/shared/kort/state');
assert.equal(r.status, 404, 'vorm klopt niet');
// foute tokens kosten niets: geen rem, geen schrijfactie
const limitsBefore = sqlite.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(count), 0) AS n FROM limits').get();
for (let i = 0; i < 40; i++) {
  r = await call('GET', `/v1/shared/${'A'.repeat(42)}${i % 10}/state`, { ip: '6.6.6.6' });
  assert.equal(r.status, 404);
}
assert.deepEqual(sqlite.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(count), 0) AS n FROM limits').get(), limitsBefore, 'een misser schrijft niets');
r = await call('POST', '/v1/share', { auth: token });
const share3 = r.data.token;
r = await call('GET', `/v1/shared/${share3}/state`, { ip: '6.6.6.6' });
assert.equal(r.status, 200, 'na veel missers kan hetzelfde adres gewoon kijken');
r = await call('GET', '/v1/state?campaign=c2', { auth: token });
assert.equal(r.status, 200);
// aanmaken is geremd
for (let i = 0; i < 25; i++) r = await call('POST', '/v1/share', { auth: token });
assert.equal(r.status, 429, 'te veel nieuwe deellinks per uur');
sqlite.exec("DELETE FROM limits WHERE key LIKE 'sc:%'");
r = await call('POST', '/v1/share', { auth: token });
const shareLast = r.data.token; // blijft aan tot het verwijderen van de pagina verderop

// --- notities
r = await call('PUT', '/v1/notes', { auth: token, body: { notes: 'usek castle: gouverneur' } });
assert.equal(r.status, 200);
r = await call('GET', '/v1/notes', { auth: token });
assert.equal(r.data.notes, 'usek castle: gouverneur');
r = await call('PUT', '/v1/notes', { auth: token, body: { notes: 'x'.repeat(20001) } });
assert.equal(r.status, 400);

// --- een tweede speler ziet niets van de eerste
const PAGE2 = 'ZZZZZZZZZZZZZZZ2';
r = await call('POST', '/v1/ingest', { auth: 'Q'.repeat(40), body: upload({ page: PAGE2, viewHash: viewHash(PAGE2, 'ander-wachtwoord') }) });
assert.equal(r.status, 200);
r = await call('POST', '/v1/login', { body: { page: PAGE2, password: 'ander-wachtwoord' } });
const token2 = r.data.token;
// een tweede pagina deelt: zijn link ziet alleen pagina 2, en de link van pagina 1 blijft van pagina 1
r = await call('POST', '/v1/share', { auth: token2 });
const sharePage2 = r.data.token;
r = await call('GET', `/v1/shared/${sharePage2}/state`);
assert.equal(r.data.data.snapshot.clan.name, upload().snapshot.clan.name, 'link van pagina 2 toont haar eigen stand');
sqlite.prepare("UPDATE sessions SET data = json_set(data, '$.snapshot.hero.name', 'Van-pagina-2') WHERE page_id = ?").run(PAGE2);
r = await call('GET', `/v1/shared/${sharePage2}/state`);
assert.equal(r.data.data.snapshot.hero.name, 'Van-pagina-2');
r = await call('GET', `/v1/shared/${shareLast}/state`);
assert.equal(r.data.data.snapshot.hero.name, 'Adwa', 'link van pagina 1 blijft pagina 1 tonen');
r = await call('DELETE', '/v1/share', { auth: token2 });
r = await call('GET', `/v1/shared/${shareLast}/state`);
assert.equal(r.status, 200, 'uitzetten bij pagina 2 raakt pagina 1 niet');
r = await call('GET', '/v1/notes', { auth: token2 });
assert.equal(r.data.notes, '', 'notities van een ander zijn niet zichtbaar');
r = await call('GET', '/v1/state', { auth: token.replace(PAGE, PAGE2) });
assert.equal(r.status, 401, 'token van pagina 1 werkt niet op pagina 2');

// --- wachtwoord wijzigen maakt oude tokens ongeldig
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1') }) });
assert.equal(r.status, 200);
r = await call('GET', '/v1/state', { auth: token });
assert.equal(r.status, 401, 'oude token vervalt na wachtwoordwijziging');
r = await call('GET', `/v1/shared/${shareLast}/state`);
assert.equal(r.status, 404, 'wachtwoord wijzigen zet de deellink uit');
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1') }) });
assert.equal(r.status, 200);

// --- rem op inlogpogingen
for (let i = 0; i < 8; i++) await call('POST', '/v1/login', { body: { page: PAGE, password: `gok-${i}` }, ip: '9.9.9.9' });
r = await call('POST', '/v1/login', { body: { page: PAGE, password: 'nieuw-wachtwoord-1' }, ip: '9.9.9.9' });
assert.equal(r.status, 429, 'na 8 missers op slot voor dat adres, ook met het goede wachtwoord');
assert.equal(r.headers.get('Access-Control-Expose-Headers'), 'Retry-After', 'browser mag Retry-After lezen bij een 429');
r = await call('POST', '/v1/login', { body: { page: PAGE, password: 'nieuw-wachtwoord-1' }, ip: '8.8.8.8' });
assert.equal(r.status, 200, 'een ander adres kan nog wel inloggen');
const token3 = r.data.token;

// verzonnen paginacode kost geen schrijfacties, bestaande wel
const lim = () => sqlite.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(count), 0) AS n FROM limits').get();
const l0 = lim();
for (let i = 0; i < 5; i++) {
  r = await call('POST', '/v1/login', { body: { page: 'QQQQQQQQQQQQQQQ' + (i + 2), password: 'fout-wachtwoord' }, ip: '3.3.3.3' });
  assert.equal(r.status, 401);
}
assert.deepEqual(lim(), l0, 'inlogpogingen op verzonnen code schrijven niets');
await call('POST', '/v1/login', { body: { page: PAGE, password: 'fout-wachtwoord' }, ip: '3.3.3.3' });
assert.notDeepEqual(lim(), l0, 'misser op bestaande pagina telt wel');

// foutantwoorden
r = await call('GET', '/v1/state');
assert.equal(r.status, 401);
assert.equal(r.headers.get('Cache-Control'), 'no-store');
assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
r = await call('GET', '/v1/shared/kort/state');
assert.equal(r.status, 404);
assert.equal(r.headers.get('Cache-Control'), 'no-store');
assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');

// uitzetten van een al uitgezette link schrijft niets
const chg = () => sqlite.prepare('SELECT total_changes() AS t').get().t;
await call('DELETE', '/v1/share', { auth: token3 });
const t0 = chg();
r = await call('DELETE', '/v1/share', { auth: token3 });
assert.equal(r.status, 200);
assert.equal(chg(), t0, 'DELETE /v1/share op een al uitgezette link schrijft niets');

// hullId en class
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({
  viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'),
  session: { ...upload().session, events: [
    { type: 'shipGained', hullId: 'dromon_hull', hull: 'Dromon' }, { type: 'shipLost', hullId: '<img>' }, { type: 'shipLost', hullId: 5 },
    { type: 'battle', hullId: '<keep>' }, '<script>', null, { type: 'shipGained' } ] },
  snapshot: { key: {}, clan: { name: 'x' }, fleet: { ships: [
    { name: 'a', hullId: 'dromon_hull', class: 'heavy' }, { name: 'b', hullId: 'Bad Id', class: '<x>' }, { hullId: null, class: 7 }, 'raar', null ] } } }) });
assert.equal(r.status, 200);
const stored = JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(PAGE, '20261203-190500-abc123').data);
assert.deepEqual(stored.session.events.slice(0, 3).map((e) => e.hullId), ['dromon_hull', undefined, undefined], 'foute hullId op scheepsevents weggelaten');
assert.equal(stored.session.events[3].hullId, '<keep>', 'andere eventtypen blijven ongemoeid');
assert.deepEqual(stored.snapshot.fleet.ships, [{ name: 'a', hullId: 'dromon_hull', class: 'heavy' }, { name: 'b' }, {}, 'raar', null], 'schepen: foute hullId en class weggelaten');

// sessiesamenvatting: nieuwe reeksen in start en end, niet-getallen weggelaten
forgetThrottle();
const series = { wage: 1, food: 2.5, morale: 60, prosperity: 3000, netWorth: -50, workshopIncome: 7, caravanGold: 9 };
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({
  viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'),
  session: { ...upload().session, start: { day: 1, ...series, food: '2' } },
  snapshot: { key: { day: 2, ...series, morale: '60', netWorth: null, caravanGold: { x: 1 } } } }) });
assert.equal(r.status, 200);
const sm = JSON.parse(sqlite.prepare('SELECT summary FROM sessions WHERE page_id = ? AND id = ?').get(PAGE, '20261203-190500-abc123').summary);
assert.deepEqual(sm.end, { day: 2, wage: 1, food: 2.5, prosperity: 3000, workshopIncome: 7 }, 'end: nieuwe reeksen mee, niet-getallen weg');
assert.deepEqual(sm.start, { day: 1, wage: 1, morale: 60, prosperity: 3000, netWorth: -50, workshopIncome: 7, caravanGold: 9 }, 'start: tekst-food weggelaten');

// banksaldo (mag negatief) in start en end van de samenvatting; dagpunten blijven zoals ze zijn
const ingestAt = async (over) => {
  forgetThrottle();
  const res = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'), ...over }) });
  assert.equal(res.status, 200);
  const row = sqlite.prepare('SELECT data, summary FROM sessions WHERE page_id = ? AND id = ?').get(PAGE, '20261203-190500-abc123');
  return { data: JSON.parse(row.data), summary: JSON.parse(row.summary) };
};
let st = await ingestAt({
  session: { ...upload().session, start: { day: 1, bank: -2500 }, series: [{ day: 1, bank: -2500 }, { day: 2, bank: 100 }] },
  snapshot: { key: { day: 2, bank: 100 } } });
assert.equal(st.summary.start.bank, -2500, 'negatief banksaldo in start');
assert.equal(st.summary.end.bank, 100, 'banksaldo in end');
assert.deepEqual(st.data.session.series.map((p) => p.bank), [-2500, 100], 'bank in de dagpunten opgeslagen');
st = await ingestAt({
  session: { ...upload().session, start: { day: 1, bank: '5' } },
  snapshot: { key: { day: 2, bank: Infinity } } });
assert.equal(st.summary.start.bank, undefined, 'bank als tekst weggelaten');
assert.equal(st.summary.end.bank, undefined, 'bank niet eindig weggelaten');

// snapshot.finance: alleen bekende velden, eindige getallen afgerond, hooguit 40 regels
st = await ingestAt({ snapshot: { key: { day: 2 }, finance: {
  dailyChange: 120.6, income: 900, expenses: -780, extra: '<script>', __proto__x: 1,
  lines: [{ name: 'Wages', value: -500, icon: 'x' }, { name: 'Taxes', value: '300' }, { name: 5, value: 12.4 },
    { value: 7 }, { name: 'n'.repeat(100), value: NaN }, { name: 'Lang', value: 1, sub: [1] }, 'raar', null, [1, 2], { name: 'x'.repeat(90), value: -0.4 }] } } });
assert.deepEqual(st.data.snapshot.finance, {
  dailyChange: 121, income: 900, expenses: -780,
  lines: [{ name: 'Wages', value: -500 }, { name: '', value: 12 }, { name: '', value: 7 }, { name: 'Lang', value: 1 }, { name: 'x'.repeat(80), value: 0 }],
}, 'finance: rommel eruit, getallen afgerond, namen hooguit 80 tekens');
st = await ingestAt({ snapshot: { key: { day: 2 }, finance: { dailyChange: '5', income: null, expenses: 1e400, lines: 'geen lijst' } } });
assert.deepEqual(st.data.snapshot.finance, {}, 'finance zonder geldige velden blijft een leeg object');
st = await ingestAt({ snapshot: { key: { day: 2 }, finance: {
  dailyChange: 1, lines: Array.from({ length: 1000 }, (_, i) => ({ name: `r${i}`, value: i })) } } });
assert.equal(st.data.snapshot.finance.lines.length, 40, 'hooguit 40 regels');
assert.deepEqual(st.data.snapshot.finance.lines.at(-1), { name: 'r39', value: 39 }, 'de eerste 40 blijven');
for (const bad of ['tekst', 5, [1, 2], null]) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa' }, finance: bad } });
  assert.ok(!('finance' in st.data.snapshot), `finance ${JSON.stringify(bad)} weggelaten`);
  assert.equal(st.data.snapshot.hero.name, 'Adwa', 'de rest van de snapshot blijft');
}
st = await ingestAt({ snapshot: { key: { day: 2 }, clan: { name: 'x', cultureId: '<bad>' } } });
assert.ok(!('finance' in st.data.snapshot), 'zonder finance ook geen finance');
assert.deepEqual(st.data.snapshot.clan, { name: 'x' }, 'clan wordt nog steeds opgeschoond');

// relations, world, policyInfo: alleen bekende velden in de juiste vorm, lijsten begrensd
const lordOk = { name: 'Lord A', clan: 'Clan A', clanId: 'clan_a', kingdom: 'Vlandia', kingdomId: 'vlandia', relation: 12,
  relationWithRuler: -3, isClanLeader: true, atWarWithYou: true, isRuler: false, isPrisoner: true, isMercenary: true, clanTier: 4 };
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
st = await ingestAt({ snapshot: { key: { day: 2 },
  relations: {
    friends: [{ name: 'F', faction: 'Vlandia', value: 40, x: 1 }, ...many(12, (i) => ({ name: `f${i}`, value: i }))],
    enemies: [{ name: 'E', faction: 5, value: '-40' }],
    lords: [lordOk,
      { name: 'n'.repeat(90), clan: ['x'], clanId: 'Clan A', kingdomId: '<script>', relation: '12', relationWithRuler: Infinity,
        isClanLeader: 'yes', atWarWithYou: 1, isRuler: null, clanTier: 4.5, html: '<img>' },
      'raar', null, [1], ...many(700, (i) => ({ name: `l${i}`, relation: 0 }))],
    limits: { friendAbove: 50, enemyBelow: '-50', extra: 1 },
    counts: { friends: 3, neutral: 2, enemies: 1, other: 9 },
    notables: [{ name: 'Not', settlement: 'Pravend', relation: 5, power: 120, occupation: 'Merchant', secret: 'x' },
      ...many(250, (i) => ({ name: `n${i}` }))],
    extra: 'weg',
  },
  world: {
    kingdoms: [{ name: 'Vlandia', id: 'vlandia', rulerName: 'Derthert', rulingClan: 'dey Meroc', strength: 9000.5, fiefs: 20, clans: 8,
      wars: ['sturgia', 'Bad Id', 5, null, 'empire_w'], x: 1 }, { id: 'BAD', wars: 'geen lijst' }, 'raar'],
    clans: [{ name: 'Clan A', id: 'clan_a', kingdomId: 'vlandia', tier: 4, strength: 500, fiefs: 2, leader: 'Lord A', leaderRelation: 12,
      leaderRelationWithRuler: 3, isMercenary: true, isMinorFaction: false, isPlayer: 'true', extra: 2 }, ...many(250, (i) => ({ id: `c${i}` }))],
    rules: { kingdomMinTier: 4, kingdomMinFiefs: 1, kingdomMinTroops: '100' },
    extra: 'weg',
  },
  policyInfo: [{ id: 'policy_kings_pardon_for_pirates', name: 'Pardon', secondaryEffects: 's'.repeat(700), active: false,
    authoritarianWeight: 0.5, oligarchicWeight: -1, egalitarianWeight: NaN, description: 'weg' },
  { id: 'Policy_Upper', name: 7, active: 'ja' }, ...many(150, (i) => ({ id: `p${i}`, active: true }))],
  kingdom: { name: 'Vlandia', playerInfluence: 12.5, policyProposalCost: 99.6, armies: 2 },
  clan: { name: 'x', role: 'mercenary' },
} });
const sn = st.data.snapshot;
assert.deepEqual(sn.relations.lords[0], lordOk, 'geldige heer komt ongewijzigd door, false blijft false');
assert.deepEqual(sn.relations.lords[1], { name: 'n'.repeat(80), clanTier: 4.5 }, 'heer: foute velden weg, naam hooguit 80');
// eerst afgekapt op 600 invoerelementen, daarna vallen de 3 die geen object zijn weg
assert.equal(sn.relations.lords.length, 597, 'hooguit 600 heren');
assert.equal(sn.relations.lords.at(-1).name, 'l594', 'de eerste 600 invoerelementen');
assert.deepEqual(sn.relations.friends[0], { name: 'F', faction: 'Vlandia', value: 40 });
assert.equal(sn.relations.friends.length, 10, 'hooguit 10 vrienden');
assert.deepEqual(sn.relations.enemies, [{ name: 'E' }], 'vijand: faction en value in foute vorm weg');
assert.deepEqual(sn.relations.limits, { friendAbove: 50 });
assert.deepEqual(sn.relations.counts, { friends: 3, neutral: 2, enemies: 1 });
assert.deepEqual(sn.relations.notables[0], { name: 'Not', settlement: 'Pravend', relation: 5, power: 120, occupation: 'Merchant' });
assert.equal(sn.relations.notables.length, 200, 'hooguit 200 notabelen');
assert.ok(!('extra' in sn.relations) && !('extra' in sn.world), 'onbekende velden in de blokken weg');
assert.deepEqual(sn.world.kingdoms, [
  { name: 'Vlandia', id: 'vlandia', rulerName: 'Derthert', rulingClan: 'dey Meroc', strength: 9000.5, fiefs: 20, clans: 8, wars: ['sturgia', 'empire_w'] },
  {},
], 'rijken: foute ids en oorlogen weg, rommel uit de lijst');
assert.deepEqual(sn.world.clans[0], { name: 'Clan A', id: 'clan_a', kingdomId: 'vlandia', tier: 4, strength: 500, fiefs: 2, leader: 'Lord A',
  leaderRelation: 12, leaderRelationWithRuler: 3, isMercenary: true, isMinorFaction: false }, 'wereldclan: isPlayer als tekst weg');
assert.equal(sn.world.clans.length, 200, 'hooguit 200 clans');
assert.deepEqual(sn.world.rules, { kingdomMinTier: 4, kingdomMinFiefs: 1 });
// leaderSettlement (tekst, 80) en leaderIsPrisoner (bool): door, afgekapt of weggelaten bij verkeerd type
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { clans: [
  { id: 'a', leaderSettlement: 'Pravend', leaderIsPrisoner: false },
  { id: 'b', leaderSettlement: 'p'.repeat(200), leaderIsPrisoner: true },
  { id: 'c', leaderSettlement: 42, leaderIsPrisoner: 'true' },
  { id: 'd', leaderSettlement: { x: 1 }, leaderIsPrisoner: 1 },
] } } });
assert.deepEqual(st.data.snapshot.world.clans, [
  { id: 'a', leaderSettlement: 'Pravend', leaderIsPrisoner: false },
  { id: 'b', leaderSettlement: 'p'.repeat(80), leaderIsPrisoner: true },
  { id: 'c' },
  { id: 'd' },
], 'leaderSettlement/leaderIsPrisoner: afgekapt op 80, verkeerd type weg, false blijft false');
// leaderCanDefect (bool): true en false komen door, verkeerd type weg
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { clans: [
  { id: 'a', leaderCanDefect: true }, { id: 'b', leaderCanDefect: false },
  { id: 'c', leaderCanDefect: 'true' }, { id: 'd', leaderCanDefect: 0 }, { id: 'e', leaderCanDefect: null },
] } } });
assert.deepEqual(st.data.snapshot.world.clans, [
  { id: 'a', leaderCanDefect: true }, { id: 'b', leaderCanDefect: false }, { id: 'c' }, { id: 'd' }, { id: 'e' },
], 'leaderCanDefect: true en false door, tekst/getal/null weg');
// leaderJoinPrice: heel getal vanaf 0
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { clans: [
  { id: 'a', leaderJoinPrice: 0 }, { id: 'b', leaderJoinPrice: 1234567 }, { id: 'c', leaderJoinPrice: -1 },
  { id: 'd', leaderJoinPrice: 1.5 }, { id: 'e', leaderJoinPrice: '5' }, { id: 'f', leaderJoinPrice: 1e12 },
] } } });
assert.deepEqual(st.data.snapshot.world.clans, [
  { id: 'a', leaderJoinPrice: 0 }, { id: 'b', leaderJoinPrice: 1234567 }, { id: 'c' }, { id: 'd' }, { id: 'e' }, { id: 'f' },
], 'leaderJoinPrice: heel getal vanaf 0 door, de rest weg');
// leaderMet (bool), seat (tekst, 80) en x/y (eindig getal, 1 decimaal)
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { clans: [
  { id: 'a', leaderMet: true, seat: 'Pravend', x: 123.46, y: -7 },
  { id: 'b', leaderMet: false, seat: 's'.repeat(200), x: 0, y: 0 },
  { id: 'c', leaderMet: 'false', seat: 42, x: '12', y: null },
  { id: 'd', leaderMet: 0, seat: { x: 1 }, x: { v: 1 }, y: true },
] } } });
assert.deepEqual(st.data.snapshot.world.clans, [
  { id: 'a', leaderMet: true, seat: 'Pravend', x: 123.5, y: -7 },
  { id: 'b', leaderMet: false, seat: 's'.repeat(80), x: 0, y: 0 },
  { id: 'c' },
  { id: 'd' },
], 'leaderMet/seat/x/y: false en 0 blijven, afgekapt op 80, verkeerd type weg');
// Niet-eindig: JSON.stringify maakt van Infinity null, dus 1e999 als tekst in de body zetten.
forgetThrottle();
const infBody = JSON.stringify(upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'),
  snapshot: { key: { day: 2 }, world: { clans: [{ id: 'e', x: 'PLUS', y: 'MIN' }] } } }))
  .replace('"PLUS"', '1e999').replace('"MIN"', '-1e999');
r = await call('POST', '/v1/ingest', { auth: KEY, body: infBody });
assert.equal(r.status, 200);
assert.deepEqual(JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(PAGE, '20261203-190500-abc123').data).snapshot.world.clans,
  [{ id: 'e' }], 'x/y oneindig weg');
// relations.lords[].settlement (tekst, 80): door, afgekapt, verkeerd type weg
st = await ingestAt({ snapshot: { key: { day: 2 }, relations: { lords: [
  { name: 'a', settlement: 'Pravend' }, { name: 'b', settlement: 'p'.repeat(200) },
  { name: 'c', settlement: 42 }, { name: 'd', settlement: { x: 1 } }, { name: 'e', settlement: true },
] } } });
assert.deepEqual(st.data.snapshot.relations.lords, [
  { name: 'a', settlement: 'Pravend' }, { name: 'b', settlement: 'p'.repeat(80) }, { name: 'c' }, { name: 'd' }, { name: 'e' },
], 'lord.settlement: afgekapt op 80, verkeerd type weg');
assert.deepEqual(sn.policyInfo[0], { id: 'policy_kings_pardon_for_pirates', name: 'Pardon', secondaryEffects: 's'.repeat(600), active: false,
  authoritarianWeight: 0.5, oligarchicWeight: -1 }, 'beleid: tekst hooguit 600, description weg, NaN weg');
assert.deepEqual(sn.policyInfo[1], {}, 'beleid: hoofdletter-id, naam als getal en active als tekst weg');
assert.equal(sn.policyInfo.length, 100, 'hooguit 100 beleidsregels');
assert.deepEqual(sn.kingdom, { name: 'Vlandia', playerInfluence: 12.5, policyProposalCost: 100, armies: 2 }, 'kingdom: kost afgerond, rest blijft');
assert.equal(sn.clan.role, 'mercenary');
// wanderers: goede komt door, foute velden/items vallen weg, grenzen gelden
const wandOk = { name: 'Arzagos', cultureId: 'khuzait', culture: 'Khuzait', level: 12, age: 31, settlement: 'Ortysia', price: 1500,
  skills: [{ id: 'Steward', name: 'Steward', value: 120 }, { id: 'OneHanded', name: 'One Handed', value: 80.5 }] };
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { wanderers: [
  { ...wandOk, price: 1500.6, extra: 'weg' },
  { name: 5, cultureId: 'Bad Id', culture: 'x'.repeat(90), level: '3', age: Infinity, settlement: null, price: NaN,
    skills: [{ id: 'Bad-Id!', name: 'x', value: 1 }, { id: 'Ok', name: 'Ok', value: 'veel' }, { id: '<b>', value: 1 }, 'raar', null,
      { id: 'Trade', value: 5 }, { id: 'S'.repeat(41), name: 'x', value: 1 }] },
  { name: 'Geen lijst', skills: 'tekst' }, 'raar', null, [1],
  ...many(70, (i) => ({ name: `w${i}`, skills: many(12, (j) => ({ id: `S${j}`, name: 's', value: j })) })),
] } } });
const wd = st.data.snapshot.world.wanderers;
assert.deepEqual(wd[0], { ...wandOk, price: 1501 }, 'goede wanderer komt door, prijs afgerond, onbekend veld weg');
assert.deepEqual(wd[1], { culture: 'x'.repeat(80), skills: [{ id: 'Trade', name: '', value: 5 }] }, 'foute velden en skills weg');
assert.deepEqual(wd[2], { name: 'Geen lijst' }, 'skills als tekst weg');
assert.equal(wd.length, 60 - 3, 'hooguit 60 invoeritems, daarna vallen er 3 niet-objecten weg');
assert.equal(wd.at(-1).skills.length, 8, 'hooguit 8 skills');
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { wanderers: 'tekst' } } });
assert.ok(!('wanderers' in st.data.snapshot.world), 'wanderers in verkeerde vorm weg');
// storyHeroes: geldig door, onbekend veld en rare role weg, tekst afgekapt, hooguit 4
const shOk = { role: 'imperial', name: 'Rhagaea', settlement: 'Epicrotea', isPrisoner: false, isDead: false };
st = await ingestAt({ snapshot: { key: { day: 2 }, storyHeroes: [
  { ...shOk, extra: 'weg' },
  { role: 'antiImperial', name: 'n'.repeat(90), settlement: 's'.repeat(90), isPrisoner: 'ja', isDead: true },
  { role: 'Imperial', name: 'x' }, { role: '<b>', name: 'y' }, { role: { a: 1 }, name: 'z' },
] } });
const sh = st.data.snapshot.storyHeroes;
assert.deepEqual(sh[0], shOk, 'storyHeroes: geldige held komt door, onbekend veld weg');
assert.deepEqual(sh[1], { role: 'antiImperial', name: 'n'.repeat(80), settlement: 's'.repeat(80), isDead: true }, 'storyHeroes: tekst afgekapt, bool als tekst weg');
assert.deepEqual(sh[2], { name: 'x' }, 'storyHeroes: role met andere hoofdletters valt weg');
assert.deepEqual(sh[3], { name: 'y' }, 'storyHeroes: role met rare tekst valt weg');
assert.equal(sh.length, 4, 'storyHeroes: hooguit 4, het vijfde (role als object) valt af');
st = await ingestAt({ snapshot: { key: { day: 2 }, storyHeroes: [{ role: { a: 1 }, name: 'z' }, { name: 'q' }, 'raar', null] } });
assert.deepEqual(st.data.snapshot.storyHeroes, [{ name: 'z' }, { name: 'q' }], 'storyHeroes: role als object en ontbrekende role vallen weg, niet-objecten ook');
st = await ingestAt({ snapshot: { key: { day: 2 }, storyHeroes: many(9, () => shOk) } });
assert.equal(st.data.snapshot.storyHeroes.length, 4, 'storyHeroes: meer dan 4 afgekapt');
st = await ingestAt({ snapshot: { key: { day: 2 }, storyHeroes: 'tekst' } });
assert.ok(!('storyHeroes' in st.data.snapshot), 'storyHeroes als tekst valt weg');
// lords[].age: geheel getal 0..150
st = await ingestAt({ snapshot: { key: { day: 2 }, relations: { lords: [{ ...lordOk, age: 150 }, { name: 'a0', age: 0 }, { name: 'a1', age: 151 },
  { name: 'a2', age: -1 }, { name: 'a3', age: 30.5 }, { name: 'a4', age: '30' }, { name: 'a5', age: null }, { name: 'a6', age: Infinity }] } } });
const ageLords = st.data.snapshot.relations.lords;
assert.deepEqual(ageLords[0], { ...lordOk, age: 150 }, 'age 150 mag');
assert.deepEqual(ageLords[1], { name: 'a0', age: 0 }, 'age 0 mag');
assert.deepEqual(ageLords.slice(2), ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((name) => ({ name })), 'age buiten bereik, niet geheel of geen getal valt weg');

// snapshot.marriage: veldvormen, hooguit 40 kandidaten, blok in verkeerde vorm weg
const candOk = { name: 'Lady', clan: 'Clan B', clanId: 'clan_b', kingdomId: 'vlandia', age: 24, relation: -100, clanTier: 3,
  traits: { honor: 1, mercy: -3, valor: 5, extra: 9 } };
st = await ingestAt({ snapshot: { key: { day: 2 }, marriage: { married: false, spouse: 5, extra: 'weg', candidates: [candOk,
  { name: 'x'.repeat(90), clan: 5, clanId: 'Bad Id', kingdomId: null, age: 200, relation: 101, clanTier: 11, traits: 'x', html: '<b>' },
  { name: 'rel0', age: 0, relation: 0, clanTier: 0 }, 'raar', null, [1], ...many(50, (i) => ({ name: `c${i}` }))] } } });
const mar = st.data.snapshot.marriage;
assert.deepEqual(Object.keys(mar).sort(), ['candidates', 'married'], 'marriage: onbekende sleutel en spouse als getal weg, married:false blijft');
assert.equal(mar.married, false);
assert.deepEqual(mar.candidates[0], { ...candOk, traits: { honor: 1, mercy: -3 } }, 'kandidaat: relatie -100 mag, traits opgeschoond');
assert.deepEqual(mar.candidates[1], { name: 'x'.repeat(80) }, 'kandidaat: foute velden weg, naam hooguit 80');
assert.deepEqual(mar.candidates[2], { name: 'rel0', age: 0, relation: 0, clanTier: 0 }, 'kandidaat: nul is een echte waarde');
// eerst afgekapt op 40 invoerelementen (6 vaste, dan c0 t/m c33), daarna vallen de 3 niet-objecten weg
assert.equal(mar.candidates.length, 37, 'hooguit 40 kandidaten');
assert.equal(mar.candidates.at(-1).name, 'c33', 'de eerste 40 invoerelementen');
st = await ingestAt({ snapshot: { key: { day: 2 }, marriage: { married: true, spouse: 'S'.repeat(90) } } });
assert.deepEqual(st.data.snapshot.marriage, { married: true, spouse: 'S'.repeat(80) }, 'spouse hooguit 80, candidates mag ontbreken');
st = await ingestAt({ snapshot: { key: { day: 2 }, marriage: { married: 'ja', candidates: 'tekst' } } });
assert.deepEqual(st.data.snapshot.marriage, {}, 'married als tekst en candidates als tekst weg');
for (const bad of ['tekst', [1], 5, null]) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, marriage: bad } });
  assert.ok(!('marriage' in st.data.snapshot), `marriage als ${JSON.stringify(bad)} valt weg`);
}

// snapshot.captives en prisonerHeroes[].ransom
const capOk = { name: 'Lord C', clan: 'Clan C', clanId: 'clan_c', kingdomId: 'empire', heldBy: 'Party X', heldByFaction: 'Empire',
  heldByFactionId: 'empire', inSettlement: false, ownClan: true, heldByYou: true, ransom: 1200 };
st = await ingestAt({ snapshot: { key: { day: 2 }, captives: [capOk,
  { name: 7, clanId: 'BAD', kingdomId: 3, heldBy: ['x'], heldByFactionId: '<x>', inSettlement: 'ja', ownClan: 1, heldByYou: null, ransom: -5, extra: 1 },
  { name: 'r0', ransom: 0 }, { name: 'r1', ransom: 1.5 }, { name: 'r2', ransom: '10' }, { name: 'r3', ransom: Infinity }, 'raar', null,
  ...many(70, (i) => ({ name: `c${i}` }))] } });
const caps = st.data.snapshot.captives;
assert.deepEqual(caps[0], capOk, 'geldige gevangene komt ongewijzigd door, false blijft false');
assert.deepEqual(caps[1], {}, 'gevangene: alle foute velden weg');
assert.deepEqual(caps.slice(2, 6), [{ name: 'r0', ransom: 0 }, { name: 'r1' }, { name: 'r2' }, { name: 'r3' }], 'losgeld: 0 mag, kommagetal, tekst en Infinity weg');
// eerst afgekapt op 60 invoerelementen (8 vaste, dan c0 t/m c51), daarna vallen de 2 niet-objecten weg
assert.equal(caps.length, 58, 'hooguit 60 gevangenen');
assert.equal(caps.at(-1).name, 'c51', 'de eerste 60 invoerelementen');
for (const bad of ['tekst', {}, 5]) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, captives: bad } });
  assert.ok(!('captives' in st.data.snapshot), `captives als ${JSON.stringify(bad)} valt weg`);
}
st = await ingestAt({ snapshot: { key: { day: 2 }, prisonerHeroes: [{ name: 'P', faction: 'Vlandia', ransom: 500, secret: 1 },
  { name: 'Q', ransom: -1 }, { name: 'R', ransom: 2.5 }, 'raar', ...many(50, (i) => ({ name: `p${i}` }))] } });
const ph = st.data.snapshot.prisonerHeroes;
assert.deepEqual(ph.slice(0, 3), [{ name: 'P', faction: 'Vlandia', ransom: 500 }, { name: 'Q' }, { name: 'R' }], 'prisonerHeroes: ransom >= 0 en geheel, onbekend veld weg');
// eerst afgekapt op 40 invoerelementen (4 vaste, dan p0 t/m p35), daarna valt 1 niet-object weg
assert.equal(ph.length, 39, 'hooguit 40 gevangen helden');
assert.equal(ph.at(-1).name, 'p35', 'de eerste 40 invoerelementen');
st = await ingestAt({ snapshot: { key: { day: 2 }, prisonerHeroes: 'tekst' } });
assert.ok(!('prisonerHeroes' in st.data.snapshot), 'prisonerHeroes als tekst valt weg');

// world.tournaments, issues, towns, workshopSlots
const tourOk = { town: 'Pravend', townId: 'pravend', prize: 'Sword', prizeValue: 900, hostile: true };
const issueOk = { title: 'Help', giver: 'Bob', settlement: 'Pravend', settlementId: 'pravend', relation: -250, isLord: true };
const townOk = { town: 'Pravend', townId: 'pravend',
  villages: [{ name: 'V', produces: 'Grain' }, ...many(14, (i) => ({ name: `v${i}` }))],
  workshops: [{ type: 'Smithy', owner: 'Bob', forSale: true, price: 3000, mine: false }, ...many(10, (i) => ({ type: `w${i}` }))] };
st = await ingestAt({ snapshot: { key: { day: 2 }, world: {
  tournaments: [{ ...tourOk, x: 1 }, { town: 3, townId: 'Bad Id', prize: 'p'.repeat(90), prizeValue: -1, hostile: 'yes' }, { prizeValue: 1.5 }, 'raar', null,
    ...many(40, (i) => ({ town: `t${i}` }))],
  issues: [{ ...issueOk, extra: 1 }, { title: 5, giver: 'g'.repeat(90), settlementId: 'A B', relation: 1.5, isLord: 'x' }, { relation: '5' },
    ...many(70, (i) => ({ title: `i${i}` }))],
  towns: [{ ...townOk, villages: [{ name: 'V', produces: 'Grain', x: 1 }, ...townOk.villages.slice(1)],
      workshops: [{ ...townOk.workshops[0], z: 1 }, ...townOk.workshops.slice(1)] },
    { town: 5, townId: 'X Y', villages: 'tekst', workshops: [{ type: 'T', price: -1, forSale: 'ja' }, 'raar'] },
    { town: 'Leeg', townId: 'leeg', villages: [], workshops: {} }, 'raar', null, ...many(70, (i) => ({ town: `t${i}` }))],
  workshopSlots: { owned: 3, max: 8, x: 1 } } } });
let wo = st.data.snapshot.world;
assert.deepEqual(wo.tournaments[0], tourOk, 'toernooi: geldig komt door, onbekend veld weg');
assert.deepEqual(wo.tournaments[1], { prize: 'p'.repeat(80) }, 'toernooi: foute velden weg, prijs hooguit 80');
assert.deepEqual(wo.tournaments[2], {}, 'toernooi: prizeValue als kommagetal weg');
// eerst afgekapt op 30 invoerelementen (5 vaste, dan t0 t/m t24), daarna vallen de 2 niet-objecten weg
assert.equal(wo.tournaments.length, 28, 'hooguit 30 toernooien');
assert.equal(wo.tournaments.at(-1).town, 't24', 'de eerste 30 invoerelementen');
assert.deepEqual(wo.issues[0], issueOk, 'quest: geldig komt door (relatie is een geheel getal zonder grens)');
assert.deepEqual(wo.issues[1], { giver: 'g'.repeat(80) }, 'quest: foute velden weg');
assert.deepEqual(wo.issues[2], {}, 'quest: relatie als tekst weg');
assert.equal(wo.issues.length, 60, 'hooguit 60 quests');
assert.equal(wo.issues.at(-1).title, 'i56', 'de eerste 60 invoerelementen (3 vaste, dan i0 t/m i56)');
assert.equal(wo.towns[0].villages.length, 12, 'hooguit 12 dorpen per stad');
assert.deepEqual(wo.towns[0].villages[0], { name: 'V', produces: 'Grain' }, 'dorp: onbekend veld weg');
assert.equal(wo.towns[0].villages.at(-1).name, 'v10', 'de eerste 12 dorpen (V, dan v0 t/m v10)');
assert.equal(wo.towns[0].workshops.length, 8, 'hooguit 8 werkplaatsen per stad');
assert.deepEqual(wo.towns[0].workshops[0], { type: 'Smithy', owner: 'Bob', forSale: true, price: 3000, mine: false }, 'werkplaats: geldig komt door, mine:false blijft');
assert.equal(wo.towns[0].workshops.at(-1).type, 'w6', 'de eerste 8 werkplaatsen (Smithy, dan w0 t/m w6)');
assert.deepEqual(wo.towns[0].town + wo.towns[0].townId, 'Pravendpravend');
assert.deepEqual(wo.towns[1], { workshops: [{ type: 'T' }] }, 'stad: foute velden, dorpen als tekst en negatieve prijs weg');
assert.deepEqual(wo.towns[2], { town: 'Leeg', townId: 'leeg', villages: [] }, 'stad: lege lijst blijft, workshops als object weg');
// eerst afgekapt op 60 invoerelementen (5 vaste, dan t0 t/m t54), daarna vallen de 2 niet-objecten weg
assert.equal(wo.towns.length, 58, 'hooguit 60 steden');
assert.equal(wo.towns.at(-1).town, 't54', 'de eerste 60 invoerelementen');
assert.deepEqual(wo.workshopSlots, { owned: 3, max: 8 }, 'workshopSlots: onbekend veld weg');
for (const [slots, want] of [[{ owned: 51, max: -1 }, {}], [{ owned: 0, max: 50 }, { owned: 0, max: 50 }], [{ owned: '3', max: 2.5 }, {}]]) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, world: { workshopSlots: slots } } });
  assert.deepEqual(st.data.snapshot.world.workshopSlots, want, `workshopSlots ${JSON.stringify(slots)}`);
}
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { tournaments: 'tekst', issues: {}, towns: 5, workshopSlots: 'tekst' } } });
assert.deepEqual(st.data.snapshot.world, {}, 'world-blokken in verkeerde vorm vallen weg');

// trade: goed komt door, fout valt weg, grenzen gelden
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { trade: {
  items: [{ id: 'grain', name: 'Grain', x: 1 }, { id: 'Bad Id', name: 'x' }, { id: 'fish', name: 'f'.repeat(90) }, 'raar', null,
    ...many(70, (i) => ({ id: `i${i}`, name: 'n' }))],
  towns: [{ id: 'town_en1', name: 'Pravend', goods: [{ item: 'grain', buy: 23.4, sell: 19.6, until: 412.5, extra: 1 },
      { item: 'Bad', buy: 1 }, { item: 'fish', buy: '5', sell: NaN, until: Infinity }, 'raar', null, { buy: 1 }] },
    { id: 'Bad Town', name: 'x' }, { name: 'zonder id' }, 'raar', null,
    { id: 'town_big', goods: many(50, (i) => ({ item: `g${i}`, buy: i })) },
    ...many(70, (i) => ({ id: `t${i}` }))],
} } } });
const tr = st.data.snapshot.world.trade;
assert.deepEqual(tr.items[0], { id: 'grain', name: 'Grain' }, 'goed item komt door, onbekend veld weg');
assert.deepEqual(tr.items[1], { id: 'fish', name: 'f'.repeat(80) }, 'item met fout id weg, naam hooguit 80');
assert.equal(tr.items.length, 2 + 55, 'hooguit 60 invoeritems, daarna vallen er 3 ongeldige weg');
assert.deepEqual(tr.towns[0], { id: 'town_en1', name: 'Pravend', goods: [{ item: 'grain', buy: 23, sell: 20, until: 412.5 }, { item: 'fish' }] }, 'prijzen afgerond, foute velden en goederen weg');
assert.equal(tr.towns[1].id, 'town_big', 'steden zonder geldig id weg');
assert.equal(tr.towns[1].goods.length, 40, 'hooguit 40 goederen per stad');
assert.ok(tr.towns.length <= 60, 'hooguit 60 steden');
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { trade: 'tekst' } } });
assert.ok(!('trade' in st.data.snapshot.world), 'trade in verkeerde vorm weg');
st = await ingestAt({ snapshot: { key: { day: 2 }, world: { trade: { items: 'x', towns: { a: 1 } } } } });
assert.deepEqual(st.data.snapshot.world.trade, {}, 'items en towns in verkeerde vorm weg');
// world.places (kaart): alleen bekende velden, verplichte velden, hooguit 250
{
  const town = { id: 'town_en1', name: 'Pravend', type: 'town', x: 410.46, y: -20.04, kingdomId: 'vlandia', clan: 'dey Meroc', mine: true };
  const castle = { id: 'castle_b1', name: 'Uthelaim', type: 'castle', x: 0, y: 0 };
  const places = async (v) => (await ingestAt({ snapshot: { key: { day: 2 }, world: { places: v } } })).data.snapshot.world;

  assert.deepEqual((await places([{ ...town, extra: '<script>', goods: [1] }, castle])).places,
    [{ ...town, x: 410.5, y: -20 }, castle], 'goede plekken door, afgerond op 1 decimaal, onbekende velden weg');

  // oude mod: geen blok, dan ook geen blok
  st = await ingestAt({ snapshot: { key: { day: 2 }, world: { clans: [{ id: 'a' }] } } });
  assert.deepEqual(st.data.snapshot.world, { clans: [{ id: 'a' }] }, 'zonder places blijft het blok ontbreken');
  for (const bad of ['tekst', 5, { a: town }, null]) {
    assert.ok(!('places' in await places(bad)), `places ${JSON.stringify(bad)} weggelaten`);
  }

  const base = { ...castle, id: 'x' };
  const without = (f) => { const o = { ...base }; delete o[f]; return o; };
  const broken = [
    ...['id', 'name', 'type', 'x', 'y'].map(without),
    { ...base, id: 'town_EN1' }, { ...base, id: 5 }, { ...base, name: '' }, { ...base, name: ['a'] },
    { ...base, type: 'village' }, { ...base, type: 'Town' }, { ...base, type: 1 },
    ...['x', 'y'].flatMap((f) => [NaN, Infinity, -Infinity, '12', null, 1e308].map((v) => ({ ...base, [f]: v }))),
    'raar', null, 5, [town],
  ];
  assert.deepEqual((await places([...broken, castle])).places, [castle], 'kapotte plekken vallen weg, de goede blijft');

  assert.deepEqual((await places([
    { ...castle, name: 'n'.repeat(81), clan: 'c'.repeat(81), kingdomId: 'Bad Id', mine: false },
    { ...castle, clan: 7, mine: 'ja' },
  ])).places, [
    { id: 'castle_b1', name: 'n'.repeat(80), type: 'castle', x: 0, y: 0, clan: 'c'.repeat(80) },
    { id: 'castle_b1', name: 'Uthelaim', type: 'castle', x: 0, y: 0 },
  ], 'tekst afgekapt op 80; fout kingdomId, clan of mine laat alleen dat veld vallen');

  const full = (await places(many(300, (i) => ({ ...castle, id: `p${i}` })))).places;
  assert.deepEqual([full.length, full.at(-1).id], [250, 'p249'], 'hooguit 250 plekken');

  // __proto__ als eigen sleutel: als tekst in de body, want een objectliteraal zet het prototype
  forgetThrottle();
  const raw = JSON.stringify(upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'),
    snapshot: { key: { day: 2 }, world: { places: 'PLEK' } } }))
    .replace('"PLEK"', `[{"__proto__":${JSON.stringify(town)}},{"id":"a","name":"A","type":"town","x":1,"y":2,"__proto__":{"mine":true,"clan":"P"}}]`)
    .replace('"world":{', '"world":{"__proto__":{"places":[]},');
  r = await call('POST', '/v1/ingest', { auth: KEY, body: raw });
  assert.equal(r.status, 200);
  const want = [{ id: 'a', name: 'A', type: 'town', x: 1, y: 2 }];
  r = await call('GET', '/v1/state', { auth: token3 });
  assert.deepEqual(r.data.data.snapshot.world, { places: want }, '__proto__ telt niet mee; blok komt terug via /v1/state');
  assert.equal({}.mine, undefined, 'Object.prototype niet vervuild');
  r = await call('POST', '/v1/share', { auth: token3 });
  r = await call('GET', `/v1/shared/${r.data.token}/state`);
  assert.deepEqual(r.data.data.snapshot.world.places, want, 'places via de deelroute');
  r = await call('DELETE', '/v1/share', { auth: token3 });
}
// handelsroute: party.capacity/weight/x/y/cargo en trade gewicht, coördinaten, hostile
st = await ingestAt({ snapshot: { key: { day: 2 }, party: { troops: 30, roster: [{ name: 'a' }], capacity: 812.6, weight: 143.26, x: 410.46, y: -20.04,
  cargo: [{ item: 'grain', name: 'Grain', count: 40, weight: 1.2345, extra: 1 }, { item: 'Bad Id', name: 'x', count: 1 },
    { item: 'fish', name: 'f'.repeat(90), count: 2 }, { item: 'neg', count: -1 }, { item: 'nul', count: 0 }, { item: 'frac', count: 1.5 },
    { item: 'groot', count: 100001 }, { item: 'nan', count: NaN }, { item: 'txt', count: '5' }, { item: 'w1', count: 1, weight: -1 },
    { item: 'w2', count: 1, weight: 'zwaar' }, { count: 1 }, 'raar', null, [1],
    ...many(60, (i) => ({ item: `c${i}`, name: 'n', count: 1 }))] },
  world: { trade: { items: [{ id: 'grain', name: 'Grain', weight: 10.456 }, { id: 'a', weight: -2 }, { id: 'b', weight: 'x' }, { id: 'c', weight: NaN }],
    towns: [{ id: 'town_a', name: 'A', x: 100.46, y: -5.04, hostile: true }, { id: 'town_b', x: NaN, y: 'x', hostile: 'ja' }, { id: 'town_c', x: Infinity, hostile: false }] } } } });
const pt = st.data.snapshot.party;
const trd = st.data.snapshot.world.trade;
assert.deepEqual([pt.troops, pt.roster.length], [30, 1], 'bestaande partyvelden blijven');
assert.deepEqual([pt.capacity, pt.weight, pt.x, pt.y], [813, 143.3, 410.5, -20], 'party: afgerond');
assert.deepEqual(pt.cargo[0], { item: 'grain', name: 'Grain', count: 40, weight: 1.23 }, 'cargo: goed item, weight 2 decimalen, onbekend veld weg');
assert.deepEqual(pt.cargo[1], { item: 'fish', name: 'f'.repeat(80), count: 2 }, 'cargo: fout id weg, naam hooguit 80');
assert.deepEqual(pt.cargo.slice(2, 4).map((c) => c.item), ['w1', 'w2'], 'cargo: foute count weg, foute weight laat alleen weight weg');
assert.equal(pt.cargo.length, 29, 'hooguit 40 invoeritems, ongeldige vallen weg');
assert.ok(!('weight' in pt.cargo[2]) && !('weight' in pt.cargo[3]), 'negatieve of tekst-weight weg');
st = await ingestAt({ snapshot: { key: { day: 2 }, party: { cargo: many(60, (i) => ({ item: `c${i}`, count: 1 })) } } });
assert.equal(st.data.snapshot.party.cargo.length, 40, 'hooguit 40 cargo-items');
st = await ingestAt({ snapshot: { key: { day: 2 }, party: { capacity: -1, weight: NaN, x: 'a', y: Infinity, cargo: 'tekst' } } });
assert.deepEqual(st.data.snapshot.party, {}, 'party met kapotte waarden: alles weg');
st = await ingestAt({ snapshot: { key: { day: 2 }, party: 'tekst' } });
assert.ok(!('party' in st.data.snapshot), 'party in verkeerde vorm weg');
assert.deepEqual(trd.items, [{ id: 'grain', name: 'Grain', weight: 10.46 }, { id: 'a' }, { id: 'b' }, { id: 'c' }], 'trade items: weight afgerond, kapot weg');
assert.deepEqual(trd.towns, [{ id: 'town_a', name: 'A', x: 100.5, y: -5, hostile: true }, { id: 'town_b' }, { id: 'town_c', hostile: false }], 'trade towns: x, y, hostile, kapot weg');
// traits op lords en hero
{
  const good = { honor: 3, mercy: -3, valor: 0, generosity: 1, calculating: -1 };
  st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa', traits: { ...good, extra: 1 } },
    relations: { lords: [{ name: 'A', traits: good }, { name: 'B', traits: { honor: 4, mercy: -4, valor: 1.5, generosity: '2', calculating: NaN, sneaky: 2 } },
      { name: 'C', traits: {} }, { name: 'D', traits: { foo: 1 } }, { name: 'E', traits: 'tekst' }, { name: 'F', traits: [1, 2] }, { name: 'G' }] } } });
  const lords = st.data.snapshot.relations.lords;
  assert.deepEqual(st.data.snapshot.hero.traits, good, 'hero: goede traits door, onbekende sleutel weg');
  assert.equal(st.data.snapshot.hero.name, 'Adwa');
  assert.deepEqual(lords[0].traits, good, 'lord: -3 en 3 mogen');
  assert.ok(!('traits' in lords[1]), 'buiten bereik, kommagetal, tekst, NaN en onbekende sleutel: alles weg, leeg object weg');
  for (const i of [2, 3, 4, 5, 6]) assert.ok(!('traits' in lords[i]), `lord ${i}: traits weg`);
  st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa', traits: { honor: 9, mercy: 2 } } } });
  assert.deepEqual(st.data.snapshot.hero.traits, { mercy: 2 }, 'hero: alleen geldige waarde blijft');
  st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa', traits: { honor: 9 } } } });
  assert.ok(!('traits' in st.data.snapshot.hero), 'hero: leeg object weg');
}
// fiefs[].explain (mod 0.4.0): alleen de vijf onderdelen, hooguit 20 regels { name, value }, value op 2 decimalen
st = await ingestAt({ snapshot: { key: { day: 2 }, fiefs: [
  { name: 'Usek', loyalty: 55, oud: 'blijft', explain: {
    loyalty: [{ name: 'Base', value: 1.234, icon: 'x' }, { name: 'n'.repeat(90), value: -2.5678 }, { name: 5, value: 3 }, { value: '4' },
      { name: 'Null', value: null }, 'raar', null, [1]],
    security: 'tekst', food: [{ name: 'Grain', value: 0.5 }], prosperity: {}, militia: [], secret: [{ name: 'x', value: 1 }] } },
  { name: 'Zonder' }, 'raar', null, { name: 'Kapot', explain: 'tekst' }, { name: 'Leeg', explain: { loyalty: [{ value: 'x' }], extra: 1 } },
  { name: 'Veel', explain: { loyalty: many(30, (i) => ({ name: `l${i}`, value: i + 1 })) } },
  { name: 'Lijst', explain: [{ name: 'x', value: 1 }] }] } });
const fiefs = st.data.snapshot.fiefs;
assert.deepEqual(fiefs[0], { name: 'Usek', loyalty: 55, oud: 'blijft', explain: {
  loyalty: [{ name: 'Base', value: 1.23 }, { name: 'n'.repeat(80), value: -2.57 }],
  food: [{ name: 'Grain', value: 0.5 }] } }, 'explain: onbekende sleutels, rommelregels en lege onderdelen weg; naam hooguit 80, value 2 decimalen; rest van het fief blijft');
assert.deepEqual(fiefs.slice(1, 6), [{ name: 'Zonder' }, 'raar', null, { name: 'Kapot' }, { name: 'Leeg' }], 'explain zonder geldige regels of in verkeerde vorm weg, rest van het fief blijft');
assert.equal(fiefs[6].explain.loyalty.length, 20, 'hooguit 20 regels per onderdeel');
assert.equal(fiefs[6].explain.loyalty.at(-1).name, 'l19', 'de eerste 20 regels blijven');
assert.deepEqual(fiefs[7], { name: 'Lijst' }, 'explain als lijst weg');
st = await ingestAt({ snapshot: { key: { day: 2 }, fiefs: 'tekst' } });
assert.equal(st.data.snapshot.fiefs, 'tekst', 'fiefs zelf blijft ongemoeid (oud gedrag)');
st = await ingestAt({ snapshot: { key: { day: 2 }, fiefs: many(500, (i) => ({ name: `F${i}` })) } });
assert.equal(st.data.snapshot.fiefs.length, 100, 'hooguit 100 fiefs');
assert.equal(st.data.snapshot.fiefs[99].name, 'F99', 'de eerste 100 blijven');
st = await ingestAt({ snapshot: { key: { day: 2 }, fiefs: [{ name: 'A', explain: { loyalty: [{ value: 1 }, { name: '', value: 2 }, { name: 5, value: 3 }, { name: 'Ok', value: 4 }] } }] } });
assert.deepEqual(st.data.snapshot.fiefs[0].explain, { loyalty: [{ name: 'Ok', value: 4 }] }, 'explain-regel zonder naam valt weg');
{
  const empties = many(20, () => ({ value: 1 }));
  const snapshot = { key: { day: 2 }, fiefs: many(100, (i) => ({ name: `F${i}`, explain: { loyalty: empties, security: empties, food: empties, prosperity: empties, militia: empties } })) };
  const rawBytes = Buffer.byteLength(JSON.stringify(snapshot));
  await ingestAt({ snapshot });
  const stored = sqlite.prepare('SELECT length(CAST(data AS BLOB)) AS n FROM sessions WHERE id = ?').get('20261203-190500-abc123').n;
  assert.ok(stored <= rawBytes, `opgeslagen (${stored}) niet groter dan ruwe invoer (${rawBytes}) bij lege explain-regels`);
}

// recruits en canRecruit bij notabelen, in relations.notables en relations.localNotables
const recOk = [{ name: 'Peasant', tier: 1, index: 0 }, { name: 'Vlandian Recruit', tier: 2, index: 1 }];
const notRows = [
  { name: 'N', relation: 5, secret: 1, canRecruit: 3,
    recruits: [...recOk, { name: 'x'.repeat(90), tier: 11, index: -1 }, { name: 'T', tier: 1.5, index: '2' }, { tier: 'a' }, 'raar', null, [1], { extra: 1 }, { name: 'Zevende', tier: 1, index: 6 }] },
  { name: 'B', recruits: 'tekst', canRecruit: 11 },
  { name: 'C', recruits: [], canRecruit: -1 },
  { name: 'D', recruits: many(10, (i) => ({ name: `r${i}`, tier: i, index: i })), canRecruit: 2.5 },
  { name: 'E', canRecruit: 0, recruits: [{ name: 'z', tier: 10, index: 10 }, { name: 'z0', tier: 0, index: 0 }] },
  { name: 'F', canRecruit: '3', recruits: { name: 'x', tier: 1, index: 0 } }];
const notClean = [
  { name: 'N', relation: 5, canRecruit: 3, recruits: [...recOk, { name: 'x'.repeat(80) }, { name: 'T' }] },
  { name: 'B' }, { name: 'C' },
  { name: 'D', recruits: many(6, (i) => ({ name: `r${i}`, tier: i, index: i })) },
  { name: 'E', canRecruit: 0, recruits: [{ name: 'z', tier: 10, index: 10 }, { name: 'z0', tier: 0, index: 0 }] },
  { name: 'F' }];
st = await ingestAt({ snapshot: { key: { day: 2 }, relations: { notables: notRows, localNotables: [...notRows, ...many(50, (i) => ({ name: `l${i}` }))] } } });
assert.deepEqual(st.data.snapshot.relations.notables, notClean, 'notables: recruits (hooguit 6, name/tier/index) en canRecruit (0..10) gecontroleerd');
assert.deepEqual(st.data.snapshot.relations.localNotables.slice(0, 6), notClean, 'localNotables wordt net zo opgeschoond');
assert.equal(st.data.snapshot.relations.localNotables.length, 40, 'hooguit 40 localNotables');
assert.equal(st.data.snapshot.relations.localNotables.at(-1).name, 'l33', 'de eerste 40 invoerelementen');
st = await ingestAt({ snapshot: { key: { day: 2 }, relations: { localNotables: 'tekst', notables: [{ name: 'N' }] } } });
assert.ok(!('localNotables' in st.data.snapshot.relations), 'localNotables in verkeerde vorm weg');
assert.deepEqual(st.data.snapshot.relations.notables, [{ name: 'N' }], 'notables zonder de nieuwe velden werkt nog');

// snapshot.warStatus: hooguit 20 rijen, alleen bekende velden, getallen eindig en >= 0
const warOk = { id: 'sturgia', name: 'Sturgia', atWar: true, days: 12.34, ourLosses: 100, theirLosses: 250, ourShipLosses: 1, theirShipLosses: 2,
  ourSieges: 3, theirSieges: 4, ourTownSieges: 1, theirTownSieges: 0, tributeTheyPay: 150, tributeWePay: 0, tributeDaysLeft: 20 };
const warPeace = { id: 'battania', name: 'Battania', atWar: false, peaceDays: 5.57, tributeWePay: 50, tributeDaysLeft: 7 };
st = await ingestAt({ snapshot: { key: { day: 2 }, warStatus: [
  { ...warOk, extra: 'weg' }, warPeace,
  { id: 'Bad Id', name: 'x'.repeat(90), atWar: 'yes', days: -1, ourLosses: '5', theirLosses: NaN, ourShipLosses: null, theirShipLosses: Infinity,
    ourSieges: 2.6, theirSieges: -0.4, peaceDays: 1e400, tributeWePay: [1], tributeTheyPay: { a: 1 }, html: '<img>' },
  { id: 'a'.repeat(41) }, 'raar', null, [1], ...many(30, (i) => ({ id: `k${i}` }))] } });
const ws = st.data.snapshot.warStatus;
assert.deepEqual(ws[0], { ...warOk, days: 12.3 }, 'goede rij komt door, days op 1 decimaal, 0 blijft 0, onbekend veld weg');
assert.deepEqual(ws[1], { ...warPeace, peaceDays: 5.6 }, 'vredesrij: peaceDays op 1 decimaal');
assert.deepEqual(ws[2], { name: 'x'.repeat(80), ourSieges: 3 }, 'foute id, types, negatieve en niet-eindige getallen weg');
assert.deepEqual(ws[3], {}, 'id van 41 tekens weg');
assert.equal(ws.length, 20 - 3, 'hooguit 20 invoerrijen, daarna vallen er 3 niet-objecten weg');
assert.deepEqual(ws.at(-1), { id: 'k12' }, 'de eerste 20 invoerrijen blijven (7 vaste + k0..k12)');
for (const bad of ['tekst', 5, { id: 'x' }, null]) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa' }, warStatus: bad } });
  assert.ok(!('warStatus' in st.data.snapshot), `warStatus ${JSON.stringify(bad)} weggelaten`);
}
st = await ingestAt({ snapshot: { key: { day: 2 }, warStatus: [] } });
assert.deepEqual(st.data.snapshot.warStatus, [], 'lege lijst blijft een lege lijst');

st = await ingestAt({ snapshot: { key: { day: 2 }, hero: { name: 'Adwa' }, relations: [1], world: 'tekst', policyInfo: { id: 'x' },
  kingdom: { name: 'K', playerInfluence: '12', policyProposalCost: null }, clan: { name: 'x', role: 'king' } } });
assert.ok(!('relations' in st.data.snapshot) && !('world' in st.data.snapshot) && !('policyInfo' in st.data.snapshot), 'blokken in de verkeerde vorm weg');
assert.deepEqual(st.data.snapshot.kingdom, { name: 'K' }, 'playerInfluence en policyProposalCost in foute vorm weg');
assert.equal(st.data.snapshot.clan.role, undefined, 'onbekende role weg');
assert.equal(st.data.snapshot.hero.name, 'Adwa', 'de rest blijft');
for (const role of ['ruler', 'vassal', 'none']) {
  st = await ingestAt({ snapshot: { key: { day: 2 }, clan: { name: 'x', role } } });
  assert.equal(st.data.snapshot.clan.role, role, `role ${role} mag`);
}

// zware blokken alleen in de nieuwste sessie
{
  const heavy = { key: { day: 3 }, hero: { name: 'Adwa' }, relations: { friends: [{ name: 'F', value: 1 }], lords: [lordOk], notables: [{ name: 'N' }], localNotables: [{ name: 'L', canRecruit: 2 }], counts: { friends: 1 } },
    world: { kingdoms: [{ id: 'vlandia' }] }, policyInfo: [{ id: 'p1' }], finance: { dailyChange: 5 },
    party: { troops: 30, capacity: 500, cargo: [{ item: 'grain', name: 'Grain', count: 4 }] },
    marriage: { married: false, candidates: [{ name: 'Lady', age: 20 }] }, captives: [{ name: 'Cap', ransom: 5 }],
    prisonerHeroes: [{ name: 'Pris', ransom: 7 }] };
  const sess = (id, campaignId) => ({ ...upload().session, id, campaignId, startedAt: Math.floor(Date.now() / 1000) - 50 });
  const dataOf = (page, id) => JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(page, id).data);
  const isHeavy = (d) => !!(d.snapshot.world && d.snapshot.policyInfo && d.snapshot.relations.lords && d.snapshot.relations.notables && d.snapshot.marriage && d.snapshot.captives);
  const up = async (page, key, vh, id, campaignId = 'c1') => {
    sqlite.prepare('UPDATE pages SET last_upload_at = 0 WHERE id = ?').run(page);
    const res = await call('POST', '/v1/ingest', { auth: key, body: upload({ page, viewHash: vh, session: sess(id, campaignId), snapshot: heavy }) });
    assert.equal(res.status, 200);
  };
  const vh1 = viewHash(PAGE, 'nieuw-wachtwoord-1');
  await up(PAGE2, 'Q'.repeat(40), viewHash(PAGE2, 'ander-wachtwoord'), 'HEAVY-P2-0001');
  await up(PAGE, KEY, vh1, 'HEAVY-C2-0001', 'c2');
  await up(PAGE, KEY, vh1, 'HEAVY-A-0001');
  await up(PAGE, KEY, vh1, 'HEAVY-A-0001');
  let a = dataOf(PAGE, 'HEAVY-A-0001');
  assert.ok(a.snapshot.world && a.snapshot.policyInfo && a.snapshot.relations.lords && a.snapshot.relations.notables, 'opnieuw uploaden van dezelfde sessie haalt niets weg');
  const c0 = sqlite.prepare('SELECT total_changes() AS t').get().t;
  await up(PAGE, KEY, vh1, 'HEAVY-B-0001');
  // 1 voor last_upload_at in up(), dan sessie, pagina en alleen de vorige sessie van c1; c2 en sessies zonder blokken niet
  assert.equal(sqlite.prepare('SELECT total_changes() AS t').get().t - c0, 4, 'nieuwe sessie herschrijft alleen de vorige sessie van haar campagne');
  assert.ok(isHeavy(dataOf(PAGE, 'HEAVY-C2-0001')), 'nieuwste sessie van een andere campagne houdt haar blokken');
  a = dataOf(PAGE, 'HEAVY-A-0001');
  assert.equal(a.snapshot.world, undefined, 'vorige sessie: world weg');
  assert.equal(a.snapshot.policyInfo, undefined, 'vorige sessie: policyInfo weg');
  assert.deepEqual(a.snapshot.relations, { friends: [{ name: 'F', value: 1 }], counts: { friends: 1 } }, 'vorige sessie: lords en notables weg, friends en counts blijven');
  assert.deepEqual(a.snapshot.finance, { dailyChange: 5 }, 'vorige sessie: de rest van de snapshot blijft');
  assert.deepEqual(a.snapshot.party, { troops: 30, capacity: 500 }, 'vorige sessie: party.cargo weg, rest van party blijft');
  assert.equal(a.snapshot.hero.name, 'Adwa');
  const b = dataOf(PAGE, 'HEAVY-B-0001');
  assert.equal(b.snapshot.party.cargo.length, 1, 'nieuwste sessie houdt party.cargo');
  assert.equal(a.snapshot.marriage, undefined, 'vorige sessie: marriage weg (HEAVY_PATHS)');
  assert.equal(a.snapshot.captives, undefined, 'vorige sessie: captives weg (HEAVY_PATHS)');
  assert.deepEqual(a.snapshot.prisonerHeroes, [{ name: 'Pris', ransom: 7 }], 'vorige sessie: prisonerHeroes (licht) blijft');
  assert.deepEqual(b.snapshot.marriage, { married: false, candidates: [{ name: 'Lady', age: 20 }] }, 'nieuwste sessie houdt marriage');
  assert.deepEqual(b.snapshot.captives, [{ name: 'Cap', ransom: 5 }], 'nieuwste sessie houdt captives');
  assert.deepEqual(b.snapshot.relations.localNotables, [{ name: 'L', canRecruit: 2 }], 'nieuwste sessie houdt relations.localNotables');
  assert.equal(a.snapshot.relations.localNotables, undefined, 'vorige sessie: relations.localNotables weg (HEAVY_PATHS)');
  assert.ok(isHeavy(b), 'nieuwste sessie houdt alles');
  const p2 = dataOf(PAGE2, 'HEAVY-P2-0001');
  assert.ok(p2.snapshot.world && p2.snapshot.relations.lords && p2.snapshot.marriage && p2.snapshot.captives, 'een andere pagina wordt niet aangeraakt');
  const smA = JSON.parse(sqlite.prepare('SELECT summary FROM sessions WHERE page_id = ? AND id = ?').get(PAGE, 'HEAVY-A-0001').summary);
  assert.equal(smA.character, 'Adwa', 'samenvatting van de vorige sessie blijft');
  // een nieuwe sessie zonder campaignId slankt zoals voorheen alle oudere sessies af
  await up(PAGE, KEY, vh1, 'HEAVY-N-0001', null);
  assert.ok(!isHeavy(dataOf(PAGE, 'HEAVY-C2-0001')) && !isHeavy(dataOf(PAGE, 'HEAVY-B-0001')), 'zonder campagne: alle oudere sessies afgeslankt');
  assert.ok(isHeavy(dataOf(PAGE, 'HEAVY-N-0001')), 'de sessie zonder campagne zelf houdt alles');
  // en een oudere sessie zonder campaignId wordt door een nieuwe campagnesessie afgeslankt
  await up(PAGE, KEY, vh1, 'HEAVY-C3-0001', 'c3');
  assert.ok(!isHeavy(dataOf(PAGE, 'HEAVY-N-0001')), 'oudere sessie zonder campagne afgeslankt');
  assert.ok(isHeavy(dataOf(PAGE, 'HEAVY-C3-0001')));
  sqlite.exec("DELETE FROM sessions WHERE id LIKE 'HEAVY-%'");
  sqlite.prepare("UPDATE pages SET latest_session = '20261203-190500-abc123' WHERE id = ?").run(PAGE2);
}
// latest_session terug naar de sessie waar de tests hieronder van uitgaan
st = await ingestAt({});

// --- lichte uploads ("heavy": false): de dienst houdt de vijf zware blokken van dezelfde sessie vast
{
  const P = 'RRRRRRRRRRRRRRRR', P2 = 'TTTTTTTTTTTTTTTT', K = 'R'.repeat(40), K2 = 'T'.repeat(40);
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%'");
  const blocks = (n) => ({ world: { kingdoms: [{ id: 'vlandia', name: `W${n}` }] }, policyInfo: [{ id: 'p1', name: `Pol${n}` }],
    captives: [{ name: `Cap${n}`, ransom: n }] });
  const full = (n, extra = {}) => ({ key: { day: n, gold: n * 100 }, hero: { name: `H${n}` }, ...blocks(n),
    relations: { friends: [{ name: `F${n}`, value: 1 }], lords: [{ name: `Lord${n}`, relation: n }], notables: [{ name: `Not${n}` }], localNotables: [{ name: `Loc${n}` }] },
    party: { troops: n, cargo: [{ item: 'grain', name: 'Grain', count: n }] }, ...extra });
  // Wat de mod bij een lichte upload stuurt: alles behalve de vijf blokken.
  const slim = (n, extra = {}) => {
    const s = full(n, extra);
    delete s.world; delete s.policyInfo; delete s.captives;
    s.relations = { friends: s.relations.friends, localNotables: s.relations.localNotables };
    return { ...s, ...extra };
  };
  const send = async ({ id, campaignId = 'c1', snapshot, heavy, page = P, key = K, events = [] }) => {
    sqlite.prepare('UPDATE pages SET last_upload_at = 0 WHERE id = ?').run(page);
    const before = sqlite.prepare('SELECT total_changes() AS t').get().t;
    const res = await call('POST', '/v1/ingest', { auth: key, body: upload({ page, viewHash: viewHash(page, PASS),
      session: { ...upload().session, id, campaignId, events }, snapshot, ...(heavy === undefined ? {} : { heavy }) }) });
    assert.equal(res.status, 200);
    res.data.written = sqlite.prepare('SELECT total_changes() AS t').get().t - before;
    return res.data;
  };
  const snapOf = (id, page = P) => JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(page, id).data).snapshot;
  const five = (s) => ({ world: s.world, policyInfo: s.policyInfo, captives: s.captives, lords: s.relations?.lords, notables: s.relations?.notables });
  const none = { world: undefined, policyInfo: undefined, captives: undefined, lords: undefined, notables: undefined };
  const hasNone = (s) => assert.deepEqual(five(s), none);

  // vol, dan licht: de blokken blijven, de rest ververst
  assert.equal((await send({ id: 'LIGHT-A-0001', snapshot: full(1) })).heavy, true, 'volle upload: heavy true');
  const first = five(snapOf('LIGHT-A-0001'));
  let res = await send({ id: 'LIGHT-A-0001', snapshot: slim(2), heavy: false, events: [{ type: 'battle', result: 'won' }] });
  assert.equal(res.heavy, true, 'licht na vol: de dienst heeft de blokken nog');
  assert.equal(res.written, 2, 'licht: alleen sessie en pagina, geen extra rijen');
  let s = snapOf('LIGHT-A-0001');
  assert.deepEqual(five(s), first, 'de vijf blokken zijn die van de volle upload');
  assert.deepEqual([s.key.day, s.hero.name, s.party.troops, s.party.cargo[0].count, s.relations.friends[0].name, s.relations.localNotables[0].name],
    [2, 'H2', 2, 2, 'F2', 'Loc2'], 'de rest is ververst');
  const row = sqlite.prepare('SELECT data, summary FROM sessions WHERE page_id = ? AND id = ?').get(P, 'LIGHT-A-0001');
  assert.equal(JSON.parse(row.data).session.events.length, 1);
  assert.deepEqual([JSON.parse(row.summary).battles, JSON.parse(row.summary).end.day], [1, 2], 'samenvatting ververst');
  await send({ id: 'LIGHT-A-0001', snapshot: slim(3), heavy: false });
  assert.deepEqual(five(snapOf('LIGHT-A-0001')), first, 'ook na meer lichte uploads');

  // licht met toch een blok: genegeerd, wat er staat blijft
  res = await send({ id: 'LIGHT-A-0001', snapshot: full(4), heavy: false });
  assert.equal(res.heavy, true);
  assert.deepEqual(five(snapOf('LIGHT-A-0001')), first, 'meegestuurde blokken in een lichte upload tellen niet');

  // daarna weer vol: vervangt
  await send({ id: 'LIGHT-A-0001', snapshot: full(5) });
  s = snapOf('LIGHT-A-0001');
  assert.deepEqual([s.world.kingdoms[0].name, s.policyInfo[0].name, s.captives[0].name, s.relations.lords[0].name, s.relations.notables[0].name],
    ['W5', 'Pol5', 'Cap5', 'Lord5', 'Not5']);

  // heavy met rare waarden is een volle upload
  for (const heavy of [true, 0, null, 'false', '', {}, []]) {
    res = await send({ id: 'LIGHT-A-0001', snapshot: slim(6), heavy });
    assert.equal(res.heavy, true, `heavy ${JSON.stringify(heavy)} is vol`);
    hasNone(snapOf('LIGHT-A-0001'));
    await send({ id: 'LIGHT-A-0001', snapshot: full(5) });
  }

  // zonder relations in de lichte upload: lords en notables blijven toch, er komt niets anders bij
  const noRel = slim(7); delete noRel.relations;
  await send({ id: 'LIGHT-A-0001', snapshot: noRel, heavy: false });
  assert.deepEqual(snapOf('LIGHT-A-0001').relations, { lords: [{ name: 'Lord5', relation: 5 }], notables: [{ name: 'Not5' }] });

  // ontbrekende blokken blijven ontbreken en worden geen null
  await send({ id: 'LIGHT-M-0001', campaignId: 'm', snapshot: { key: { day: 1 }, world: {}, captives: [] } });
  res = await send({ id: 'LIGHT-M-0001', campaignId: 'm', snapshot: { key: { day: 2 } }, heavy: false });
  assert.equal(res.heavy, true);
  assert.deepEqual(snapOf('LIGHT-M-0001'), { key: { day: 2 }, world: {}, captives: [] }, 'geen policyInfo, geen relations, geen null');

  // licht zonder eerdere rij
  res = await send({ id: 'LIGHT-X-0001', campaignId: 'x', snapshot: full(8), heavy: false });
  assert.equal(res.heavy, false, 'nieuwe rij: de mod moet alles sturen');
  hasNone(snapOf('LIGHT-X-0001'));
  res = await send({ id: 'LIGHT-X-0001', campaignId: 'x', snapshot: slim(9), heavy: false });
  assert.equal(res.heavy, false, 'zolang er geen volle upload was blijft het false');
  hasNone(snapOf('LIGHT-X-0001'));

  // twee campagnes, en licht na een nieuwe sessie: niets van een andere sessie, niets afgeslankt tot de volle upload
  await send({ id: 'LIGHT-A-0001', snapshot: full(10) });
  await send({ id: 'LIGHT-C-0001', campaignId: 'c2', snapshot: full(11) });
  res = await send({ id: 'LIGHT-B-0001', snapshot: slim(12), heavy: false });
  assert.equal(res.heavy, false);
  hasNone(snapOf('LIGHT-B-0001'));
  assert.equal(snapOf('LIGHT-A-0001').world.kingdoms[0].name, 'W10', 'een lichte upload slankt de vorige sessie niet af');
  res = await send({ id: 'LIGHT-B-0001', snapshot: full(13) });
  assert.equal(res.heavy, true);
  hasNone(snapOf('LIGHT-A-0001'));
  assert.equal(snapOf('LIGHT-A-0001').party.cargo, undefined, 'de eerste volle upload van de nieuwe sessie slankt alsnog af');
  assert.equal(snapOf('LIGHT-C-0001').world.kingdoms[0].name, 'W11', 'de andere campagne houdt haar blokken');
  res = await send({ id: 'LIGHT-B-0001', snapshot: full(13) });
  assert.equal(res.written, 2, 'volgende volle upload herschrijft geen andere sessie');
  res = await send({ id: 'LIGHT-C-0001', campaignId: 'c2', snapshot: slim(14), heavy: false });
  assert.equal(snapOf('LIGHT-C-0001').relations.lords[0].name, 'Lord11', 'eigen blokken van c2');
  res = await send({ id: 'LIGHT-A-0001', snapshot: slim(15), heavy: false });
  assert.equal(res.heavy, false, 'afgeslankte sessie: de mod moet alles sturen');
  hasNone(snapOf('LIGHT-A-0001'));
  // zelfde sessie-id onder een andere campagne: niet oppakken
  res = await send({ id: 'LIGHT-C-0001', campaignId: 'c9', snapshot: slim(16), heavy: false });
  assert.equal(res.heavy, false);
  hasNone(snapOf('LIGHT-C-0001'));

  // twee pagina's met dezelfde sessie-id
  res = await send({ id: 'LIGHT-B-0001', snapshot: slim(17), heavy: false, page: P2, key: K2 });
  assert.equal(res.heavy, false, 'een andere pagina levert niets');
  hasNone(snapOf('LIGHT-B-0001', P2));
  assert.equal(snapOf('LIGHT-B-0001').world.kingdoms[0].name, 'W13', 'en blijft zelf heel');
  r = await call('POST', '/v1/ingest', { auth: K2, body: upload({ page: P, viewHash: viewHash(P, PASS), heavy: false }) });
  assert.equal(r.status, 403, 'verkeerde sleutel blijft geweigerd');

  // state, campagne en deellink geven de samengevoegde sessie
  sqlite.exec(`UPDATE sessions SET updated_at = updated_at - 100 WHERE page_id = '${P}'`); // anders gelijkspel binnen één seconde
  await send({ id: 'LIGHT-B-0001', snapshot: slim(18), heavy: false });
  const tok = (await call('POST', '/v1/login', { body: { page: P, password: PASS }, ip: '7.7.7.7' })).data.token;
  const link = (await call('POST', '/v1/share', { auth: tok })).data.token;
  for (const [path, auth] of [['/v1/state', tok], ['/v1/state?campaign=c1', tok], ['/v1/session?id=LIGHT-B-0001', tok], [`/v1/shared/${link}/state`]]) {
    const snap = (await call('GET', path, { auth })).data.data.snapshot;
    assert.deepEqual([snap.key.day, snap.world.kingdoms[0].name, snap.relations.lords[0].name], [18, 'W13', 'Lord13'], path);
  }
  await call('DELETE', '/v1/page', { auth: tok });
  sqlite.exec(`DELETE FROM sessions WHERE page_id = '${P2}'`);
  sqlite.exec(`DELETE FROM pages WHERE id = '${P2}'`);
}
// kaartcoordinaten: |waarde| <= 100000, anders valt het veld weg (bij places de hele plek)
{
  const at = (x, y) => ({ id: 'a', name: 'A', type: 'town', x, y });
  st = await ingestAt({ snapshot: { key: { day: 2 }, party: { troops: 1, x: 100000, y: -100001 },
    world: { places: [at(100000, -100000), at(100000.01, 0), at(0, -1e300), at(1e300, 0)],
      clans: [{ id: 'a', x: -100000, y: 100000 }, { id: 'b', x: 100001, y: 1e300 }],
      trade: { towns: [{ id: 't', x: 100000, y: -100000 }, { id: 'u', x: -100000.5, y: 1e300 }] } } } });
  assert.deepEqual(st.data.snapshot.party, { troops: 1, x: 100000 });
  assert.deepEqual(st.data.snapshot.world.places, [at(100000, -100000)]);
  assert.deepEqual(st.data.snapshot.world.clans, [{ id: 'a', x: -100000, y: 100000 }, { id: 'b' }]);
  assert.deepEqual(st.data.snapshot.world.trade.towns, [{ id: 't', x: 100000, y: -100000 }, { id: 'u' }]);
}

// --- te diep geneste JSON en te grote opgeslagen data
{
  const P = 'VVVVVVVVVVVVVVVV', K = 'V'.repeat(40), SID = 'LIMIT-0001';
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%'");
  const body = (over = {}, session = {}) => upload({ page: P, viewHash: viewHash(P, PASS), session: { ...upload().session, id: SID, events: [], ...session }, snapshot: { key: { day: 1 } }, ...over });
  const post = (b) => call('POST', '/v1/ingest', { auth: K, body: b });
  const forget = () => sqlite.prepare('UPDATE pages SET last_upload_at = 0 WHERE id = ?').run(P);
  const send = async (b) => { forget(); return post(b); };
  const stored = () => sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(P, SID).data;
  const writes = () => sqlite.prepare('SELECT total_changes() AS t').get().t;
  // n lijsten in elkaar, als tekst: JSON.stringify kan 100.000 niveaus niet aan
  const nest = (n) => '['.repeat(n) + ']'.repeat(n);
  const withRaw = (b, raw) => JSON.stringify(b).replace('"@@"', () => raw);
  const places = {
    // [waar, hoeveel niveaus er al boven zitten (data = 1), bouwer]
    'onbekend snapshotveld': [2, (raw) => withRaw(body({ snapshot: { x: '@@' } }), raw)],
    'sleutel die op een prototype lijkt': [2, (raw) => withRaw(body({ snapshot: { toString: '@@' } }), raw)],
    '__proto__': [2, (raw) => withRaw(body({ snapshot: { zz: '@@' } }), raw).replace('"zz"', '"__proto__"')],
    'clan': [3, (raw) => withRaw(body({ snapshot: { clan: { extra: '@@' } } }), raw)],
    'fiefs': [4, (raw) => withRaw(body({ snapshot: { fiefs: [{ extra: '@@' }] } }), raw)],
    'party': [3, (raw) => withRaw(body({ snapshot: { party: { roster: '@@' } } }), raw)],
    'session.start': [2, (raw) => withRaw(body({}, { start: '@@' }), raw)],
    'session.events': [3, (raw) => withRaw(body({}, { events: ['@@'] }), raw)],
    'session.series': [3, (raw) => withRaw(body({}, { series: ['@@'] }), raw)],
  };
  assert.equal((await send(body())).status, 200);
  for (const [name, [above, make]] of Object.entries(places)) {
    const clean = stored();
    for (const n of [33 - above, 1100, 100000]) {
      const res = await send(make(nest(n)));
      assert.equal(res.status, 400, `${name}: ${n} niveaus te diep`);
      assert.equal(res.data.error, 'te diep geneste JSON');
    }
    assert.equal(stored(), clean, `${name}: niets opgeslagen`);
    assert.equal((await send(make(nest(32 - above)))).status, 200, `${name}: precies 32 niveaus mag`);
    assert.equal((await send(body())).status, 200, `${name}: daarna gaat alles gewoon door`);
  }

  // een late weigering laat de rem lopen: 1 rij, en de volgende poging stopt bij 429
  assert.equal((await send(body())).status, 200);
  sqlite.prepare('UPDATE sessions SET updated_at = 1000 WHERE page_id = ?').run(P);
  forget();
  let w = writes();
  r = await post(withRaw(body({ snapshot: { x: '@@' } }), nest(1100)));
  assert.equal(r.status, 400);
  assert.equal(writes() - w, 1, 'alleen last_upload_at');
  w = writes();
  r = await post(withRaw(body({ snapshot: { x: '@@' } }), nest(1100)));
  assert.equal(r.status, 429, 'direct herhalen wordt geremd');
  assert.equal(writes() - w, 0);
  const tok = (await call('POST', '/v1/login', { body: { page: P, password: PASS }, ip: '8.8.8.8' })).data.token;
  assert.equal((await call('GET', '/v1/state', { auth: tok })).data.lastUploadAt, 1000, 'de site ziet de tijd van de data, niet van de geweigerde upload');

  // grootte: 1e20 is 4 tekens in de invoer en 21 bij het opslaan; é is 1 teken en 2 bytes
  const MAX = 560 * 1024;
  const bytes = () => Buffer.byteLength(stored());
  // 40 x 500 binnen de rijgrens van de snapshot; de opvulling in de sessie, want die wordt niet afgekapt.
  const grow = '[' + Array(40).fill('[' + Array(500).fill('1e20').join(',') + ']').join(',') + ']';
  const pad = (fill, lang) => withRaw(body({ snapshot: { big: '@@' } }, { start: { pad: fill.repeat(lang) } }), grow);
  for (const fill of ['a', 'é']) {
    assert.equal((await send(pad(fill, 0))).status, 200);
    const step = Buffer.byteLength(fill);
    let lang = Math.floor((MAX - bytes()) / step);
    assert.equal((await send(pad(fill, lang))).status, 200, `net onder de grens (${fill})`);
    assert.ok(bytes() <= MAX && bytes() > MAX - step, `${bytes()} bytes opgeslagen`);
    const clean = stored();
    assert.ok(Buffer.byteLength(pad(fill, lang + 1)) < 400 * 1024, 'invoer ruim binnen MAX_BODY');
    r = await send(pad(fill, lang + 1));
    assert.equal(r.status, 413, `net erboven (${fill})`);
    assert.equal(stored(), clean, 'niets opgeslagen');
    w = writes();
    assert.equal((await post(pad(fill, lang + 1))).status, 429, 'ook na 413 loopt de rem');
    assert.equal(writes() - w, 0);
  }
  // kapotte UTF-8: elke byte wordt bij het opslaan 3 bytes
  const bad = Buffer.from(JSON.stringify(body({}, { start: { pad: '~'.repeat(200000) } })));
  for (let i = 0; i < bad.length; i++) if (bad[i] === 126) bad[i] = 255;
  assert.equal((await send(bad)).status, 413, 'kapotte UTF-8 telt in bytes van de opslag');
  // een upload op de grens van de mod (480 kB) past ruim
  const full = body({}, { start: { pad: 'é'.repeat(239 * 1024) } });
  assert.equal((await send(full)).status, 413, 'ongecomprimeerd boven MAX_BODY');
  forget();
  r = await call('POST', '/v1/ingest', { auth: K, headers: GZ, body: gzipSync(JSON.stringify(full)) });
  assert.equal(r.status, 200, '480 kB (limiet van de mod) past');
  assert.ok(bytes() < 480 * 1024);
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);
  sqlite.prepare('DELETE FROM pages WHERE id = ?').run(P);
}

st = await ingestAt({});

// --- portret van de hoofdheld
const jpeg = (n = 1000) => { const b = new Uint8Array(n).fill(7); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
const b64 = (b) => Buffer.from(b).toString('base64');
const pq = (page = PAGE, campaign = 'c1') => `/v1/portrait?page=${page}&campaign=${campaign}`;
const putP = (o = {}) => call('PUT', o.q || pq(), { body: o.body ?? jpeg(), auth: o.auth ?? KEY, type: 'image/jpeg' });
const storedPortrait = (page = PAGE) => sqlite.prepare('SELECT portrait FROM pages WHERE id = ?').get(page).portrait;
const pagesBefore = sqlite.prepare('SELECT COUNT(*) AS c FROM pages').get().c;
r = await call('PUT', pq(), { body: jpeg(), type: 'image/jpeg' });
assert.equal(r.status, 401, 'portret zonder sleutel');
r = await putP({ q: '/v1/portrait?page=abc&campaign=c1' });
assert.equal(r.status, 400, 'ongeldige paginacode bij portret');
r = await putP({ q: pq(PAGE, '') });
assert.equal(r.status, 400, 'lege campagne');
r = await putP({ q: pq(PAGE, 'x'.repeat(81)) });
assert.equal(r.status, 400, 'te lange campagne');
r = await putP({ auth: 'Z'.repeat(40) });
assert.equal(r.status, 403, 'verkeerde sleutel bij portret');
const wrongKeyMsg = r.data.error;
r = await putP({ q: pq('ZZZZZZZZZZZZZZZY') });
assert.equal(r.status, 403, 'onbekende pagina bij portret');
assert.equal(r.data.error, wrongKeyMsg, 'zelfde melding voor onbekende pagina en foute sleutel');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM pages').get().c, pagesBefore, 'portretroute maakt geen pagina aan');
r = await putP({ body: jpeg(60 * 1024 + 1) });
assert.equal(r.status, 413, 'portret te groot (eerlijke Content-Length)');
{ // gelogen Content-Length: de echte lengte telt (aanroepbaar zonder fetch-regels van Request)
  const lie = (body, len) => worker.fetch({ method: 'PUT', url: `https://api.test${pq()}`,
    headers: new Headers({ Authorization: `Bearer ${KEY}`, 'Content-Length': String(len) }),
    body: new Response(body).body }, env);
  assert.equal((await lie(jpeg(61 * 1024), 100)).status, 413, 'portret te groot (gelogen Content-Length)');
  assert.equal((await lie(jpeg(60 * 1024 + 1), 0)).status, 413, 'te groot met Content-Length 0');
}
r = await putP({ body: new TextEncoder().encode('GIF89a nope nope') });
assert.equal(r.status, 400, 'geen JPEG');
r = await putP({ body: new Uint8Array(0) });
assert.equal(r.status, 400, 'leeg portret');
assert.equal(storedPortrait(), null, 'afgewezen uploads laten niets achter');
env.PAUSED = '1';
r = await putP();
assert.equal(r.status, 503, 'noodrem geldt ook voor portretten');
assert.ok(Number(r.headers.get('Retry-After')) > 0);
env.PAUSED = '0';
const mine = jpeg(60 * 1024); // precies op de grens
r = await putP({ body: mine });
assert.equal(r.status, 200, 'goed portret van precies 60 kB');
assert.deepEqual(r.data, { ok: true });
assert.equal(storedPortrait(), b64(mine), 'opgeslagen als base64');
r = await putP({ body: jpeg(3000) });
assert.equal(r.status, 429, 'tweede portret direct erna geremd');
assert.ok(Number(r.headers.get('Retry-After')) > 0 && Number(r.headers.get('Retry-After')) <= 600);
assert.equal(storedPortrait(), b64(mine), 'geremd portret overschrijft niet');

r = await call('POST', '/v1/share', { auth: token3 });
const shareP = r.data.token;
r = await call('GET', '/v1/state', { auth: token3 });
assert.equal(r.data.portrait, b64(mine), 'portret in /v1/state');
assert.equal(r.data.data.session.campaignId, 'c1', 'data blijft meekomen');
assert.ok(r.data.lastUploadAt > 0);
r = await call('GET', `/v1/shared/${shareP}/state`);
assert.equal(r.data.portrait, b64(mine), 'portret via deellink');
r = await call('GET', '/v1/state?campaign=c1', { auth: token3 });
assert.equal(r.data.portrait, b64(mine), 'portret bij ?campaign= van de juiste campagne');
r = await call('GET', '/v1/state?campaign=c2', { auth: token3 });
assert.equal(r.status, 200);
assert.equal(r.data.portrait, undefined, 'andere campagne krijgt geen portret');
assert.equal(r.data.data.snapshot.hero.name, 'Tweede');
r = await call('GET', `/v1/shared/${shareP}/state?campaign=c2`);
assert.equal(r.data.portrait, b64(mine), 'campaign wisselt de campagne van de deellink niet');
assert.equal(r.data.data.snapshot.hero.name, 'Adwa');
r = await call('GET', '/v1/state?campaign=c1', { auth: token3 });
assert.ok(!('empty' in r.data), 'c1 bestaat');
r = await call('GET', '/v1/sessions', { auth: token3 });
assert.ok(!JSON.stringify(r.data).includes(b64(mine).slice(0, 40)), 'portret zit niet in de sessielijst');
r = await call('GET', '/v1/session?id=20261203-190500-abc123', { auth: token3 });
assert.ok(!JSON.stringify(r.data).includes(b64(mine).slice(0, 40)), 'portret zit niet in een sessie');

// overschrijven na de rem; een nieuwe campagne vervangt het portret
sqlite.exec('UPDATE pages SET portrait_at = portrait_at - 601');
const second = jpeg(2000);
r = await putP({ q: pq(PAGE, 'c2'), body: second });
assert.equal(r.status, 200, 'na 10 minuten mag het weer');
assert.equal(storedPortrait(), b64(second), 'overschreven, niet bijgehouden');
r = await call('GET', '/v1/state?campaign=c1', { auth: token3 });
assert.equal(r.data.portrait, undefined, 'portret van c2 staat niet bij c1');
r = await call('GET', '/v1/state?campaign=c2', { auth: token3 });
assert.equal(r.data.portrait, b64(second), 'portret van c2 staat bij c2');
r = await call('GET', `/v1/shared/${shareP}/state`);
assert.deepEqual(Object.keys(r.data), ['lastUploadAt', 'data'], 'portret van een andere campagne komt niet mee via de deellink');
r = await call('GET', '/v1/state?campaign=' + 'x'.repeat(81), { auth: token3 });
assert.equal(r.status, 400);

// de andere pagina ziet niets, ook niet met dezelfde campagne-id
r = await call('GET', '/v1/state', { auth: token2 });
assert.equal(r.status, 200);
assert.equal(r.data.portrait, undefined, 'andere pagina ziet het portret niet');
r = await call('GET', '/v1/state?campaign=c2', { auth: token2 });
assert.equal(r.data.portrait, undefined, 'andere pagina ziet het portret niet met campagne');
r = await call('POST', '/v1/share', { auth: token2 });
r = await call('GET', `/v1/shared/${r.data.token}/state`);
assert.equal(r.data.portrait, undefined, 'deellink van de andere pagina toont het portret niet');
// pagina 2 mag met haar eigen sleutel haar eigen portret zetten, en dat raakt pagina 1 niet
r = await putP({ q: pq(PAGE2, 'c1'), auth: 'Q'.repeat(40), body: jpeg(500) });
assert.equal(r.status, 200);
assert.equal(storedPortrait(), b64(second), 'portret van pagina 1 ongemoeid');
r = await putP({ q: pq(PAGE2, 'c1'), auth: KEY, body: jpeg(500) });
assert.equal(r.status, 403, 'sleutel van pagina 1 werkt niet op pagina 2');
r = await call('DELETE', '/v1/share', { auth: token2 });
// ingest raakt het portret niet
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1') }) });
assert.equal(r.status, 200);
assert.equal(storedPortrait(), b64(second), 'een upload van de stand wist het portret niet');
r = await call('DELETE', '/v1/share', { auth: token3 });

// --- deellink: D1 knipt de snapshot uit de rij; waarden, dode links en kapotte rijen
{
  const P = 'SSSSSSSSSSSSSSS3', K = 'S'.repeat(40);
  const send = async (snapshot, pass = PASS) => {
    forgetThrottle();
    const res = await call('POST', '/v1/ingest', { auth: K, body: upload({ page: P, viewHash: viewHash(P, pass), snapshot }) });
    assert.equal(res.status, 200);
  };
  const login = async (pass = PASS) => (await call('POST', '/v1/login', { body: { page: P, password: pass }, ip: '5.5.5.5' })).data.token;
  const fetchText = async (path, auth) => {
    const res = await worker.fetch(new Request(`https://api.test${path}`, { headers: auth ? { Authorization: `Bearer ${auth}` } : {} }), env);
    return { status: res.status, text: await res.text() };
  };
  const odd = JSON.parse('{"nums":[0,-0,1.5,0.1,1e21,1e-7,123456789012345678,9007199254740993,1.7976931348623157e308,5e-324,-12.25],' +
    '"nul":null,"ja":true,"nee":false,"leeg":[],"niks":{},"nest":[[],[{}],[null]],' +
    '"tekst":"é € 😀 \\u0000 \\n \\t \\" \\\\ / \\u2028 \\ud800 </script>","sleutel é \\" .$[0]":1,' +
    '"__proto__":{"a":1},"hero":{"__proto__":"x","name":"Ödön"}}');
  await send(odd);
  let tok = await login();
  const newLink = async () => (await call('POST', '/v1/share', { auth: tok })).data.token;
  let link = await newLink();
  const own = await fetchText('/v1/state', tok);
  const pub = await fetchText(`/v1/shared/${link}/state`);
  assert.equal(pub.status, 200);
  const snapText = (t) => JSON.stringify(JSON.parse(t).data.snapshot);
  assert.equal(snapText(pub.text), snapText(own.text), 'getallen, null, lege lijsten, unicode en __proto__ gelijk aan de gewone state');
  assert.ok(Object.hasOwn(JSON.parse(pub.text).data.snapshot, '__proto__'));
  assert.ok(pub.text.includes('9007199254740992') && pub.text.includes('1e+21'), 'getallen letterlijk zoals opgeslagen');

  const dead = async (l, why) => {
    const res = await call('GET', `/v1/shared/${l}/state`);
    assert.equal(res.status, 404, why);
    assert.deepEqual(Object.keys(res.data), ['error'], why);
  };
  const old = link;
  link = await newLink();
  await dead(old, 'na een nieuwe link');
  await call('DELETE', '/v1/share', { auth: tok });
  await dead(link, 'na uitzetten');
  link = await newLink();
  await send(odd, 'ander-wachtwoord-9');
  await dead(link, 'na een nieuw wachtwoord');
  tok = await login('ander-wachtwoord-9');
  link = await newLink();

  // het wachtwoord wisselt tussen de tokencontrole en het opslaan van de link: geen link, 401
  {
    const prepare = DB.prepare;
    const before = sqlite.prepare('SELECT share_hash FROM pages WHERE id = ?').get(P).share_hash;
    let swapped = false;
    DB.prepare = (sql) => {
      if (sql.startsWith('UPDATE pages SET share_hash = ?')) {
        sqlite.prepare('UPDATE pages SET view_hash = ? WHERE id = ?').run(viewHash(P, 'derde-wachtwoord-3'), P);
        swapped = true;
      }
      return prepare(sql);
    };
    try { r = await call('POST', '/v1/share', { auth: tok }); } finally { DB.prepare = prepare; }
    assert.ok(swapped, 'de wissel zat ertussen');
    assert.equal(r.status, 401);
    assert.deepEqual(Object.keys(r.data), ['error'], 'geen token in het antwoord');
    assert.equal(sqlite.prepare('SELECT share_hash FROM pages WHERE id = ?').get(P).share_hash, before, 'niets geschreven');
    sqlite.prepare('UPDATE pages SET view_hash = ? WHERE id = ?').run(viewHash(P, 'ander-wachtwoord-9'), P);
  }

  // geen of kapotte snapshot: leeg, geen 500
  const stored = sqlite.prepare('SELECT data, summary FROM sessions WHERE page_id = ?').get(P);
  const broken = ['{kapot', '', '[]', 'null', '5', '{}', '{"snapshot":null}', '{"snapshot":[1]}', '{"snapshot":"tekst"}', '{"snapshot":7}', '{"session":{"events":[]}}'];
  for (const data of broken) {
    sqlite.prepare('UPDATE sessions SET data = ? WHERE page_id = ?').run(data, P);
    const res = await call('GET', `/v1/shared/${link}/state`);
    assert.deepEqual([res.status, res.data], [200, { empty: true }], `data = ${data}`);
    assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(res.headers.get('Cache-Control'), 'private, max-age=30');
  }
  sqlite.prepare('UPDATE sessions SET data = ?, summary = ? WHERE page_id = ?').run(stored.data, '{kapot', P);
  r = await call('GET', `/v1/shared/${link}/state`);
  assert.equal(r.status, 200, 'kapotte samenvatting: wel de stand, geen portret');
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);
  assert.deepEqual((await call('GET', `/v1/shared/${link}/state`)).data, { empty: true }, 'sessie weg');
  sqlite.prepare('UPDATE pages SET latest_session = NULL WHERE id = ?').run(P);
  assert.deepEqual((await call('GET', `/v1/shared/${link}/state`)).data, { empty: true }, 'zonder upload');
  await call('DELETE', '/v1/page', { auth: tok });
  await dead(link, 'na wissen van de pagina');
}

// --- mod 0.9.1: werkplaatsen
{
  const long = 'n'.repeat(90);
  const BADNUM = ['5', -1, 1e300, NaN, null, true, {}, [1]];
  const good = { category: 'clay', name: 'Clay', count: 2, items: ['clay'] };
  const line = (over = {}) => ({ speed: 2.5, inputs: [good], outputs: [{ category: 'pottery', name: 'Pottery', count: 1 }], ...over });
  const type = { id: 'wood_workshoptype', name: 'Wood Workshop', cost: 13000, lines: [line()] };
  const up = async (world, extra = {}) => (await ingestAt({ snapshot: { key: { day: 2 }, world, ...extra } })).data.snapshot;
  const types = async (list) => (await up({ workshopTypes: list })).world.workshopTypes;

  assert.deepEqual(await types([type]), [type], 'goede soort komt ongewijzigd door');
  for (const bad of ['x', 7, null, {}]) assert.equal(await types(bad), undefined, 'geen lijst: veld weg');
  assert.deepEqual(await types([null, 5, 'x', [], {}, { ...type, id: undefined }, { ...type, id: 'Bad Id' }, { ...type, id: 'x'.repeat(41) }]), [], 'zonder geldig id weg');
  assert.equal((await types(many(40, (i) => ({ id: `t${i}` })))).length, 30, 'hooguit 30 soorten');
  for (const bad of [...BADNUM, 1.5]) assert.equal('cost' in (await types([{ ...type, cost: bad }]))[0], false, `cost ${bad}`);
  assert.equal((await types([{ ...type, name: long, evil: 1 }]))[0].name.length, 80);
  assert.equal('evil' in (await types([{ ...type, evil: 1 }]))[0], false);
  for (const bad of ['x', {}, null, 3]) assert.equal('lines' in (await types([{ ...type, lines: bad }]))[0], false);
  assert.equal((await types([{ ...type, lines: many(30, () => line()) }]))[0].lines.length, 20, 'hooguit 20 lijnen');

  // speed en idleDays zijn NN (elk eindig getal >= 0), dus 1e300 mag daar
  const BADNN = BADNUM.filter((v) => v !== 1e300);
  const lines = async (list) => (await types([{ ...type, lines: list }]))[0].lines;
  for (const bad of BADNN) assert.deepEqual(await lines([line({ speed: bad })]), [], `speed ${bad}`);
  const badGoods = [null, 5, [], { ...good, category: undefined }, { ...good, category: 'Bad Id' }, { ...good, count: undefined },
    ...[...BADNUM, 1.5].map((count) => ({ ...good, count }))];
  for (const side of ['inputs', 'outputs']) {
    for (const bad of badGoods) assert.deepEqual(await lines([line({ [side]: [good, bad] })]), [], `${side} ${JSON.stringify(bad)}: hele lijn weg`);
    for (const bad of [undefined, null, 'x', {}, many(7, () => good)]) assert.deepEqual(await lines([line({ [side]: bad })]), [], `${side}: geen lijst of te veel`);
    assert.equal((await lines([line({ [side]: many(6, () => good) })]))[0][side].length, 6);
  }
  assert.deepEqual(await lines([null, 'x', line({ inputs: [{ category: 'X' }] }), line()]), [line()], 'de goede lijn blijft');
  const [l] = await lines([line({ inputs: [
    { ...good, name: long, items: many(12, (i) => `i${i}`) }, { ...good, items: ['Bad Id', 5, null] }, { ...good, items: 'clay' }, { category: 'clay', count: 0, extra: 1 }] })]);
  assert.deepEqual([l.inputs[0].name.length, l.inputs[0].items.length], [80, 8]);
  assert.deepEqual(l.inputs.slice(1), [{ category: 'clay', name: 'Clay', count: 2 }, { category: 'clay', name: 'Clay', count: 2 }, { category: 'clay', count: 0 }], 'items mag ontbreken');

  // __proto__ geeft niets door en vervuilt niets
  forgetThrottle();
  const rawBody = JSON.stringify(upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'), snapshot: { key: { day: 2 }, world: { workshopTypes: 'T' }, workshops: 'W' } }))
    .replace('"T"', `[{"__proto__":{"id":"a"}},{"id":"b","__proto__":{"cost":1},"lines":[{"__proto__":{"speed":1},"inputs":[],"outputs":[]}]}]`)
    .replace('"W"', `[{"town":"X","__proto__":{"typeId":"smithy","expense":-1}}]`);
  r = await call('POST', '/v1/ingest', { auth: KEY, body: rawBody });
  assert.equal(r.status, 200);
  const snap = (await call('GET', '/v1/state', { auth: token3 })).data.data.snapshot;
  assert.deepEqual(snap.world.workshopTypes, [{ id: 'b', lines: [] }]);
  assert.deepEqual([snap.workshops[0].town, Object.hasOwn(snap.workshops[0], 'typeId'), ({}).typeId], ['X', false, undefined]);

  // eigen werkplaatsen: alleen de nieuwe velden worden gecontroleerd
  const own = { type: 'Brewery', town: 'Varcheg', profit: 0, capital: 5000, typeId: 'brewery', initialCapital: 10000, lowLimit: 5000, expense: 100,
    idleDays: 2.5, toWarehouse: 0.5, rebellious: false, inputsInMarket: true, inputsFromWarehouse: false };
  const shops = async (list) => (await up(undefined, { workshops: list })).workshops;
  assert.deepEqual(await shops([own]), [own]);
  assert.deepEqual(await shops([{ ...own, toWarehouse: 0, idleDays: 0, expense: 0 }, { ...own, toWarehouse: 1 }]),
    [{ ...own, toWarehouse: 0, idleDays: 0, expense: 0 }, { ...own, toWarehouse: 1 }]);
  const BAD = {
    typeId: ['Bad Id', 'x'.repeat(41), 7, null, {}], initialCapital: [...BADNUM, 1.5], lowLimit: [...BADNUM, 1.5], expense: [...BADNUM, 1.5],
    idleDays: BADNN, toWarehouse: ['0.5', -0.1, 1.01, 1e300, NaN, null, true, {}], rebellious: ['true', 1, 0, null, {}],
    inputsInMarket: ['false', 1, null, []], inputsFromWarehouse: ['false', 0, null, {}],
  };
  for (const [f, values] of Object.entries(BAD)) {
    for (const bad of values) {
      const { [f]: gone, ...rest } = own;
      assert.deepEqual(await shops([{ ...own, [f]: bad }]), [rest], `${f} = ${JSON.stringify(bad)}`);
    }
  }
  assert.deepEqual(await shops([null, 'x', { iets: 'ouds' }]), [null, 'x', { iets: 'ouds' }], 'de rest blijft zoals het komt');
  assert.equal(await shops('geen lijst'), 'geen lijst');

  // grenzen op het aantal rijen
  for (const [f, max] of [['members', 500], ['caravans', 200], ['workshops', 200]]) {
    const rows = (n) => many(n, (i) => ({ name: `n${i}` }));
    assert.equal((await up(undefined, { [f]: rows(max) }))[f].length, max, `${f}: ${max} mag`);
    const cut = (await up(undefined, { [f]: rows(max + 50) }))[f];
    assert.deepEqual([cut.length, cut[max - 1].name], [max, `n${max - 1}`], `${f}: de eerste ${max} blijven`);
    for (const other of ['x', null, {}]) assert.deepEqual((await up(undefined, { [f]: other }))[f], other, `${f}: geen lijst blijft`);
  }
  const fiefs = (await up(undefined, { fiefs: [{ name: 'a', villages: many(30, (i) => ({ name: `v${i}`, income: 'x' })) }, { villages: 'x' }] })).fiefs;
  assert.deepEqual([fiefs[0].villages.length, fiefs[0].villages[19], fiefs[1].villages], [20, { name: 'v19' }, 'x']);

  // een lichte upload krijgt workshopTypes uit de vorige volle terug
  forgetThrottle();
  const vh = viewHash(PAGE, 'nieuw-wachtwoord-1');
  await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: vh, snapshot: { key: { day: 3 }, world: { workshopTypes: [type] }, workshops: [own] } }) });
  forgetThrottle();
  r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: vh, heavy: false, snapshot: { key: { day: 4 }, workshops: [{ ...own, idleDays: 9 }] } }) });
  assert.equal(r.data.heavy, true);
  const after = (await call('GET', '/v1/state', { auth: token3 })).data.data.snapshot;
  assert.deepEqual([after.key.day, after.world.workshopTypes, after.workshops[0].idleDays], [4, [type], 9]);
}

// --- grenzen op wat ongewijzigd doorgaat: lange teksten en lange lijsten
{
  const x = (n) => 'x'.repeat(n);
  const snap = async (over) => (await ingestAt({ snapshot: { key: { day: 2 }, ...over } })).data.snapshot;

  const normal = { key: { day: 2, date: x(200) }, hero: { name: x(200), skills: many(500, (i) => ({ id: `s${i}`, value: i })) },
    clan: { name: x(200) }, kingdom: { name: 'K', ruler: 'R' }, wars: many(500, () => ({ name: 'W' })), policies: ['A'], decisions: [], nieuw: null, los: 'tekst' };
  assert.equal(JSON.stringify(await snap(normal)), JSON.stringify(normal), 'op de grens komt alles er byte voor byte gelijk uit');

  let out = await snap({ hero: { name: x(400000) } });
  assert.equal(out.hero.name, x(200));
  out = await snap({ clan: { name: x(201), kingdom: x(5000) }, kingdom: { name: x(5000), ruler: x(5000), rulingClan: x(5000) },
    party: { army: x(5000), roster: [{ name: x(5000) }] }, fiefs: [{ name: x(5000), villages: [{ name: x(5000) }] }],
    policies: [x(5000)], onbekend: x(5000) });
  for (const v of [out.clan.name, out.clan.kingdom, out.kingdom.name, out.kingdom.ruler, out.kingdom.rulingClan, out.party.army,
    out.party.roster[0].name, out.fiefs[0].name, out.fiefs[0].villages[0].name, out.policies[0], out.onbekend]) assert.equal(v, x(200));

  out = await snap({ wars: many(8000, (i) => ({ name: `w${i}` })), warPairs: many(900, () => ({ a: 'a', b: 'b' })), quests: many(600, () => ({})),
    policies: many(600, () => 'p'), decisions: many(600, () => 1), onbekend: { diep: many(600, () => 0) }, hero: { skills: many(600, () => ({})) } });
  for (const list of [out.wars, out.warPairs, out.quests, out.policies, out.decisions, out.onbekend.diep, out.hero.skills]) assert.equal(list.length, 500);
  assert.equal(out.wars[499].name, 'w499', 'de eerste 500 blijven');

  // __proto__ als eigen veld wordt ook afgekapt en vervuilt niets
  forgetThrottle();
  const raw = JSON.stringify(upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'), snapshot: { key: { day: 2 }, hero: 'H' } }))
    .replace('"H"', `{"__proto__":"${x(900)}"}`);
  r = await call('POST', '/v1/ingest', { auth: KEY, body: raw });
  assert.equal(r.status, 200);
  out = (await call('GET', '/v1/state', { auth: token3 })).data.data.snapshot;
  assert.equal(Object.getOwnPropertyDescriptor(out.hero, '__proto__').value, x(200));
}

// --- een pagina blokkeren (door de beheerder, in D1)
{
  const P = 'BBBBBBBBBBBBBBB4', K = 'B'.repeat(40), vh = viewHash(P, PASS);
  const body = upload({ page: P, viewHash: vh });
  const unthrottle = () => sqlite.prepare('UPDATE pages SET last_upload_at = ? WHERE id = ? AND last_upload_at > ?').run(Math.floor(Date.now() / 1000) - 60, P, Math.floor(Date.now() / 1000) - 30);
  const send = (key = K) => { unthrottle(); return call('POST', '/v1/ingest', { auth: key, body }); };
  const login = (password = PASS) => call('POST', '/v1/login', { body: { page: P, password }, ip: '2.2.2.2' });
  const portrait = () => call('PUT', `/v1/portrait?page=${P}&campaign=c1`, { auth: K, body: Uint8Array.from([0xff, 0xd8, 0xff, 1]), type: 'image/jpeg' });
  const row = () => sqlite.prepare('SELECT * FROM pages WHERE id = ?').get(P);
  const block = (on) => sqlite.prepare('UPDATE pages SET blocked = ? WHERE id = ?').run(on, P);
  const changes = () => sqlite.prepare('SELECT total_changes() AS t').get().t;
  const MESSAGE = { error: 'This page has been blocked by the service owner.' };
  const refused = async (res, why, extra) => { const r2 = await res; assert.deepEqual([r2.status, r2.data], [403, { ...MESSAGE, ...extra }], why); };
  // code staat alleen op de upload van de mod; inloggen en portret blijven zoals ze waren
  const CODE = { code: 'blocked' };

  assert.equal((await send()).status, 200);
  assert.equal(row().blocked, 0);
  const tok = (await login()).data.token;
  const link = (await call('POST', '/v1/share', { auth: tok })).data.token;
  assert.equal((await call('GET', `/v1/shared/${link}/state`)).status, 200);
  await call('PUT', '/v1/notes', { auth: tok, body: { notes: 'N' } });

  block(1);
  unthrottle();
  const before = changes();
  r = await call('GET', `/v1/shared/${link}/state`);
  assert.equal(r.status, 404, 'deellink dicht');
  await refused(send(), 'upload', CODE);
  await refused(portrait(), 'portret');
  await refused(login(), 'inloggen');
  assert.equal(changes(), before, 'geweigerd schrijft niets');
  assert.deepEqual((await send('F'.repeat(40))).data, { error: 'uploadsleutel hoort niet bij deze pagina', code: 'key' }, 'een vreemde hoort niets over de blokkade');
  assert.equal((await login('fout-wachtwoord')).status, 401);
  block(0);
  assert.equal((await call('GET', `/v1/shared/${link}/state`)).status, 200, 'vrijgeven herstelt de link');

  // wissen mag, maar de rij blijft als blokkade
  block(1);
  await portrait();
  assert.equal((await call('DELETE', '/v1/page', { auth: tok })).status, 200);
  const left = row();
  assert.deepEqual([left.blocked, left.notes, left.portrait, left.share_hash, left.latest_session, left.view_hash], [1, '', null, null, null, '']);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM sessions WHERE page_id = ?').get(P).c, 0);
  assert.equal((await call('GET', '/v1/state', { auth: tok })).status, 401, 'token dood na wissen');
  await refused(send(), 'opnieuw uploaden met dezelfde paginacode', CODE);
  assert.equal((await send('F'.repeat(40))).status, 403, 'een andere sleutel neemt de code niet over');
  assert.equal((await login()).status, 401);
  block(0);
  assert.equal((await send()).status, 200, 'na vrijgeven kan de eigenaar verder');
  assert.equal((await login()).status, 200);

  // een wissel tussen de controle en het schrijven: de database beslist
  const during = async (start, change, request) => {
    const prepare = DB.prepare;
    let done = false;
    DB.prepare = (sql) => {
      if (!done && sql.startsWith(start)) { done = true; change(); }
      return prepare(sql);
    };
    try { return await request(); } finally { DB.prepare = prepare; assert.ok(done, `de wissel zat ertussen: ${start}`); }
  };
  const tok3 = (await login()).data.token;
  sqlite.prepare('UPDATE pages SET portrait = NULL, portrait_at = NULL WHERE id = ?').run(P);
  await refused(during('UPDATE pages SET portrait = ?', () => block(1), portrait), 'blokkade tijdens een portret');
  assert.equal(row().portrait, null, 'niets opgeslagen');
  block(0);
  r = await during('UPDATE pages SET portrait = ?', () => sqlite.prepare('UPDATE pages SET portrait_at = ? WHERE id = ?').run(Math.floor(Date.now() / 1000), P), portrait);
  assert.equal(r.status, 429, 'een gelijktijdig portret blijft 429');

  await call('PUT', '/v1/notes', { auth: tok3, body: { notes: 'VOOR' } });
  r = await during('UPDATE pages SET notes', () => sqlite.prepare('UPDATE pages SET view_hash = ? WHERE id = ?').run(viewHash(P, 'nieuw-wachtwoord-4'), P),
    () => call('PUT', '/v1/notes', { auth: tok3, body: { notes: 'NA' } }));
  assert.deepEqual([r.status, row().notes], [401, 'VOOR'], 'oud token schrijft geen notities na de wissel');
  sqlite.prepare('UPDATE pages SET view_hash = ? WHERE id = ?').run(vh, P);

  r = await during('DELETE FROM sessions', () => block(1), () => call('DELETE', '/v1/page', { auth: tok3 }));
  assert.equal(r.status, 200);
  assert.deepEqual([row() && row().blocked, row() && row().notes, row() && row().view_hash], [1, '', ''], 'blokkade tijdens het wissen blijft staan');
  block(0);
  assert.equal((await send()).status, 200);

  // de nachtelijke opruiming: inhoud weg, blokkade blijft, en daarna schrijft ze niets meer
  const tok2 = (await login()).data.token;
  await call('PUT', '/v1/notes', { auth: tok2, body: { notes: 'OUD' } });
  block(1);
  sqlite.prepare('UPDATE pages SET last_upload_at = 1 WHERE id = ?').run(P);
  await worker.scheduled({}, env);
  assert.deepEqual([row().blocked, row().notes, row().view_hash], [1, '', '']);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM sessions WHERE page_id = ?').get(P).c, 0);
  const t = changes();
  await worker.scheduled({}, env);
  assert.equal(changes(), t);
  sqlite.prepare('DELETE FROM pages WHERE id = ?').run(P);
}

// --- de migratie op een bestaande database geeft dezelfde tabel als schema.sql
{
  const file = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  const schema = file('./schema.sql');
  const old = new DatabaseSync(':memory:');
  old.exec(schema.replace(/,(\s*--[^\n]*)?\n\s*blocked [^\n]*/, '$1'));
  const columns = (db) => db.prepare("SELECT name, type, \"notnull\", dflt_value FROM pragma_table_info('pages')").all();
  assert.ok(!columns(old).some((c) => c.name === 'blocked'));
  old.exec("INSERT INTO pages (id, upload_hash, view_hash, created_at, last_upload_at) VALUES ('a', 'u', 'v', 1, 1)");
  old.exec(file('./migrations/0002_blocked.sql'));
  assert.deepEqual(columns(old), columns(sqlite));
  assert.equal(old.prepare('SELECT blocked FROM pages').get().blocked, 0, 'bestaande pagina is niet geblokkeerd');
}

// --- rem per netwerk: IPv6 telt per /64
{
  const P = 'CCCCCCCCCCCCCCC5', K = 'C'.repeat(40);
  forgetThrottle();
  await call('POST', '/v1/ingest', { auth: K, body: upload({ page: P, viewHash: viewHash(P, PASS) }) });
  const key = async (ip) => {
    sqlite.exec("DELETE FROM limits WHERE key LIKE 'lf:%'");
    const res = await call('POST', '/v1/login', { body: { page: P, password: 'fout' }, ip });
    assert.equal(res.status, 401, String(ip));
    return sqlite.prepare('SELECT key FROM limits WHERE key LIKE ?').get(`lf:${P}:%`).key;
  };
  const same = async (list, why) => { const out = []; for (const ip of list) out.push(await key(ip)); assert.equal(new Set(out).size, 1, why); };
  const differ = async (list, why) => { const out = []; for (const ip of list) out.push(await key(ip)); assert.equal(new Set(out).size, list.length, why); };
  await same(['2001:db8:1:2::1', '2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:0DB8:0001:0002::', '2001:db8:1:2:0:0:1.2.3.4', '2001:db8:1:2::1%eth0'], 'zelfde /64');
  await differ(['2001:db8:1:2::1', '2001:db8:1:3::1', '2001:db8::1', '::1:2:3:4:5', '1.2.3.4', '1.2.3.5'], 'ander /64 of ander IPv4');
  await same(['1.2.3.4', '::ffff:1.2.3.4', '0:0:0:0:0:ffff:1.2.3.4'], 'IPv4 in IPv6-vorm');
  await same(['::1', '::2', '::'], 'zelfde /64 aan het begin');
  await differ(['vreemd', ':::', '1:2:3', '2001:db8::1::2', 'g::1', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7::8', 'x'.repeat(50)], 'geen adres: telt als zichzelf');
  await same(['', '   ', 'onbekend'], 'zonder adres');
  // ook de rem op nieuwe pagina's: vijf adressen uit hetzelfde /64 en dan is het op
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%'");
  const make = (i, ip) => call('POST', '/v1/ingest', { auth: K, ip, body: upload({ page: `NNNNNNNNNNNNNNN${i}`, viewHash: viewHash(P, PASS) }) });
  for (let i = 2; i < 7; i++) assert.equal((await make(i, `2001:db8:9:9::${i}`)).status, 200);
  assert.equal((await make(7, '2001:db8:9:9:ffff::1')).status, 429, 'zesde pagina uit hetzelfde /64');
  assert.equal((await make(7, '2001:db8:9:a::1')).status, 200);
  sqlite.exec("DELETE FROM sessions WHERE page_id LIKE 'NNNN%' OR page_id = 'CCCCCCCCCCCCCCC5'");
  sqlite.exec("DELETE FROM pages WHERE id LIKE 'NNNN%' OR id = 'CCCCCCCCCCCCCCC5'");
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%' OR key LIKE 'lf:%'");
}

// --- volle stand in delen (/v1/ingest/part)
{
  const P = 'DDDDDDDDDDDDDDD6', K = 'D'.repeat(40), vh = viewHash(P, PASS);
  const P2 = 'EEEEEEEEEEEEEEE7', K2 = 'E'.repeat(40);
  const lord = (n) => ({ name: `Lord${n}`, relation: n, settlement: 'é', traits: { honor: 1 }, rommel: 1 });
  const full = (n) => ({
    key: { day: n }, hero: { name: 'H' },
    relations: { friends: [{ name: 'f' }], lords: [lord(n)], notables: [{ name: `Not${n}` }] },
    captives: [{ name: `Cap${n}` }], policyInfo: [{ id: 'p', name: `Pol${n}` }],
    world: { kingdoms: [{ name: `W${n}`, wars: ['a'] }], rules: { kingdomMinTier: n } },
  });
  const core = ({ world, captives, policyInfo, relations: { lords, notables, ...relations }, ...rest }) => ({ ...rest, relations });
  const ORDER = ['lords-a', 'lords-b', 'world-a', 'world-b'];
  // Zoals de mod ze maakt: de lords in twee helften.
  const slices = (s) => {
    const half = Math.ceil((s.relations.lords?.length ?? 0) / 2);
    const { trade, wanderers, towns, ...rest } = s.world;
    return {
      'lords-a': { relations: { lords: s.relations.lords?.slice(0, half) }, policyInfo: s.policyInfo },
      'lords-b': { relations: { lords: s.relations.lords?.slice(half) }, captives: s.captives },
      'world-a': { world: { trade, wanderers, towns } },
      'world-b': { world: rest, relations: { notables: s.relations.notables } },
    };
  };
  const later = () => sqlite.prepare('UPDATE pages SET last_upload_at = last_upload_at - 60 WHERE id IN (?, ?)').run(P, P2);
  const send = async (id, snapshot, { heavy = false, campaignId = 'c1', page = P, key = K } = {}) => {
    later();
    const res = await call('POST', '/v1/ingest', { auth: key, body: upload({ page, viewHash: viewHash(page, PASS),
      session: { ...upload().session, id, campaignId }, snapshot, ...(heavy === null ? {} : { heavy }) }) });
    assert.equal(res.status, 200);
    return res.data;
  };
  const part = (id, name, snapshot, { campaign = 'c1', page = P, key = K, body, gzip = false } = {}) => {
    const json = body ?? JSON.stringify({ schema: 1, snapshot });
    return call('POST', `/v1/ingest/part?page=${page}&session=${id}&campaign=${campaign}&part=${name}`,
      { auth: key, body: gzip ? gzipSync(json) : json, headers: gzip ? { 'Content-Encoding': 'gzip' } : {} });
  };
  const sendParts = async (id, s, names = ORDER, opts) => { for (const name of names) assert.equal((await part(id, name, slices(s)[name], opts)).status, 200, `${id} ${name}`); };
  const row = (id, page = P) => sqlite.prepare('SELECT data, updated_at FROM sessions WHERE page_id = ? AND id = ?').get(page, id);
  const data = (id, page = P) => JSON.parse(row(id, page).data);
  const snap = (id, page = P) => data(id, page).snapshot;
  const changes = () => sqlite.prepare('SELECT total_changes() AS t').get().t;
  const world = (n) => ({ kingdoms: [{ name: `W${n}`, wars: ['a'] }], clans: [{ id: 'c', x: 1.5 }], places: [], rules: { kingdomMinTier: n },
    wanderers: [{ name: 'w "\\ é 😀' }], workshopTypes: [], trade: { items: [{ id: 'grain' }], towns: [] }, tournaments: [], issues: [], towns: [{ town: 't' }], workshopSlots: { owned: n } });
  const stand = (n, lords = 5) => ({ ...full(n), world: world(n), relations: { ...full(n).relations, lords: many(lords, (i) => lord(n * 100 + i)) } });

  // dezelfde stand als één volle upload
  for (const lords of [5, 1, 0, 600]) {
    const id = `PART-A-${String(lords).padStart(4, '0')}`;
    await send(`PART-R-${lords}00000`, stand(1, lords), { heavy: null, page: P2, key: K2 });
    const want = snap(`PART-R-${lords}00000`, P2);
    assert.equal(want.relations.lords.length, lords);
    assert.deepEqual(await send(id, core(stand(1, lords))), { ok: true, minInterval: 25, heavy: false, parts: true });
    await sendParts(id, stand(1, lords), ORDER, { gzip: lords === 600 });
    assert.deepEqual(snap(id), want, `${lords} lords: samen gelijk aan een volle upload`);
    assert.equal(data(id).staged, undefined);
  }
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);

  // elk deel schrijft één rij; de site ziet pas iets nieuws als de stand compleet is
  await send('PART-A-0001', core(stand(1)));
  sqlite.prepare('UPDATE sessions SET updated_at = 1 WHERE page_id = ?').run(P);
  for (const name of ORDER) {
    assert.equal(row('PART-A-0001').updated_at, 1, `voor ${name}`);
    const before = changes();
    r = await part('PART-A-0001', name, slices(stand(1))[name]);
    assert.deepEqual([r.status, r.data], [200, { ok: true }], name);
    assert.equal(changes() - before, 1, `${name} schrijft één rij`);
  }
  assert.ok(row('PART-A-0001').updated_at > 1);
  const first = snap('PART-A-0001');
  assert.equal((await send('PART-A-0001', core(stand(1)))).heavy, true);
  assert.deepEqual(snap('PART-A-0001'), first, 'een volgende kern houdt de blokken');
  assert.equal(data('PART-A-0001').parts, undefined);

  // half verstuurd: de oude lords blijven heel, niet gehalveerd
  let before = changes();
  await sendParts('PART-A-0001', stand(2), ['lords-a']);
  assert.deepEqual(snap('PART-A-0001').relations.lords, first.relations.lords);
  assert.equal(snap('PART-A-0001').policyInfo[0].name, 'Pol2');
  await sendParts('PART-A-0001', stand(2), ['lords-b']);
  assert.deepEqual(snap('PART-A-0001').relations.lords.map((l) => l.name), ['Lord200', 'Lord201', 'Lord202', 'Lord203', 'Lord204']);
  assert.equal(snap('PART-A-0001').world.kingdoms[0].name, 'W1');
  // een volgende kern na een halve set: opnieuw vanaf het eerste deel
  await send('PART-A-0001', core(stand(3)));
  assert.equal(snap('PART-A-0001').relations.lords[0].name, 'Lord200');
  assert.equal((await part('PART-A-0001', 'world-a', slices(stand(3))['world-a'])).status, 409, 'niet halverwege beginnen');
  await sendParts('PART-A-0001', stand(3));

  // de rem: elk deel één keer per kern, op volgorde, zonder schrijfactie, ook niet voor een kapotte body
  before = changes();
  for (const name of ORDER) {
    r = await part('PART-A-0001', name, null, { body: '{kapot' });
    assert.equal(r.status, 429, 'geweigerd voor de body gelezen wordt');
    assert.equal(r.headers.get('Retry-After'), '25');
  }
  await send('PART-A-0001', core(stand(3)));
  before = changes();
  for (const name of ORDER.slice(1)) assert.equal((await part('PART-A-0001', name, null, { body: '{kapot' })).status, 409, `${name} voor zijn beurt`);
  assert.equal(changes(), before);

  // een deel vervangt zijn blokken: wat ontbreekt gaat weg, wat niet bij het deel hoort telt niet
  const junk = { hero: { name: 'INDRINGER' }, key: { day: 999 } };
  r = await part('PART-A-0001', 'lords-a', { ...junk, relations: { lords: [lord(7)], friends: [{ name: 'INDRINGER' }], notables: [] }, captives: [], world: {} });
  assert.equal(r.status, 200);
  assert.equal((await part('PART-A-0001', 'lords-b', junk)).status, 200);
  assert.equal((await part('PART-A-0001', 'world-a', junk)).status, 200);
  assert.equal((await part('PART-A-0001', 'world-b', { ...junk, world: { rules: { kingdomMinTier: 8 }, trade: {} } })).status, 200);
  const s = snap('PART-A-0001');
  assert.deepEqual([s.relations.lords.map((l) => l.name), 'rommel' in s.relations.lords[0], s.relations.notables, s.captives, s.policyInfo, s.relations.friends[0].name, s.hero.name, s.key.day, s.world],
    [['Lord7'], false, undefined, undefined, undefined, 'f', 'H', 3, { rules: { kingdomMinTier: 8 } }]);

  // niet meer dan 600 lords, ook als een mod meer in een helft stopt
  await send('PART-A-0001', core(stand(4)));
  await part('PART-A-0001', 'lords-a', { relations: { lords: many(600, () => ({ name: 'a' })) } });
  await part('PART-A-0001', 'lords-b', { relations: { lords: many(600, () => ({ name: 'b' })) } });
  assert.equal(snap('PART-A-0001').relations.lords.length, 600);

  // een nieuwe sessie: de vorige houdt haar blokken tot de laatste van de vier binnen is
  await send('PART-B-0001', core(stand(5)));
  await sendParts('PART-B-0001', stand(5), ORDER.slice(0, 3));
  assert.equal(snap('PART-A-0001').relations.lords.length, 600, 'nog niet afgeslankt');
  before = changes();
  await sendParts('PART-B-0001', stand(5), ['world-b']);
  assert.equal(changes() - before, 2, 'het deel en de vorige sessie');
  assert.deepEqual([snap('PART-A-0001').world, snap('PART-A-0001').captives, snap('PART-A-0001').relations.lords], [undefined, undefined, undefined]);
  await send('PART-B-0001', core(stand(5)));
  await sendParts('PART-B-0001', stand(5), ORDER.slice(0, 3));
  before = changes();
  await sendParts('PART-B-0001', stand(5), ['world-b']);
  assert.equal(changes() - before, 1, 'daarna niet meer');

  // zonder relations of world in de kern maken de delen het blok aan
  await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
  await sendParts('PART-C-0001', stand(6), ORDER, { campaign: 'c2' });
  assert.deepEqual(Object.keys(snap('PART-C-0001').relations).sort(), ['lords', 'notables']);
  assert.equal(snap('PART-C-0001').world.trade.items[0].id, 'grain');
  assert.equal(snap('PART-B-0001').world.kingdoms[0].name, 'W5', 'andere campagne blijft');

  // alleen de laatst geüploade sessie van dezelfde campagne
  before = changes();
  const a1 = slices(stand(6))['lords-a'];
  assert.equal((await part('PART-B-0001', 'lords-a', a1)).status, 409, 'niet de laatste sessie');
  assert.equal((await part('PART-Z-0001', 'lords-a', a1)).status, 409, 'onbekende sessie');
  assert.equal((await part('PART-C-0001', 'lords-a', a1)).status, 409, 'andere campagne');
  assert.equal(changes(), before);

  // sleutel, pagina, blokkade, noodrem, vorm
  const q = { campaign: 'c2' };
  await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
  const p1 = (o = {}, name = 'lords-a') => part('PART-C-0001', name, a1, { ...q, ...o });
  before = changes();
  const WRONG = { error: 'uploadsleutel hoort niet bij deze pagina', code: 'key' };
  assert.deepEqual((await p1({ key: 'F'.repeat(40) })).data, WRONG);
  assert.deepEqual((await p1({ page: 'QQQQQQQQQQQQQQQ2' })).data, WRONG, 'onbekende pagina: zelfde antwoord');
  assert.equal((await p1({ key: 'F'.repeat(40) })).status, 403);
  assert.equal((await p1({ key: K2 })).status, 403, 'sleutel van een andere pagina');
  assert.equal((await p1({ key: 'kort' })).status, 401);
  assert.equal((await p1({ page: 'QQQQQQQQQQQQQQQ2' })).status, 403);
  assert.equal((await p1({ page: 'x' })).status, 400);
  assert.equal((await part('x', 'lords-a', a1, q)).status, 400);
  assert.equal((await p1({ campaign: 'x'.repeat(81) })).status, 400);
  for (const name of ['', 'lords', '__proto__', 'toString']) assert.equal((await p1({}, name)).status, 400, `deel ${name}`);
  sqlite.prepare('UPDATE pages SET blocked = 1 WHERE id = ?').run(P);
  before = changes();
  r = await p1();
  assert.deepEqual([r.status, r.data], [403, { error: 'This page has been blocked by the service owner.', code: 'blocked' }]);
  assert.deepEqual((await p1({ key: 'F'.repeat(40) })).data, WRONG, 'een vreemde hoort niets over de blokkade');
  sqlite.prepare('UPDATE pages SET blocked = 0 WHERE id = ?').run(P);
  env.PAUSED = '1';
  assert.equal((await p1()).status, 503);
  env.PAUSED = '0';
  // een geweigerde body zet de rem: 1 rij, daarna geen enkel deel meer van deze kern, zonder lezen
  const huge = { relations: { lords: many(300, () => ({ name: 'é'.repeat(80), clan: 'é'.repeat(80), kingdom: 'é'.repeat(80), settlement: 'é'.repeat(80) })) },
    policyInfo: many(100, () => ({ secondaryEffects: 'é'.repeat(600) })) };
  assert.ok(Buffer.byteLength(JSON.stringify(huge)) > 256 * 1024);
  const bad = [['{kapot', 400], ['[]', 400], ['{"snapshot":{}}', 400], ['{"schema":2,"snapshot":{}}', 400], ['{"schema":1}', 400],
    ['{"schema":1,"snapshot":[]}', 400], ['x'.repeat(400 * 1024 + 1), 413], [JSON.stringify({ schema: 1, snapshot: huge }), 413, true]];
  for (const [body, status, gzip] of bad) {
    await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
    const stored = JSON.stringify(snap('PART-C-0001'));
    before = changes();
    assert.equal((await p1({ body, gzip })).status, status, body.slice(0, 40));
    assert.equal(changes() - before, 1, 'alleen het merkteken');
    for (let i = 0; i < 3; i++) {
      r = await p1({ body, gzip });
      assert.deepEqual([r.status, r.headers.get('Retry-After')], [429, '25']);
    }
    assert.equal((await part('PART-C-0001', 'lords-b', null, { ...q, body: '{kapot' })).status, 429, 'ook de volgende delen');
    assert.equal(changes() - before, 1);
    assert.deepEqual([data('PART-C-0001').staged, JSON.stringify(snap('PART-C-0001'))], [undefined, stored], 'niets opgeslagen');
  }
  // gelijktijdig: ze lazen allemaal de rem van vóór de weigering, maar samen schrijven ze 1 rij
  await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
  before = changes();
  const real = DB.prepare;
  let waiting = [];
  DB.prepare = (sql) => {
    const stmt2 = real(sql);
    if (!sql.includes("AS parts FROM sessions")) return stmt2;
    return { ...stmt2, bind: (...a) => { const s2 = stmt2.bind(...a); return { ...s2, first: async () => {
      const row = await s2.first();
      await new Promise((go) => { waiting.push(go); if (waiting.length === 10) waiting.forEach((f) => f()); });
      return row;
    } }; } };
  };
  try {
    const same = await Promise.all(many(10, () => p1({ body: '{kapot' })));
    assert.deepEqual(same.map((x) => x.status), many(10, () => 400), 'alle tien lazen de rem van voor de weigering');
  } finally { DB.prepare = real; }
  assert.equal(changes() - before, 1);
  await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
  assert.equal((await p1()).status, 200, 'na de volgende kern mag het weer');
  await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });

  // blokkade tussen de controle en het schrijven
  const prepare = DB.prepare;
  DB.prepare = (sql) => { if (sql.startsWith('UPDATE sessions SET data')) sqlite.prepare('UPDATE pages SET blocked = 1 WHERE id = ?').run(P); return prepare(sql); };
  try { r = await p1(); } finally { DB.prepare = prepare; }
  assert.equal(r.status, 429);
  assert.equal(data('PART-C-0001').staged, undefined);
  sqlite.prepare('UPDATE pages SET blocked = 0 WHERE id = ?').run(P);

  // --- een late weigering sluit een nieuwere kern niet af
  for (const sent of [['lords-a'], []]) {
    await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
    // de oude kern is van eerder: twee kernen in dezelfde seconde kan niet door de rem van 25 s
    sqlite.prepare('UPDATE pages SET last_upload_at = last_upload_at - 100 WHERE id = ?').run(P);
    for (const name of sent) assert.equal((await part('PART-C-0001', name, a1, q)).status, 200);
    const name = ORDER[sent.length];
    const prep2 = DB.prepare;
    let done = false;
    DB.prepare = (sql) => {
      const stmt2 = prep2(sql);
      if (done || !sql.startsWith("UPDATE sessions SET data = json_set(data, '$.parts'")) return stmt2;
      done = true;
      return { ...stmt2, bind: (...args) => { const s2 = stmt2.bind(...args); return { ...s2, run: async () => {
        // terwijl de weigering onderweg is: een nieuwe kern, met haar eerste deel
        await send('PART-C-0001', { key: { day: 5 } }, { campaignId: 'c2' });
        assert.equal((await part('PART-C-0001', 'lords-a', a1, q)).status, 200);
        return s2.run();
      } }; } };
    };
    try { r = await part('PART-C-0001', name, null, { ...q, body: '{kapot' }); } finally { DB.prepare = prep2; }
    assert.deepEqual([r.status, done], [400, true]);
    assert.equal((await part('PART-C-0001', 'lords-b', a1, q)).status, 200, `de nieuwe kern loopt door (${name})`);
  }

  // --- wat er tussen de controle en het schrijven van world-b kan gebeuren
  const fresh = async () => {
    sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);
    await send('PART-O-0001', core(stand(1)), { campaignId: 'c1' });
    await sendParts('PART-O-0001', stand(1));
    await send('PART-N-0001', core(stand(2)));
    await sendParts('PART-N-0001', stand(2), ORDER.slice(0, 3));
  };
  const during = async (change, request) => {
    const batch = DB.batch;
    let done = false;
    DB.batch = async (list) => { if (!done) { done = true; await change(); } return batch(list); };
    try { return await request(); } finally { DB.batch = batch; assert.ok(done); }
  };
  const worldB = () => part('PART-N-0001', 'world-b', slices(stand(2))['world-b']);
  const whole = (id) => [snap(id).world?.kingdoms?.[0].name, snap(id).relations.lords?.length, snap(id).captives?.[0].name];

  // de kern van een nieuwere sessie: dit deel telt niet meer en slankt niets af
  await fresh();
  r = await during(() => send('PART-X-0001', stand(3), { heavy: null }), worldB);
  assert.equal(r.status, 429);
  assert.deepEqual(whole('PART-X-0001'), ['W3', 5, 'Cap3'], 'de nieuwste sessie houdt haar blokken');
  assert.deepEqual(whole('PART-O-0001'), [undefined, undefined, undefined], 'die had de volle upload al afgeslankt');
  // een nieuwe kern van dezelfde sessie: 0 rijen, dus ook niet afslanken
  await fresh();
  r = await during(() => send('PART-N-0001', core(stand(2))), worldB);
  assert.equal(r.status, 429);
  assert.deepEqual(whole('PART-O-0001'), ['W1', 5, 'Cap1']);
  // geblokkeerd tussendoor
  await fresh();
  r = await during(() => sqlite.prepare('UPDATE pages SET blocked = 1 WHERE id = ?').run(P), worldB);
  assert.equal(r.status, 429);
  assert.deepEqual(whole('PART-O-0001'), ['W1', 5, 'Cap1']);
  sqlite.prepare('UPDATE pages SET blocked = 0 WHERE id = ?').run(P);
  // een dubbel world-b na de kern van een nieuwere sessie: het eerste slaagde, het tweede slankt niets af
  await fresh();
  r = await during(async () => {
    assert.equal((await worldB()).status, 200);
    await send('PART-X-0001', core(stand(3)));
    sqlite.prepare("UPDATE sessions SET data = json_set(data, '$.snapshot.captives', json('[1]')) WHERE page_id = ? AND id = 'PART-X-0001'").run(P);
  }, worldB);
  assert.equal(r.status, 429);
  assert.deepEqual(snap('PART-X-0001').captives, [1]);

  // --- half verstuurd en dan terugvallen op een volle upload: de vorige sessie wordt alsnog afgeslankt
  await fresh();
  assert.deepEqual(whole('PART-O-0001'), ['W1', 5, 'Cap1']);
  await send('PART-N-0001', stand(2), { heavy: null });
  assert.deepEqual(whole('PART-O-0001'), [undefined, undefined, undefined]);
  before = changes();
  await send('PART-N-0001', stand(2), { heavy: null });
  assert.equal(changes() - before, 4, 'daarna schrijft een volle upload niets extra (2 van later(), sessie en pagina)');

  // --- een eerste helft die nooit af kwam verdwijnt met het afslanken
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);
  await send('PART-O-0001', core(stand(1)));
  await sendParts('PART-O-0001', stand(1), ['lords-a']);
  assert.equal(data('PART-O-0001').staged.length, 3);
  await send('PART-N-0001', core(stand(2)));
  await sendParts('PART-N-0001', stand(2));
  assert.equal(data('PART-O-0001').staged, undefined);

  // --- lords-b bindt de lijst één keer
  await send('PART-N-0001', core(stand(2)));
  await sendParts('PART-N-0001', stand(2, 600), ['lords-a']);
  const prep = DB.prepare;
  let bound = [];
  DB.prepare = (sql) => {
    const stmt2 = prep(sql);
    return sql.startsWith('UPDATE sessions SET data') ? { ...stmt2, bind: (...a) => { bound = a; return stmt2.bind(...a); } } : stmt2;
  };
  try { await sendParts('PART-N-0001', stand(2, 600), ['lords-b']); } finally { DB.prepare = prep; }
  assert.equal(bound.filter((v) => typeof v === 'string' && v.includes('"Lord')).length, 1);
  assert.equal(snap('PART-N-0001').relations.lords.length, 600);

  for (const id of [P, P2]) { sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(id); sqlite.prepare('DELETE FROM pages WHERE id = ?').run(id); }
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%'");
}

// --- upgrades in de party (mod 0.10.0)
{
  const up = async (upgrades) => (await ingestAt({ snapshot: { key: { day: 2 }, party: { roster: [{ name: 'a', upgrades }] } } })).data.snapshot.party.roster[0];
  const good = { name: 'Elite', ready: 3, gold: 100, item: 'War Horse', itemHave: 2, perk: 'P', perkMissing: true };
  assert.equal(JSON.stringify((await up([good, { name: 'b', ready: 0, gold: 0 }])).upgrades), JSON.stringify([good, { name: 'b', ready: 0, gold: 0 }]), 'byte voor byte gelijk');
  assert.deepEqual((await up([])).upgrades, [], 'leeg = hoogste rang');
  assert.equal((await up(many(9, () => good))).upgrades.length, 4);
  for (const bad of ['x', 7, null, {}]) assert.deepEqual(await up(bad), { name: 'a' });
  assert.deepEqual((await up([null, 'x', { name: 'n'.repeat(90), ready: -1, gold: 1.5, item: 7, itemHave: '2', perk: null, perkMissing: 'ja', evil: 1 }])).upgrades, [{ name: 'n'.repeat(80) }]);
  forgetThrottle();
  const raw = JSON.stringify(upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1'), snapshot: { key: { day: 2 }, party: { roster: 'R' } } }))
    .replace('"R"', '[{"name":"a","upgrades":[{"__proto__":{"gold":1},"constructor":"x","toString":"y","gold":2}]}]');
  assert.equal((await call('POST', '/v1/ingest', { auth: KEY, body: raw })).status, 200);
  assert.deepEqual((await call('GET', '/v1/state', { auth: token3 })).data.data.snapshot.party.roster[0].upgrades, [{ gold: 2 }]);
  const out = (await ingestAt({ snapshot: { key: { day: 2 }, party: { roster: [null, 'x', { name: 'oud' }] } } })).data.snapshot;
  assert.deepEqual(out.party.roster, [null, 'x', { name: 'oud' }], 'oudere mods: ongemoeid');
}

// --- uitersten uit het spel (int.MinValue, int.MaxValue, nooit) komen niet in beeld
{
  const P = 'BBBBBBBBBBBBBBB7', K = 'U'.repeat(40), vh = viewHash(P, PASS);
  const stored = async (snapshot, raw = (t) => t) => {
    sqlite.prepare('UPDATE pages SET last_upload_at = last_upload_at - 60 WHERE id = ?').run(P);
    const res = await call('POST', '/v1/ingest', { auth: K, body: raw(JSON.stringify(upload({ page: P, viewHash: vh, snapshot }))) });
    assert.equal(res.status, 200);
    return JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ?').get(P).data).snapshot;
  };
  const snapshot = (v) => ({
    party: { troops: 5, food: v.food, foodChange: v.change, foodDays: v.foodDays },
    fiefs: [{ name: 'Stad', food: v.food, foodChange: v.change, loyalty: 50 }],
    quests: [{ title: 'Q', daysLeft: v.quest }],
    warStatus: [{ id: 'k', name: 'K', days: v.days, peaceDays: v.days, tributeTheyPay: v.tribute, tributeWePay: v.tribute, tributeDaysLeft: v.days }],
  });
  const WAR = { id: 'k', name: 'K' };
  const nothing = { party: { troops: 5 }, fiefs: [{ name: 'Stad', loyalty: 50 }], quests: [{ title: 'Q' }], warStatus: [WAR] };
  const pickOut = (s2) => ({ party: s2.party, fiefs: s2.fiefs, quests: s2.quests, warStatus: s2.warStatus });
  for (const bad of [
    { food: -2147483648, change: -3.4e38, foodDays: -2147483648, quest: -2147483648, days: -2147483648, tribute: -2147483648 },
    { food: 2147483647, change: 3.4e38, foodDays: 2147483647, quest: 1.0e11, days: 91056, tribute: 2147483647 },
    { food: -1001, change: 100001, foodDays: -1001, quest: -1.5, days: 10001, tribute: 10000001 },
    { food: 1000001, change: -100001, foodDays: 100001, quest: 10001, days: -1, tribute: -1 },
  ]) assert.deepEqual(pickOut(await stored(snapshot(bad))), nothing, JSON.stringify(bad));
  // 1e999 wordt bij het ontleden oneindig
  const inf = await stored({ party: { troops: 5, foodDays: 111111 }, quests: [{ title: 'Q', daysLeft: 222222 }] },
    (t) => t.replace('111111', '1e999').replace('222222', '-1e999'));
  assert.deepEqual([inf.party, inf.quests], [{ troops: 5 }, [{ title: 'Q' }]]);
  // op de grens blijft alles staan, byte voor byte
  for (const edge of [
    { food: 0, change: -100000, foodDays: 0, quest: -1, days: 0, tribute: 0 },
    { food: 1000000, change: 100000, foodDays: 100000, quest: 10000, days: 10000, tribute: 10000000 },
  ]) assert.equal(JSON.stringify(pickOut(await stored(snapshot(edge)))), JSON.stringify(snapshot(edge)));
  // honger: kleine negatieve party-waarden worden 0; fiefs houden hun eigen grens
  for (const v of [-1, -0.5, -1000]) {
    const out = await stored({ party: { troops: 5, food: v, foodDays: v }, fiefs: [{ name: 'Stad', food: v }] });
    assert.deepEqual([out.party, out.fiefs], [{ troops: 5, food: 0, foodDays: 0 }, [{ name: 'Stad' }]], `honger ${v}`);
  }
  assert.deepEqual((await stored({ party: { food: 12.5, foodDays: 2400 } })).party, { food: 12.5, foodDays: 2400 });
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(P);
  sqlite.prepare('DELETE FROM pages WHERE id = ?').run(P);
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'np:%'");
}

// --- tijdlijn van een campagne (/v1/chronicle)
{
  const P = 'CHRNCHRNCHRNCHRN';
  const O = 'THERTHERTHERTHER';
  const sid = (n) => `CHRON-000000-${String(n).padStart(3, '0')}`;
  const now = Math.floor(Date.now() / 1000);
  const send = async (page, n, session = {}, over = {}) => {
    forgetThrottle();
    const res = await call('POST', '/v1/ingest', { auth: KEY, ip: '8.8.8.8', body: upload({ page, viewHash: viewHash(page, PASS),
      session: { id: sid(n), campaignId: 'k1', startedAt: now - 1000 + n, start: { day: n, gold: n, secret: 'WEG' },
        events: [{ type: 'skill', text: `event ${n}` }], series: [{ day: n + 0.5, gold: n, fiefStats: [{ name: 'F' }] }], ...session },
      snapshot: { key: { day: n + 1, gold: 2 * n }, hero: { name: 'SNAPSHOT-NAAM' } }, ...over }) });
    assert.equal(res.status, 200, `upload ${page} ${n}`);
  };
  const login = async (page) => (await call('POST', '/v1/login', { body: { page, password: PASS }, ip: '8.8.8.8' })).data.token;
  await send(P, 1);
  const tok = await login(P);
  const get = (q = '', auth = tok) => call('GET', `/v1/chronicle${q}`, { auth });
  const ids = (res) => res.data.sessions.map((x) => x.id);

  r = await get('?campaign=k1');
  assert.equal(r.status, 200, 'nieuwe speler met één sessie');
  assert.deepEqual(r.data, { campaign: 'k1', sessionLimit: false, completeFrom: null, sessions: [{
    id: sid(1), startedAt: now - 999, updatedAt: r.data.sessions[0].updatedAt,
    start: { day: 1, gold: 1 }, end: { day: 2, gold: 2 },
    events: [{ type: 'skill', text: 'event 1' }], series: [{ day: 1.5, gold: 1, fiefStats: [{ name: 'F' }] }] }] }, 'exacte vorm');
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
  assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  r = await call('GET', '/v1/chronicle', { auth: tok, origin: 'https://evil.example' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);

  // niet ingelogd, alleen GET, geen deellink
  r = await call('GET', '/v1/chronicle?campaign=k1');
  assert.equal(r.status, 401, 'zonder token niets');
  r = await get('', tok.slice(0, -2) + 'aa');
  assert.equal(r.status, 401, 'vervalste token');
  r = await call('POST', '/v1/chronicle', { auth: tok, body: {} });
  assert.equal(r.status, 404);
  const link = (await call('POST', '/v1/share', { auth: tok })).data.token;
  r = await call('GET', `/v1/shared/${link}/chronicle`);
  assert.equal(r.status, 404, 'een deellink heeft deze route niet');
  r = await get('', link);
  assert.equal(r.status, 401, 'deeltoken is geen inlogtoken');

  // volgorde (nieuwste eerst, op starttijd en niet op uploadvolgorde), campagnes en oude sessies zonder id
  await send(P, 3);
  await send(P, 2);
  await send(P, 4, { campaignId: undefined });
  await send(P, 5, { campaignId: 'k2' });
  await send(P, 6);
  r = await get('?campaign=k1');
  assert.deepEqual(ids(r), [sid(6), sid(3), sid(2), sid(1)]);
  assert.deepEqual(ids(await get('?campaign=k2')), [sid(5)]);
  r = await get('?campaign=');
  assert.deepEqual([r.data.campaign, ids(r)], [null, [sid(4)]], 'lege campaign = sessies zonder campaignId');
  r = await get();
  assert.deepEqual([r.data.campaign, ids(r).length], ['k1', 4], 'zonder parameter de campagne van de laatste upload');
  await send(P, 4, { campaignId: undefined });
  r = await get();
  assert.deepEqual([r.data.campaign, ids(r)], [null, [sid(4)]], 'laatste upload van een oude mod');
  r = await get('?campaign=bestaatniet');
  assert.deepEqual([r.status, r.data], [200, { empty: true }]);
  r = await get("?campaign=' OR 1=1 --");
  assert.deepEqual(r.data, { empty: true }, 'campagne is een gebonden parameter');
  assert.equal((await get('?campaign=' + 'x'.repeat(81))).status, 400);

  // een andere pagina met dezelfde campagne- en sessie-id's ziet alleen zichzelf
  await send(O, 1, { events: [{ type: 'skill', text: 'VAN-EEN-ANDER' }] });
  await send(O, 9, { campaignId: 'alleen-ander' });
  r = await get('?campaign=k1');
  assert.ok(!JSON.stringify(r.data).includes('VAN-EEN-ANDER'));
  assert.equal(r.data.sessions.length, 4);
  assert.deepEqual((await get('?campaign=alleen-ander')).data, { empty: true }, 'campagne van een andere pagina');
  const otherTok = await login(O);
  r = await get('?campaign=k1', otherTok);
  assert.deepEqual(ids(r), [sid(1)]);

  // geen snapshot en geen portret, ook al is er een portret bij deze campagne
  sqlite.prepare("UPDATE pages SET portrait = 'PORTRETDATA', portrait_campaign = 'k1' WHERE id = ?").run(P);
  const text = JSON.stringify((await get('?campaign=k1')).data);
  for (const no of ['SNAPSHOT-NAAM', 'PORTRETDATA', 'snapshot', 'portrait', 'WEG', viewHash(P, PASS)]) assert.ok(!text.includes(no), `niet in het antwoord: ${no}`);

  // kapotte opslag in één sessie neemt de rest niet mee
  const set = (col, value, n) => sqlite.prepare(`UPDATE sessions SET ${col} = ? WHERE page_id = ? AND id = ?`).run(value, P, sid(n));
  const keep = sqlite.prepare('SELECT data, summary FROM sessions WHERE page_id = ? AND id = ?').get(P, sid(3));
  const one = async () => {
    const res = await get('?campaign=k1');
    assert.equal(res.status, 200);
    assert.deepEqual(ids(res), [sid(6), sid(3), sid(2), sid(1)]);
    assert.deepEqual(res.data.sessions[0].events, [{ type: 'skill', text: 'event 6' }], 'de andere sessies blijven heel');
    return res.data.sessions[1];
  };
  for (const bad of ['{kapot', '', '[1]', '"tekst"', '{}', '{"session":{"events":"geen lijst","series":{"a":1}}}', "{session:{events:[],series:[]}}"]) {
    set('data', bad, 3);
    const s = await one();
    assert.deepEqual([s.unreadable, s.events, s.series, s.start.day], [true, [], [], 3], `data ${bad}`);
  }
  set('data', '{"session":{"events":[1],"series":null}}', 3);
  let s = await one();
  assert.deepEqual([s.unreadable, s.events, s.series], [true, [1], []], 'wat wel leesbaar is blijft');
  set('data', keep.data, 3);
  for (const bad of ['{kapot', '[]', '{"campaignId":"k1","start":5,"end":"x"}']) {
    set('summary', bad, 3);
    s = await one();
    assert.deepEqual([s.start, s.end, s.events.length], [{}, {}, 1], `summary ${bad}`);
  }
  set('summary', '{kapot', 3);
  set('data', '{kapot', 3);
  r = await get('?campaign=k1');
  assert.deepEqual([r.status, ids(r)], [200, [sid(6), sid(2), sid(1)]], 'helemaal kapot: valt buiten de campagne, geen 500');
  r = await get();
  assert.equal(r.status, 200);
  set('data', keep.data, 3);
  set('summary', keep.summary, 3);

  // sessie op de grens van de mod (400) wordt gemeld, eronder niet
  const many = (n) => Array.from({ length: n }, (_, i) => ({ day: i }));
  await send(P, 2, { events: many(400), series: many(399) });
  s = (await get('?campaign=k1')).data.sessions.find((x) => x.id === sid(2));
  assert.deepEqual([s.eventsCapped, s.seriesCapped, s.events.length], [true, undefined, 400]);
  await send(P, 2, { events: many(399), series: many(400) });
  s = (await get('?campaign=k1')).data.sessions.find((x) => x.id === sid(2));
  assert.deepEqual([s.eventsCapped, s.seriesCapped, s.series.length], [undefined, true, 400]);

  // grens op de grootte: nieuwste eerst, oudere alleen kengetallen, en alles daarvoor ook (geen gat erin)
  const setData = (n, bytes) => set('data', JSON.stringify({ session: { events: [{ t: 'é'.repeat(bytes / 2) }], series: [] } }), n);
  const overhead = Buffer.byteLength(JSON.stringify([{ t: '' }])) + 2;
  const MAX = 1024 * 1024;
  setData(6, MAX / 2 - overhead);
  setData(3, MAX / 2 - overhead);
  set('data', JSON.stringify({ session: { events: [], series: [] } }), 2); // 4 bytes: past al niet meer
  r = await get('?campaign=k1');
  assert.deepEqual(r.data.sessions.map((x) => !!x.omitted), [false, false, true, true], 'precies op de grens past, daarna niets meer');
  assert.equal(r.data.completeFrom, now - 997, 'compleet vanaf sessie 3');
  assert.deepEqual([r.data.sessions[2].events, r.data.sessions[2].series, r.data.sessions[2].end.day, r.data.sessions[2].unreadable], [undefined, undefined, 3, undefined]);
  setData(3, MAX / 2 - overhead + 2);
  r = await get('?campaign=k1');
  assert.deepEqual(r.data.sessions.map((x) => !!x.omitted), [false, true, true, true], 'één teken (2 bytes) eroverheen');
  assert.equal(r.data.completeFrom, now - 994);
  assert.equal(r.data.sessions[3].events, undefined, 'de kleine oudste sessie komt er niet los achteraan');

  // 40 sessies op de pagina: oudere kunnen weg zijn
  const ins = sqlite.prepare('INSERT INTO sessions (page_id, id, started_at, updated_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)');
  for (let n = 100; n < 135; n++) ins.run(P, sid(n), 1, 1, '{"campaignId":"k9"}', '{"session":{"events":[],"series":[]}}');
  assert.equal((await get('?campaign=k2')).data.sessionLimit, true, 'telt alle campagnes van de pagina');
  assert.equal((await get('?campaign=k1', otherTok)).data.sessionLimit, false);

  // lege pagina
  sqlite.prepare('DELETE FROM sessions WHERE page_id = ?').run(O);
  assert.deepEqual((await get('', otherTok)).data, { empty: true });
  sqlite.prepare('UPDATE pages SET latest_session = NULL WHERE id = ?').run(O);
  assert.deepEqual((await get('', otherTok)).data, { empty: true });
  assert.deepEqual((await get('?campaign=', otherTok)).data, { empty: true });

  // rem: 60 per pagina per uur; een geweigerde aanroep telt en schrijft niets
  const counter = () => sqlite.prepare('SELECT count, reset_at FROM limits WHERE key = ?').get(`ch:${P}`);
  sqlite.exec("DELETE FROM limits WHERE key LIKE 'ch:%'");
  for (let i = 1; i <= 60; i++) assert.equal((await get('?campaign=k1')).status, 200, `aanroep ${i}`);
  r = await get('?campaign=k1');
  assert.equal(r.status, 429, 'de 61e binnen het uur');
  assert.ok(Number(r.headers.get('Retry-After')) > 0 && Number(r.headers.get('Retry-After')) <= 3600);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal((await get()).status, 429, 'ook zonder parameter');
  assert.equal(counter().count, 60);
  assert.equal((await get('?campaign=k1', otherTok)).status, 200, 'een andere pagina heeft er geen last van');
  assert.equal((await call('GET', '/v1/state', { auth: tok })).status, 200, 'de andere leesroutes blijven werken');
  sqlite.prepare('UPDATE limits SET reset_at = ? WHERE key = ?').run(now - 1, `ch:${P}`);
  assert.equal((await get('?campaign=k1')).status, 200, 'na het uur mag het weer');
  assert.equal(counter().count, 1);
  sqlite.prepare('UPDATE limits SET reset_at = ? WHERE key = ?').run(now - 1, `ch:${P}`);
  await worker.scheduled({}, { ...env, DB: { ...DB, batch: async (list) => DB.batch(list.slice(0, 1)) } }); // alleen de tellers
  assert.equal(counter(), undefined, 'de nachtelijke opruiming neemt de teller mee');

  for (const t of [tok, otherTok]) await call('DELETE', '/v1/page', { auth: t });
}

// --- rem op nieuwe pagina's per adres
let last;
for (let i = 0; i < 6; i++) {
  last = await call('POST', '/v1/ingest', { ip: '7.7.7.7', auth: 'N'.repeat(40), body: upload({ page: `AAAAAAAAAAAAAAA${i + 2}`, viewHash: viewHash('x', 'y') }) });
}
assert.equal(last.status, 429, 'zesde nieuwe pagina vanaf één adres geweigerd');

// --- noodrem
env.PAUSED = '1'; forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload() });
assert.equal(r.status, 503);
env.PAUSED = '0';

// --- MAX_PAGES: nieuwe pagina's dicht, bestaande blijven uploaden
{
  const count = () => sqlite.prepare('SELECT COUNT(*) AS c FROM pages').get().c;
  const limitRows = () => sqlite.prepare('SELECT COUNT(*) AS c FROM limits').get().c;
  const fresh = (n, ip = '8.8.8.8') => ({ ip, auth: 'M'.repeat(40), body: upload({ page: `MMMMMMMMMMMMMM${n}`, viewHash: viewHash('x', 'y') }) });
  const before = count();
  env.MAX_PAGES = String(before); // zoals "1" op een lege database: de grens is bereikt
  const rows = limitRows();
  r = await call('POST', '/v1/ingest', fresh('AB'));
  assert.equal(r.status, 403, 'nieuwe pagina boven MAX_PAGES geweigerd');
  assert.deepEqual(r.data, { error: 'nieuwe pagina\'s staan nog dicht', code: 'full' });
  assert.equal(count(), before, 'geen pagina aangemaakt');
  assert.equal(limitRows(), rows, 'geweigerd verbruikt geen rem-teller');
  forgetThrottle();
  r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1') }) });
  assert.equal(r.status, 200, 'bestaande pagina blijft uploaden');
  env.MAX_PAGES = String(before + 1);
  r = await call('POST', '/v1/ingest', fresh('AB'));
  assert.equal(r.status, 200, 'onder de grens lukt een nieuwe pagina');
  r = await call('POST', '/v1/ingest', fresh('AC'));
  assert.equal(r.status, 403, 'daarna weer dicht');
  for (const [i, v] of ['0', '', 'abc', '-1', '1.5', undefined].entries()) {
    if (v === undefined) delete env.MAX_PAGES; else env.MAX_PAGES = v;
    r = await call('POST', '/v1/ingest', fresh('B' + 'CDEFGH'[i], `9.9.9.${i}`));
    assert.equal(r.status, 200, `MAX_PAGES ${JSON.stringify(v)} is geen grens`);
  }
  delete env.MAX_PAGES;
  sqlite.exec(`DELETE FROM pages WHERE id LIKE 'MMMMMMMMMMMMMM%'`);
  sqlite.exec(`DELETE FROM sessions WHERE page_id LIKE 'MMMMMMMMMMMMMM%'`);
}

// --- mod 0.9.0: legers, belegeringen, clanparties, bedragen per leengoed en vrije punten
{
  const P = 'NNNNNNNNNNNNNNNN';
  const K = 'N'.repeat(40);
  const id = 'MOD90-A-0001';
  // Als tekst: zo kunnen 1e999 (Infinity), NaN en __proto__ als eigen sleutel mee.
  const sendText = async (snapshot, heavy) => {
    forgetThrottle();
    const body = JSON.stringify(upload({ page: P, viewHash: viewHash(P, PASS), session: { ...upload().session, id, events: [] },
      snapshot: 'SNAP', ...(heavy === undefined ? {} : { heavy }) })).replace('"SNAP"', () => snapshot);
    return call('POST', '/v1/ingest', { auth: K, body, ip: '7.7.9.0' });
  };
  const stored = () => JSON.parse(sqlite.prepare('SELECT data FROM sessions WHERE page_id = ? AND id = ?').get(P, id).data).snapshot;
  const send = async (snapshot, heavy) => {
    const res = await sendText(JSON.stringify(snapshot), heavy);
    assert.equal(res.status, 200, 'upload met 0.9.0-velden slaagt');
    return stored();
  };
  const long = 'x'.repeat(5000);
  const cut = (n) => 'x'.repeat(n);

  const army = { name: 'Leger', leader: 'Adwa', mine: true, parties: 3, men: 250, objective: 'Besieging Pravend', target: 'Pravend',
    targetId: 'town_v1', x: 100.5, y: -20, near: 'Pravend' };
  const siege = { settlement: 'Pravend', settlementId: 'town_v1', attacking: false, mine: true, by: 'Heer', byFaction: 'Rijk', byFactionId: 'vlandia' };
  const party = { name: 'Party', leader: 'Broer', troops: 40, wage: 0 };
  const blocks = [
    // [blok, goede rij, maximum, tekstvelden met hun lengte, velden per soort]
    ['armies', army, 20, { name: 80, leader: 80, objective: 200, target: 80, near: 80 }, { mine: 'bool', parties: 'count', men: 'count', targetId: 'id', x: 'coord', y: 'coord' }],
    ['sieges', siege, 20, { settlement: 80, by: 80, byFaction: 80 }, { settlementId: 'id', attacking: 'bool', mine: 'bool', byFactionId: 'id' }],
    ['clanParties', party, 40, { name: 80, leader: 80 }, { troops: 'count', wage: 'count' }],
  ];
  const BAD = { bool: ['true', 1, 0, {}, []], count: ['5', -1, 1.5, 1e300, true, {}, [1]], id: ['Town 1', '<x>', long, 7, {}], coord: ['1', 100001, -1e300, 1e300, {}, true] };
  const without = (o, f) => { const c = { ...o }; delete c[f]; return c; };
  for (const [block, good, max, texts, typed] of blocks) {
    let s90 = await send({ key: { day: 1 }, [block]: [{ ...good, extra: '<script>' }, null, 'raar', 7, [1]] });
    assert.deepEqual(s90[block], [good], `${block}: goede rij blijft, onbekend veld en kapotte rijen weg`);
    for (const [f, n] of Object.entries(texts)) {
      s90 = await send({ key: { day: 1 }, [block]: [{ ...good, [f]: long }] });
      assert.deepEqual(s90[block], [{ ...good, [f]: cut(n) }], `${block}.${f}: afgekapt op ${n}`);
      for (const bad of [5, true, { a: 1 }, ['a'], null]) {
        s90 = await send({ key: { day: 1 }, [block]: [{ ...good, [f]: bad }] });
        assert.deepEqual(s90[block], [without(good, f)], `${block}.${f}: ${JSON.stringify(bad)} weg, de rest blijft`);
      }
    }
    for (const [f, kind] of Object.entries(typed)) {
      for (const bad of [...BAD[kind], null]) {
        s90 = await send({ key: { day: 1 }, [block]: [{ ...good, [f]: bad }, good] });
        assert.deepEqual(s90[block], [without(good, f), good], `${block}.${f}: ${JSON.stringify(bad).slice(0, 40)} weg, de rest blijft`);
      }
      for (const raw of ['1e999', '-1e999']) {
        const res = await sendText(`{"${block}":[${JSON.stringify(without(good, f)).slice(0, -1)},"${f}":${raw}}]}`);
        assert.equal(res.status, 200);
        assert.deepEqual(stored()[block], [without(good, f)], `${block}.${f}: ${raw} weg`);
      }
    }
    s90 = await send({ [block]: Array.from({ length: max + 30 }, () => good) });
    assert.equal(s90[block].length, max, `${block}: hooguit ${max}`);
    s90 = await send({ [block]: [] });
    assert.deepEqual(s90[block], [], `${block}: lege lijst blijft een lege lijst`);
    s90 = await send({ key: { day: 1 } });
    assert.ok(!(block in s90), `${block}: ontbrekend blijft ontbreken`);
    for (const bad of [null, 'tekst', 5, {}, true]) {
      s90 = await send({ key: { day: 2 }, [block]: bad });
      assert.ok(!(block in s90), `${block}: ${JSON.stringify(bad)} weg`);
      assert.equal(s90.key.day, 2, 'de rest van de upload blijft');
    }
    const res = await sendText(`{"__proto__":{"${block}":[{}]},"${block}":[{"__proto__":{"name":"nep"},"constructor":1,${JSON.stringify(good).slice(1)}]}`);
    assert.equal(res.status, 200);
    assert.deepEqual(stored()[block], [good], `${block}: __proto__ als sleutel telt niet mee`);
  }
  assert.equal((await sendText('{"armies":[{"men":NaN}]}')).status, 400, 'NaN is geen JSON');

  // fiefs: alleen de nieuwe velden worden gecontroleerd, de rest blijft zoals voorheen
  const fief = { name: 'Pravend', type: 'town', onbekend: { a: 1 }, garrisonWage: 300, income: { tax: 500, tariffs: -20, projects: 0 },
    villages: [{ name: 'Dorp', hearth: 400, income: -15, onbekend: 'blijft' }, { name: 'Twee', income: 80 }, 'raar', null] };
  let f90 = (await send({ fiefs: [fief, 'raar', null] })).fiefs;
  assert.deepEqual(f90, [fief, 'raar', null], 'fiefs: goede bedragen (ook negatief) en onbekende velden blijven');
  for (const bad of ['300', -1, 1.5, 1e300, null, {}, [300], true]) {
    f90 = (await send({ fiefs: [{ ...fief, garrisonWage: bad }] })).fiefs;
    assert.deepEqual(f90, [without(fief, 'garrisonWage')], `garrisonWage ${JSON.stringify(bad)} weg`);
  }
  for (const bad of ['80', 1.5, 1e300, -1e300, null, {}, [1], true, long]) {
    f90 = (await send({ fiefs: [{ ...fief, villages: [{ name: 'Dorp', income: bad }] }] })).fiefs;
    assert.deepEqual(f90[0].villages, [{ name: 'Dorp' }], `villages.income ${JSON.stringify(bad).slice(0, 40)} weg, het dorp blijft`);
    f90 = (await send({ fiefs: [{ ...fief, income: { tax: bad, tariffs: 5, extra: long } }] })).fiefs;
    assert.deepEqual(f90[0].income, { tariffs: 5 }, `income.tax ${JSON.stringify(bad).slice(0, 40)} en onbekende sleutel weg`);
  }
  for (const bad of [null, 5, 'tekst', [], [1, 2, 3], {}, { tax: 'x' }, { extra: 1 }]) {
    f90 = (await send({ fiefs: [{ ...fief, income: bad }] })).fiefs;
    assert.deepEqual(f90, [without(fief, 'income')], `income ${JSON.stringify(bad)} weg`);
  }
  f90 = (await send({ fiefs: [{ name: 'A', villages: 'tekst' }, { name: 'B' }] })).fiefs;
  assert.deepEqual(f90, [{ name: 'A', villages: 'tekst' }, { name: 'B' }], 'villages in een andere vorm blijft zoals voorheen; niets verzonnen');
  let res = await sendText('{"fiefs":[{"name":"A","garrisonWage":1e999,"income":{"__proto__":{"tax":5},"projects":1},"villages":[{"income":-1e999}]}]}');
  assert.equal(res.status, 200);
  assert.deepEqual(stored().fiefs, [{ name: 'A', income: { projects: 1 }, villages: [{}] }], 'fiefs: Infinity en __proto__ weg');

  // members en caravans: geen grens op rijen en onbekende velden blijven, zoals voorheen
  for (const [block, fields] of [['members', ['unspentFocus', 'unspentAttributes', 'unspentPerks']], ['caravans', ['wage']]]) {
    const good = { name: 'Een', onbekend: { a: [1] }, ...Object.fromEntries(fields.map((f, i) => [f, i])) };
    let rows = (await send({ [block]: [good, 'raar', null] }))[block];
    assert.deepEqual(rows, [good, 'raar', null], `${block}: goede waarden (ook 0) en onbekende velden blijven`);
    for (const f of fields) {
      for (const bad of ['3', -1, 2.5, 1e300, null, {}, [], true, long]) {
        rows = (await send({ [block]: [{ ...good, [f]: bad }, good] }))[block];
        assert.deepEqual(rows, [without(good, f), good], `${block}.${f}: ${JSON.stringify(bad).slice(0, 40)} weg`);
      }
      assert.equal((await sendText(`{"${block}":[{"${f}":1e999,"__proto__":{"${f}":-1}}]}`)).status, 200);
      assert.ok(!Object.hasOwn(stored()[block][0], f), `${block}.${f}: 1e999 weg`);
    }
    rows = (await send({ [block]: Array.from({ length: 150 }, () => good) }))[block];
    assert.equal(rows.length, 150, `${block}: aantal rijen ongewijzigd`);
    for (const other of ['tekst', null, { wage: -1 }]) {
      assert.deepEqual((await send({ [block]: other }))[block], other, `${block}: andere vorm blijft zoals voorheen`);
    }
  }

  // licht na vol: deze blokken komen uit de lichte upload zelf, niet uit de vorige volle
  const oud = { armies: [army], sieges: [siege], clanParties: [party], fiefs: [fief], members: [{ unspentPerks: 2 }], caravans: [{ wage: 9 }] };
  await send({ ...oud, world: { rules: { kingdomMinTier: 2 } } });
  const nieuw = { armies: [{ ...army, men: 9 }], sieges: [], clanParties: [{ ...party, wage: 7, extra: 1 }],
    fiefs: [{ name: 'Nieuw', garrisonWage: -5 }], members: [{ unspentPerks: 1 }], caravans: [{ wage: 'x' }] };
  let l90 = await send(nieuw, false);
  assert.deepEqual(l90.world, { rules: { kingdomMinTier: 2 } }, 'controle: het was echt een lichte upload met samenvoegen');
  assert.deepEqual(without(l90, 'world'), { armies: nieuw.armies, sieges: [], clanParties: [{ ...party, wage: 7 }],
    fiefs: [{ name: 'Nieuw' }], members: [{ unspentPerks: 1 }], caravans: [{}] }, 'licht: de blokken komen mee en worden ook geschoond');
  l90 = await send({ key: { day: 3 } }, false);
  assert.deepEqual(Object.keys(l90).sort(), ['key', 'world'], 'licht zonder deze blokken: niet hersteld uit de vorige upload');
  sqlite.exec(`DELETE FROM sessions WHERE page_id = '${P}'`);
  sqlite.exec(`DELETE FROM pages WHERE id = '${P}'`);
}

// --- geen ruwe IP-adressen in de database
const keys = sqlite.prepare('SELECT key FROM limits').all().map((x) => x.key).join(' ');
assert.ok(!/\d+\.\d+\.\d+\.\d+/.test(keys), 'geen ruwe IP-adressen opgeslagen');

// --- opruimen en verwijderen
sqlite.exec(`UPDATE pages SET last_upload_at = ${Math.floor(Date.now() / 1000)}`); // de test zette dit hierboven op 0
sqlite.exec(`UPDATE pages SET last_upload_at = 1 WHERE id = '${PAGE2}'`);
await worker.scheduled({}, env);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM pages WHERE id = ?').get(PAGE2).c, 0, 'inactieve pagina opgeruimd');
r = await call('POST', '/v1/share', { auth: token3 });
const shareLast2 = r.data.token;
forgetThrottle();
r = await call('POST', '/v1/ingest', { auth: KEY, body: upload({ viewHash: viewHash(PAGE, 'nieuw-wachtwoord-1') }) });
r = await call('GET', `/v1/shared/${shareLast2}/state`);
assert.equal(r.status, 200, 'zelfde wachtwoord bij upload laat de deellink staan');
r = await call('DELETE', '/v1/page', { auth: token3 });
assert.equal(r.status, 200);
r = await call('GET', `/v1/shared/${shareLast2}/state`, { ip: '4.4.4.4' });
assert.equal(r.status, 404, 'pagina verwijderen ruimt de deellink op');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM sessions WHERE page_id = ?').get(PAGE).c, 0, 'eigen data gewist');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM pages WHERE portrait IS NOT NULL AND id = ?').get(PAGE).c, 0, 'portret weg na DELETE /v1/page');
r = await call('GET', '/v1/state', { auth: token3 });
assert.equal(r.status, 401, 'oude token werkt niet meer na wissen');
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM pages WHERE portrait IS NOT NULL').get().c, 0, 'geen portret meer in de database (ook pagina 2 is opgeruimd)');

console.log('alle tests geslaagd');
