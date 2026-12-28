// De deellink ("Share my clan"). Het token staat in het fragment van het adres (#share=<token>): dat stuurt een browser
// nooit mee, dus het komt niet in logs. De dienst bewaart er alleen een hash van; de link zelf kent alleen de browser die hem
// maakte, onder bs.share.
import { DEMO, store } from './api.js';

const HASH = '#share=';
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 256 bits als base64url, precies wat de dienst maakt

export const isToken = (v) => typeof v === 'string' && TOKEN.test(v);
// Is deze pagina met een deellink geopend? main.jsx herlaadt als dat onderweg verandert, dus dit geldt zolang de pagina open is.
export const isShared = () => window.location.hash.startsWith(HASH);
// Het token uit het adres, of null als de link niet compleet is.
export function sharedToken() {
  const v = window.location.hash.slice(HASH.length);
  return isShared() && isToken(v) ? v : null;
}
export const shareLink = (token) => window.location.origin + window.location.pathname + (DEMO ? window.location.search : '') + HASH + token;

// De demo als kijker, zonder netwerk (zie getShared in api.js).
export const DEMO_LINK = `?demo=1${HASH}${'demo'.padEnd(43, '-')}`;

/* ---------------------------------------------------------------- de eigen link onthouden */

// Met de paginacode erbij (na een verlopen login kan er een andere pagina inloggen) en het tijdstip van de dienst: maakt een
// ander apparaat een nieuwe link, dan klopt dat tijdstip niet meer en kent deze browser de link dus niet.
const KEY = 'bs.share';
let inMemory = null; // de demo raakt de opslag niet aan, en opslag kan geweigerd zijn
const entry = (createdAt, token) => [store.get('bs.page') || '', createdAt, token].join(' ');

export function rememberShare(token, createdAt) {
  inMemory = entry(createdAt, token);
  if (!DEMO) store.set(KEY, inMemory);
}
export function knownShare(createdAt) {
  const saved = (DEMO ? null : store.get(KEY)) || inMemory || '';
  const token = saved.split(' ').pop();
  return isToken(token) && saved === entry(createdAt, token) ? token : null;
}
export function forgetShare() {
  inMemory = null;
  if (!DEMO) store.del(KEY);
}
