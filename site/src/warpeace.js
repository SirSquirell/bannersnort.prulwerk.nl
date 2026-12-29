// Oorlog en vrede (29 december): alle andere rijken naast het jouwe op één plek, voor Realm > War en de briefing. Pure functie zonder
// React. Vervangt War targets, War status, Peace with tribute en Wars elsewhere, die elk een stuk van dezelfde rijken toonden.
//
// Alleen feiten uit de upload en een vaste volgorde, geen score: in oorlog met jou, dan lopende tribute, dan de rest; daarbinnen
// rijken met fiefs eerst en dan de laagste sterkte (onbekend onderaan).
//
// Wie met wie vecht: uit warPairs, want die komt met elke upload mee. world.kingdoms[].wars kan tien minuten ouder zijn en telt alleen
// als warPairs ontbreekt, vol zit of door twee rijken met dezelfde naam niets zegt. Jij telt niet mee bij de vijanden van een rijk. Een
// vijand zonder naam (mod) telt in `unknown`; zijn id komt nergens in beeld.
import { obj, arr, str, strs, plot } from './format.js';
import { enemyIds, enemyInfo, playerRole, warInfo, warStatusView } from './model.js';
import { ownKingdom } from './recruit.js';

const num = (v) => (plot(v) && v >= 0 ? v : null);
const MAX_PAIRS = 200; // zoveel stuurt de mod er hooguit
const last = (v) => (v === null ? Infinity : v);

// { role, kingdom, strength, rows, verdict }, of null als er niets te tonen is. Een huurling krijgt alleen de oorlogen van het rijk waarvoor
// hij vecht: over vrede en tribute gaat hij niet.
//
// verdict (alleen vorst en vazal): kan er nog een oorlog bij? Opgeteld wordt wat je vijanden nu samen hebben plus één ander rijk.
//   - already: je vijanden hebben nu al meer sterkte dan jouw rijk;
//   - some: met een van `names` erbij wel, sterkste eerst;
//   - none: met geen enkel rijk erbij. Alleen als elke sterkte bekend is.
export function warPeace(snap) {
  const s = obj(snap);
  const role = playerRole(s);
  const own = ownKingdom(s);
  const info = warInfo(s);
  const ei = enemyInfo(s);
  const status = obj(warStatusView(s));
  const all = arr(status.all);

  const rows = [];
  const find = (id, name) => (id && rows.find((r) => r.id === id)) || rows.find((r) => r.name === name && !(id && r.id)) || null;
  const isOwn = (id, name) => (id && own.id ? id === own.id : Boolean(name) && name === own.name);
  const add = (id, name, k = {}) => {
    if (!name || isOwn(id, name) || find(id, name)) return;
    rows.push({ id, name, ruler: str(k.rulerName) || str(k.ruler), strength: num(k.strength), fiefs: num(k.fiefs) });
  };
  arr(obj(s.world).kingdoms).forEach((k) => add(str(k.id), str(k.name), k));
  all.forEach((w) => add(w.id, w.name));
  info.mine.forEach((w) => add(null, w.name, w));
  info.others.forEach((w) => { add(null, w.a); add(null, w.b); });

  // Vijanden per rijk, van twee kanten.
  const foes = new Map(rows.map((r) => [r, new Set()]));
  let ghosts = null;
  if (info.hasPairs && arr(s.warPairs).length < MAX_PAIRS && new Set(rows.map((r) => r.name)).size === rows.length) {
    info.others.forEach((w) => {
      const [a, b] = [find(null, w.a), find(null, w.b)];
      if (a && b && a !== b) { foes.get(a).add(b); foes.get(b).add(a); }
    });
  } else {
    ghosts = new Map(rows.map((r) => [r, new Set()]));
    arr(obj(s.world).kingdoms).forEach((k) => {
      const a = rows.find((r) => r.id && r.id === k.id);
      strs(k.wars).forEach((id) => {
        const b = rows.find((r) => r.id === id);
        if (!a || a === b || id === own.id) return;
        if (b) { foes.get(a).add(b); foes.get(b).add(a); } else ghosts.get(a).add(id);
      });
    });
  }

  const ids = enemyIds(s, own.id);
  const enemy = (r) => (rows.filter((x) => x.name === r.name).length > 1 ? null : ei.enemies.find((e) => e.name === r.name) || null);
  rows.forEach((r) => {
    const w = all.find((x) => (x.id && r.id ? x.id === r.id : x.name === r.name)) || null;
    r.atWar = r.id ? ids.has(r.id) : Boolean(enemy(r) || (w && w.atWar));
    // Sterkte en fiefs uit `wars` zijn verser dan die uit world.kingdoms.
    const e = r.atWar ? enemy(r) : null;
    if (e) { r.strength = num(e.strength) ?? r.strength; r.fiefs = num(e.fiefs) ?? r.fiefs; }
    r.war = r.atWar && w && w.atWar ? w : null;
    const pact = w || {};
    r.theyPay = pact.theyPay ?? null;
    r.wePay = pact.wePay ?? null;
    r.daysLeft = r.theyPay || r.wePay ? pact.daysLeft : null;
    r.peaceDays = !r.atWar && w && !w.atWar ? pact.peaceDays : null;
  });
  const share = (v) => (v !== null && ei.own ? Math.round((v / ei.own) * 100) : null);
  const total = rows.filter((r) => r.atWar).reduce((t, r) => t + (r.strength || 0), 0);
  const votes = role === 'ruler' || role === 'vassal';
  const outnumbered = Boolean(ei.own) && total > ei.own;
  rows.forEach((r) => {
    const enemies = [...foes.get(r)];
    const known = enemies.filter((e) => e.strength !== null);
    r.enemies = enemies.map((e) => e.name);
    r.unknown = ghosts ? ghosts.get(r).size : 0;
    r.enemyStrength = known.length ? known.reduce((t, e) => t + e.strength, 0) : null;
    r.partial = known.length < enemies.length + r.unknown;
    r.share = share(r.strength);
    // Met jouw oorlogen erbij: alleen zinnig als je er een hebt en ze samen nog niet boven je eigen sterkte zitten.
    r.withWars = votes && !r.atWar && total && !outnumbered && r.strength !== null ? share(total + r.strength) : null;
    r.over = Boolean(ei.own) && votes && !r.atWar && !outnumbered && r.strength !== null && total + r.strength > ei.own;
  });

  const list = role === 'mercenary' ? rows.filter((r) => r.atWar) : rows;
  if (!list.length) return null;
  const group = (r) => (r.atWar ? 0 : r.theyPay || r.wePay ? 1 : 2);
  list.sort((a, b) => group(a) - group(b) || (b.fiefs > 0) - (a.fiefs > 0) || (last(a.strength) === last(b.strength) ? 0 : last(a.strength) - last(b.strength)));

  const wars = list.filter((r) => r.atWar);
  const peace = list.filter((r) => !r.atWar);
  let verdict = null;
  if (votes && ei.own) {
    const over = peace.filter((r) => r.over).sort((a, b) => b.strength - a.strength);
    if (outnumbered) verdict = { kind: 'already', total, count: wars.length };
    else if (over.length) verdict = { kind: 'some', names: over.map((r) => r.name), count: wars.length };
    else if (peace.length && list.every((r) => r.strength !== null)) verdict = { kind: 'none', count: wars.length };
  }
  return { role, kingdom: own.name, strength: ei.own, rows: list, wars: wars.length, tribute: votes ? list.reduce((t, r) => t + (r.theyPay || 0) - (r.wePay || 0), 0) : 0, verdict };
}
