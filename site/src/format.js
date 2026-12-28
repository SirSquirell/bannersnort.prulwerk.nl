// Getallen en datums in de taal van de browser (locale undefined), plus kleine hulpjes om
// onbetrouwbare data veilig te lezen. Elk veld kan ontbreken: dan een streepje, nooit een fout.
import { T } from './text.js';

export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const has = (v) => v !== undefined && v !== null;
export const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
// Lijst van objecten; losse tekst, getallen, null en geneste lijsten vallen weg.
export const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) : []);
export const strs = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);
export const txt = (v, fallback) => (typeof v === 'string' && v ? v : fallback == null ? T.dash : fallback);
// Tekst of null: voor "staat er een naam, dan ...". Een object, getal of lege tekst telt niet.
export const str = (v) => (typeof v === 'string' && v ? v : null);
// Getal dat veilig te tekenen is: eindig en niet absurd groot (anders worden coördinaten NaN).
export const plot = (v) => isNum(v) && Math.abs(v) < 1e15;
// Een vlag uit de data telt alleen als hij echt true is ("yes" of 1 is geen ja).
export const yes = (v) => v === true;
// Enumnaam uit het spel (GangLeader, RuralNotable) met spaties; null als er geen tekst is.
export const words = (v) => (typeof v === 'string' && v ? v.replace(/([a-z])([A-Z])/g, '$1 $2') : null);
// Percentage voor een balk, altijd tussen 0 en 100.
export const pct = (v) => Math.max(0, Math.min(100, v));
export const sum = (list, f) => list.reduce((s, x) => { const v = f(x); return s + (isNum(v) ? v : 0); }, 0);
// Eventvelden staan plat in het event; sommige versies zetten ze onder `data`.
export const ev = (e, k) => (has(e[k]) ? e[k] : obj(e.data)[k]);

const nfCache = {};
function nf(digits, signed) {
  const k = digits + (signed ? 's' : '');
  if (!nfCache[k]) {
    nfCache[k] = new Intl.NumberFormat(undefined, {
      maximumFractionDigits: digits,
      ...(signed ? { signDisplay: 'exceptZero' } : {}),
    });
  }
  return nfCache[k];
}

// Getal, zonder decimalen tenzij gevraagd. Geen getal, of een absurd groot getal: streepje.
export function n(v, digits = 0) {
  if (!plot(v)) return T.dash;
  return nf(digits, false).format(digits ? v : Math.round(v));
}
export function signed(v, digits = 0) {
  if (!plot(v)) return T.dash;
  return nf(digits, true).format(digits ? v : Math.round(v));
}
// Kort bedrag voor een adviesregel: 2.6M, 48K. Onder de 10.000 gewoon voluit.
let compactNf = null;
export function short(v) {
  if (!plot(v)) return T.dash;
  if (Math.abs(v) < 10000) return n(v);
  if (!compactNf) compactNf = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
  return compactNf.format(v);
}
// Verandering per dag: twee decimalen als één decimaal 0 zou tonen (-0.03 is geen 0).
export const perDay = (v) => signed(v, isNum(v) && Math.abs(v) < 0.1 ? 2 : 1);
// Aantal met eenheid, bijvoorbeeld plural(3, 'day') -> "3 days".
export const plural = (count, unit) => T.units[unit](count, n(count));

export function ago(unix) {
  if (!isNum(unix) || !unix) return T.ago.unknown;
  const s = Math.max(0, Math.floor(Date.now() / 1000) - unix);
  if (s < 90) return T.ago.justNow;
  if (s < 3600) return T.ago.minutes(n(Math.round(s / 60)));
  if (s < 172800) return T.ago.hours(n(Math.round(s / 3600)));
  return T.ago.days(plural(Math.round(s / 86400), 'day'));
}

export function realDate(unix) {
  if (!isNum(unix) || !unix) return T.dash;
  return new Date(unix * 1000).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
export function shortDate(unix) {
  if (!isNum(unix) || !unix) return T.dash;
  return new Date(unix * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// Een tijdstip dat de dienst op een hele dag (UTC) afrondt: in elke tijdzone dezelfde dag. null zonder tijdstip.
export function wholeDay(unix) {
  if (!isNum(unix) || !unix) return null;
  return new Date(unix * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// Speelduur is een schatting: van de eerste tot de laatste upload, pauzes tellen mee.
export function about(sec) {
  if (!isNum(sec) || sec <= 0) return null;
  const m = Math.max(5, Math.round(sec / 300) * 5);
  if (m < 60) return T.about.minutes(n(m));
  return T.about.hours(n(Math.floor(m / 60)), m % 60 ? n(m % 60) : null);
}

export const dayLabel = (e) => (isNum(e.day) ? T.dayLower(n(Math.floor(e.day))) : '');
