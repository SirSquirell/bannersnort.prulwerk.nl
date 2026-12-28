// Vazallen (28 december): de clans in je eigen rijk, wie het volgende leengoed het meest toekomt en wie het makkelijkst wegloopt.
// Pure functies zonder React; de kaart op Realm en de briefing lezen allebei deze uitkomst.
//
// Beide zijn een volgorde van de site, geen regel uit het spel; de kaart zegt dat ook:
//   - volgende leengoed: het verschil tussen de clantier en het aantal leengoederen (tier 5 met 0 is 5), dan de sterkte.
//     Zonder bekende tier of leengoederen staat een clan niet in die volgorde;
//   - weglopen: de laagste relatie van de clanleider met jou. Onder 0 noemt de kaart hem een risico; staan alle leiders boven
//     de vriend-drempel uit het spel (zonder drempels boven 0), dan zegt de kaart dat niemand opvalt.
// Huurlingen (isMercenary) staan apart: ze dienen voor geld en krijgen geen leengoed.
import { obj, arr, str, plot, yes } from './format.js';
import { playerRole, relLimits, relationToRuler } from './model.js';
import { ownKingdom } from './recruit.js';
import { kingdomPolitics } from './politics.js';

const count = (v) => (plot(v) && v >= 0 ? v : null);
const high = (v) => (v === null ? -Infinity : v);
const byStrength = (a, b) => (high(b.strength) === high(a.strength) ? 0 : high(b.strength) - high(a.strength));

// null als de kaart er niet hoort: geen vorst, geen world.clans (oude mod), geen eigen rijk of geen andere clans daarin.
export function vassalView(snap) {
  const s = obj(snap);
  if (playerRole(s) !== 'ruler' || !Array.isArray(obj(s.world).clans)) return null;
  const own = ownKingdom(s);
  if (!own.id) return null;
  const mine = arr(s.world.clans).filter((c) => str(c.name) && c.kingdomId === own.id);
  const me = mine.find((c) => yes(c.isPlayer)) || mine.find((c) => c.name === obj(s.clan).name) || null;
  const rows = mine.filter((c) => c !== me).map((c, i) => {
    const tier = count(c.tier);
    const fiefs = count(c.fiefs);
    const merc = yes(c.isMercenary);
    return {
      key: `${c.name}#${i}`,
      name: c.name,
      leader: str(c.leader),
      tier,
      fiefs,
      strength: count(c.strength),
      relation: relationToRuler(c),
      merc,
      gap: merc || tier === null || fiefs === null ? null : tier - fiefs,
      order: null,
    };
  });
  if (!rows.length) return null;

  const vassals = rows.filter((c) => !c.merc);
  const next = vassals.filter((c) => c.gap !== null).sort((a, b) => b.gap - a.gap || byStrength(a, b));
  next.forEach((c, i) => { c.order = i + 1; });

  const limits = relLimits(s);
  const friend = limits ? limits.friendAbove : 0;
  const known = vassals.filter((c) => c.relation !== null).sort((a, b) => a.relation - b.relation);
  const low = known.length ? { level: known[0].relation < 0 ? 'risk' : known[0].relation > friend ? 'calm' : 'watch', clans: known, all: known.length === vassals.length } : null;

  // De som van trouwe en vijandige clans, met dezelfde grenzen als Kingdom politics.
  const p = kingdomPolitics(s);
  return {
    kingdom: own.name,
    limits,
    me: me ? { tier: count(me.tier), fiefs: count(me.fiefs), strength: count(me.strength) } : null,
    vassals: [...next, ...vassals.filter((c) => c.gap === null).sort(byStrength)],
    mercs: rows.filter((c) => c.merc).sort(byStrength),
    next,
    low,
    sides: p && p.mode === 'ruler' ? { loyal: p.yours, against: p.theirs } : null,
  };
}
