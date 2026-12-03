// Test de Worker zonder Cloudflare: D1 wordt nagebootst met de ingebouwde SQLite van Node (22.5+).
//   node worker/test.mjs
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
const DB = { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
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
for (const [path, key] of [['state', 'data'], ['sessions', 'sessions'], ['session?id=20261203-190500-abc123', 'data'], ['state?campaign=c2', 'data']]) {
  r = await call('GET', `/v1/shared/${share1}/${path}`);
  assert.equal(r.status, 200, `openbare ${path} werkt zonder inlog`);
  assert.ok(r.data[key], `openbare ${path} geeft data`);
  assert.ok(!JSON.stringify(r.data).includes('GEHEIME-NOTITIE'), 'notities komen nooit mee');
  assert.equal(r.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(r.headers.get('Cache-Control'), 'private, max-age=30');
}
r = await call('GET', '/v1/shared/' + share1 + '/notes');
assert.equal(r.status, 404, 'geen openbare notities-route');
r = await call('GET', '/v1/notes', { auth: share1 });
assert.equal(r.status, 401, 'deeltoken is geen inlogtoken');
r = await call('PUT', `/v1/shared/${share1}/state`, { body: {} });
assert.equal(r.status, 405, 'alleen lezen');
r = await call('GET', `/v1/shared/${share1}/state`);
for (const path of ['state', 'sessions', 'session?id=20261203-190500-abc123', 'state?campaign=c2']) {
  const res = await worker.fetch(new Request(`https://api.test/v1/shared/${share1}/${path}`), env);
  const text = await res.text();
  assert.ok(!text.includes(viewHash(PAGE, PASS)) && !text.includes(KEY) && !text.includes(PAGE), `geen hash, sleutel of paginacode in antwoord van ${path}`);
  assert.ok(!/[0-9a-f]{64}/.test(text), 'geen 64-hex waarde in een openbaar antwoord');
}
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
r = await call('GET', `/v1/shared/${sharePage2}/state?campaign=c2`);
assert.equal(r.data.empty, true, 'link van pagina 2 ziet campagne c2 van pagina 1 niet');
r = await call('GET', `/v1/shared/${shareLast}/state?campaign=c2`);
assert.equal(r.data.data.snapshot.hero.name, 'Tweede', 'link van pagina 1 blijft pagina 1 tonen');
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
r = await call('GET', `/v1/shared/${shareP}/state?campaign=c1`);
assert.equal(r.data.portrait, b64(mine), 'portret via deellink met campagne');
r = await call('GET', '/v1/state?campaign=c2', { auth: token3 });
assert.equal(r.status, 200);
assert.equal(r.data.portrait, undefined, 'andere campagne krijgt geen portret');
assert.equal(r.data.data.snapshot.hero.name, 'Tweede');
r = await call('GET', `/v1/shared/${shareP}/state?campaign=c2`);
assert.equal(r.data.portrait, undefined, 'andere campagne via deellink geen portret');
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
r = await call('GET', '/v1/state?campaign=' + 'x'.repeat(81), { auth: token3 });
assert.equal(r.status, 400);

// de andere pagina ziet niets, ook niet met dezelfde campagne-id
r = await call('GET', '/v1/state', { auth: token2 });
assert.equal(r.status, 200);
assert.equal(r.data.portrait, undefined, 'andere pagina ziet het portret niet');
r = await call('GET', '/v1/state?campaign=c2', { auth: token2 });
assert.equal(r.data.portrait, undefined, 'andere pagina ziet het portret niet met campagne');
r = await call('POST', '/v1/share', { auth: token2 });
r = await call('GET', `/v1/shared/${r.data.token}/state?campaign=c1`);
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
