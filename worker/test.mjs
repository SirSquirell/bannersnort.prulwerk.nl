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
  run: async () => { sqlite.prepare(sql).run(...args); return { success: true }; },
});
const DB = { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); } };
const env = { DB, TOKEN_SECRET: 'x'.repeat(40), ALLOWED_ORIGINS: 'https://bannersnort.prulwerk.nl', PAUSED: '0' };

const ORIGIN = 'https://bannersnort.prulwerk.nl';
async function call(method, path, { body, auth, ip = '1.2.3.4', origin = ORIGIN } = {}) {
  const headers = { 'CF-Connecting-IP': ip, Origin: origin };
  if (auth) headers.Authorization = `Bearer ${auth}`;
  const res = await worker.fetch(new Request(`https://api.test${path}`, {
    method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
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

// --- rem op inlogpogingen
for (let i = 0; i < 8; i++) await call('POST', '/v1/login', { body: { page: PAGE, password: `gok-${i}` }, ip: '9.9.9.9' });
r = await call('POST', '/v1/login', { body: { page: PAGE, password: 'nieuw-wachtwoord-1' }, ip: '9.9.9.9' });
assert.equal(r.status, 429, 'na 8 missers op slot voor dat adres, ook met het goede wachtwoord');
r = await call('POST', '/v1/login', { body: { page: PAGE, password: 'nieuw-wachtwoord-1' }, ip: '8.8.8.8' });
assert.equal(r.status, 200, 'een ander adres kan nog wel inloggen');
const token3 = r.data.token;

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

// --- geen ruwe IP-adressen in de database
const keys = sqlite.prepare('SELECT key FROM limits').all().map((x) => x.key).join(' ');
assert.ok(!/\d+\.\d+\.\d+\.\d+/.test(keys), 'geen ruwe IP-adressen opgeslagen');

// --- opruimen en verwijderen
sqlite.exec(`UPDATE pages SET last_upload_at = ${Math.floor(Date.now() / 1000)}`); // de test zette dit hierboven op 0
sqlite.exec(`UPDATE pages SET last_upload_at = 1 WHERE id = '${PAGE2}'`);
await worker.scheduled({}, env);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM pages WHERE id = ?').get(PAGE2).c, 0, 'inactieve pagina opgeruimd');
r = await call('DELETE', '/v1/page', { auth: token3 });
assert.equal(r.status, 200);
assert.equal(sqlite.prepare('SELECT COUNT(*) AS c FROM sessions WHERE page_id = ?').get(PAGE).c, 0, 'eigen data gewist');

console.log('alle tests geslaagd');
