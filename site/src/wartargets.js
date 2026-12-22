// War targets (22 december): de andere rijken naast het jouwe, voor een vorst die een oorlog overweegt.
// Pure functie zonder React; de kaart op Realm en de briefing lezen allebei deze uitkomst.
//
// Alleen feiten uit de upload en een vaste volgorde, geen score: rijken met fiefs eerst, dan de laagste
// sterkte (onbekend onderaan). Oorlogen gelden van twee kanten: het staat in `wars` van het ene of van
// het andere rijk. Jij telt niet mee bij de vijanden van een rijk. Een vijand die niet in
// world.kingdoms staat (mod) heeft geen naam of sterkte: die telt in `unknown`, zijn id komt nergens
// in beeld. Tribute en vredesduur komen uit warStatusView: peaceDays = dagen vrede, tribute per dag.
import { obj, arr, str, strs, plot } from './format.js';
import { playerRole, warStatusView } from './model.js';
import { ownKingdom } from './recruit.js';

const num = (v) => (plot(v) && v >= 0 ? v : null);

// null als de kaart er niet hoort: geen vorst, geen eigen rijk te vinden, geen andere rijken (oude mod).
export function warTargets(snap) {
  const s = obj(snap);
  if (playerRole(s) !== 'ruler') return null;
  const own = ownKingdom(s);
  if (!own.id) return null;
  const byId = new Map(arr(obj(s.world).kingdoms).filter((k) => str(k.id) && str(k.name)).map((k) => [k.id, k]));

  // Vijanden per rijk, van twee kanten.
  const foes = new Map();
  const add = (a, b) => { if (!foes.has(a)) foes.set(a, new Set()); foes.get(a).add(b); };
  byId.forEach((k, id) => strs(k.wars).forEach((x) => { if (x !== id) { add(id, x); add(x, id); } }));

  const status = warStatusView(s) || { wars: [], peaces: [] };
  const find = (list, k) => list.find((w) => (w.id ? w.id === k.id : w.name === k.name)) || null;
  const mine = num(obj(byId.get(own.id)).strength) ?? num(obj(s.kingdom).strength);

  const rows = [...byId.values()].filter((k) => k.id !== own.id).map((k) => {
    const against = [...(foes.get(k.id) || [])];
    const others = against.filter((id) => id !== own.id);
    const enemies = others.filter((id) => byId.has(id)).map((id) => ({ name: byId.get(id).name, strength: num(byId.get(id).strength) }));
    const known = enemies.filter((e) => e.strength !== null);
    const atWar = against.includes(own.id) || Boolean(find(status.wars, k));
    const peace = atWar ? null : find(status.peaces, k);
    const strength = num(k.strength);
    return {
      name: k.name,
      ruler: str(k.rulerName),
      strength,
      share: strength !== null && mine ? Math.round((strength / mine) * 100) : null,
      fiefs: num(k.fiefs),
      atWar,
      enemies,
      unknown: others.length - enemies.length,
      enemyStrength: known.length ? known.reduce((t, e) => t + e.strength, 0) : null,
      partial: known.length < others.length,
      theyPay: peace ? peace.theyPay : null,
      wePay: peace ? peace.wePay : null,
      daysLeft: peace ? peace.daysLeft : null,
      peaceDays: peace ? peace.peaceDays : null,
    };
  });
  if (!rows.length) return null;
  const last = (v) => (v === null ? Infinity : v);
  rows.sort((a, b) => (b.fiefs > 0) - (a.fiefs > 0) || (last(a.strength) === last(b.strength) ? 0 : last(a.strength) - last(b.strength)));
  return { kingdom: own.name, strength: mine, rows };
}
