// Het verloop van één leengoed: loyaliteit en welvaart over de campagne, en wat er deze sessie veranderde. Pure functies zonder React.
// De mod legt ze om de drie speeldagen vast (series[].fiefStats), op naam: een id staat er niet bij. Hebben twee leengoederen
// dezelfde naam (mods), dan is niet te zeggen welk punt van welk is en is er geen verloop.
import { arr, obj, str, plot } from './format.js';
import { chartPoints, okDay } from './chronicle.js';

const HOLE = 7; // dagen tussen twee metingen waarna er geen lijn meer loopt: dan mist er minstens één meting
const MAX_FIEFS = 12; // zoveel leengoederen meet de mod per keer; is de lijst vol, dan zegt ontbreken niets
const KEYS = ['loyalty', 'prosperity'];

const named = (list, name) => arr(list).filter((f) => f.name === name);
// Stond het leengoed niet in een meting die niet vol was, dan was het toen niet van de speler.
const lostAt = (p, name) => Array.isArray(p.fiefStats) && p.fiefStats.length < MAX_FIEFS && !named(p.fiefStats, name).length;

// { loyalty, prosperity }: elk [{ day, date, v, cut }] van oud naar nieuw, met de stand van nu als laatste, of null onder de twee punten.
// cut: vanaf het vorige punt loopt geen lijn (gespeeld zonder de mod, of het leengoed was even niet van de speler).
// list: de sessies uit timeline(), nieuwste eerst. null als er niets te tekenen is.
export function fiefCourse(list, snap, f) {
  const name = str(f.name);
  if (!name || named(obj(snap).fiefs, name).length !== 1) return null;
  const out = Object.fromEntries(KEYS.map((k) => {
    const pts = [];
    let cut = false;
    const add = (day, date, v) => {
      const last = pts[pts.length - 1];
      if (last && day <= last.day) return;
      pts.push({ day, date, v, cut: Boolean(last) && (cut || day - last.day > HOLE) });
      cut = false;
    };
    chartPoints(list).forEach(({ day, date, p, cut: gap }) => {
      cut = cut || Boolean(gap) || lostAt(p, name);
      const hits = named(p.fiefStats, name);
      if (hits.length === 1 && plot(hits[0][k])) add(day, date, hits[0][k]);
    });
    const now = obj(obj(snap).key);
    if (pts.length && okDay(now.day) && plot(f[k])) add(now.day, str(now.date), f[k]);
    return [k, pts.length > 1 ? pts : null];
  }));
  return KEYS.some((k) => out[k]) ? out : null;
}

// Wat er sinds de eerste meting van deze sessie veranderde: { date, of(f) }, of(f) = { loyalty, prosperity } met hele getallen of null.
// De mod bewaart de metingen op hele getallen, dus de stand van nu ook. Kwam het leengoed er later bij of was het tussendoor
// weg, dan is er geen eerlijk verschil. null zonder meting.
export function sessionChange(snap, session) {
  const points = arr(obj(session).series).filter((p) => Array.isArray(p.fiefStats) && p.fiefStats.length);
  const [first] = points;
  if (!first) return null;
  const of = (f) => {
    const name = str(f.name);
    const from = name ? named(first.fiefStats, name) : [];
    if (from.length !== 1 || named(obj(snap).fiefs, name).length !== 1 || points.some((p) => lostAt(p, name))) return {};
    return Object.fromEntries(KEYS.map((k) => [k, plot(from[0][k]) && plot(f[k]) ? Math.round(f[k]) - Math.round(from[0][k]) : null]));
  };
  return { date: str(first.date), of };
}
