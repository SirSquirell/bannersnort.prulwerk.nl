// Rijkspolitiek: wie in je eigen rijk achter jou zou kunnen staan en wie achter de vorst. Pure functie
// zonder React; de kaart op Realm en de briefing lezen allebei deze uitkomst.
//
// Aanleiding (12 december): "Create Faction" (Secession / Abdication) in het spel van Mathijs. Hoe het
// spel (of de mod die dat toevoegt) zo'n factie beslist, weten we niet. Dit is daarom alleen een
// indeling op relaties, geen voorspelling; de kaart zegt dat ook.
//
// De regel, voor een vazal of huurling (niet de vorst). "Vriendelijk" is boven de vriend-drempel uit het
// spel (relations.limits.friendAbove, zoals Hero.IsFriend); zonder drempels boven 0.
//   - Ruler's side: de heersende clan, en elke clan waarvan de leider vriendelijk is met de vorst en
//     de vorst hoger heeft dan jou.
//   - Could back you: de leider heeft jou hoger dan de vorst, en is vriendelijk met jou of staat op
//     0 of hoger met jou en negatief met de vorst (wie jou niet mag, hoort er niet bij). Aangepast op 12 december na toetsing aan een echt spel (drempel
//     50): leiders als +7 / -46 of +39 / -23 vielen eerst onder Undecided, terwijl juist zij een factie
//     tegen de vorst steunen.
//   - Undecided: de rest, ook als een van beide relaties ontbreekt.
// Gelijk tegenover jou en de vorst is dus altijd Undecided. Een ontbrekende relatie met de vorst telt
// als onbekend, niet als 0.
//
// Voor de vorst zelf een spiegelbeeld op één getal (de relatie van de leider met jou, en jij bent de
// vorst): Loyal boven de vriend-drempel, Against you onder de vijand-drempel, Wavering daartussen.
// Zonder drempels: boven 0, onder 0 en precies 0 of onbekend.
//
// Huurlingen (isMercenary) staan apart en tellen niet mee in de sommen: ze dienen voor geld. Of ze in
// het spel meestemmen weten we voor zo'n factie niet zeker, dus de site zegt alleen "mercenary".
import { isNum, obj, arr, str, yes } from './format.js';
import { playerRole, relLimits, standing } from './model.js';

const strength = (c) => (isNum(c.strength) ? c.strength : 0);

function group(key, clans) {
  const list = clans.slice().sort((a, b) => strength(b) - strength(a));
  return { key, clans: list, count: list.length, strength: list.reduce((s, c) => s + strength(c), 0) };
}

// null als de kaart er niet hoort: geen world-blok (oude mod), geen rijk, of geen andere clans in het rijk.
export function kingdomPolitics(snap) {
  const s = obj(snap);
  const world = obj(s.world);
  if (!Array.isArray(world.clans)) return null;
  const role = playerRole(s);
  if (role === 'none') return null;

  const all = arr(world.clans).filter((c) => str(c.name));
  const mine = all.find((c) => yes(c.isPlayer)) || null;
  // Het rijk: uit clan.kingdomId, anders uit de eigen rij in world.clans.
  const kid = str(obj(s.clan).kingdomId) || (mine ? str(mine.kingdomId) : null);
  if (!kid) return null;

  const k = arr(world.kingdoms).find((x) => x.id === kid) || {};
  const rulingClan = str(k.rulingClan) || str(obj(s.kingdom).rulingClan);
  const rulerName = str(k.rulerName) || str(obj(s.kingdom).ruler);
  const isRuling = (c) => (rulingClan ? c.name === rulingClan : Boolean(rulerName) && c.leader === rulerName);

  const others = all.filter((c) => c.kingdomId === kid && !yes(c.isPlayer));
  if (!others.length) return null;

  const limits = relLimits(s);
  const friendly = (v) => isNum(v) && v > (limits ? limits.friendAbove : 0);
  const hostile = (v) => isNum(v) && v < (limits ? limits.enemyBelow : 0);

  const ruler = role === 'ruler';
  const voters = others.filter((c) => !yes(c.isMercenary));
  const mercs = others.filter((c) => yes(c.isMercenary));
  const buckets = ruler ? { loyal: [], wavering: [], against: [] } : { backYou: [], rulerSide: [], undecided: [] };

  voters.forEach((c) => {
    const you = c.leaderRelation;
    const toRuler = c.leaderRelationWithRuler;
    if (ruler) {
      // De heersende clan is hier je eigen clan; staat er toch een andere, dan telt hij als gewone clan.
      buckets[friendly(you) ? 'loyal' : hostile(you) ? 'against' : 'wavering'].push(c);
    } else if (isRuling(c)) {
      buckets.rulerSide.push(c);
    } else if (friendly(toRuler) && isNum(you) && toRuler > you) {
      buckets.rulerSide.push(c);
    } else if (isNum(you) && isNum(toRuler) && you > toRuler && (friendly(you) || (you >= 0 && toRuler < 0))) {
      buckets.backYou.push(c);
    } else {
      buckets.undecided.push(c);
    }
  });

  const groups = Object.entries(buckets).map(([key, list]) => group(key, list));
  const by = Object.fromEntries(groups.map((g) => [g.key, g]));
  const me = {
    name: mine ? mine.name : str(obj(s.clan).name),
    tier: mine && isNum(mine.tier) ? mine.tier : isNum(obj(s.clan).tier) ? s.clan.tier : null,
    strength: mine && isNum(mine.strength) ? mine.strength : null,
  };
  const mine0 = isNum(me.strength) ? me.strength : 0;
  // De relatie van de vorst met jou (niet als je zelf vorst bent): uit de rij van de heersende clan, anders
  // uit relations.lords (isRuler in je eigen rijk). null zonder naam of zonder getal.
  let rulerRel = null;
  if (!ruler && rulerName) {
    const rc = voters.find(isRuling);
    const lord = arr(obj(s.relations).lords).find((l) => yes(l.isRuler) && l.kingdomId === kid && isNum(l.relation));
    const rel = rc && isNum(rc.leaderRelation) ? rc.leaderRelation : lord ? lord.relation : null;
    if (isNum(rel)) rulerRel = { name: rulerName, relation: rel, standing: limits ? standing(rel, limits) : null };
  }
  return {
    mode: ruler ? 'ruler' : 'subject',
    kingdom: str(k.name) || str(obj(s.kingdom).name) || str(obj(s.clan).kingdom),
    // Naam van de heersende clan in de lijst, of null; alleen om hem zo te benoemen.
    rulingClan: ruler ? null : (voters.find(isRuling) || {}).name || null,
    limits,
    me,
    rulerRel,
    groups,
    mercs: group('mercs', mercs),
    // De vergelijking bovenaan: jouw kant (met je eigen clan) tegenover de andere kant.
    yours: ruler ? by.loyal.strength + mine0 : by.backYou.strength + mine0,
    theirs: ruler ? by.against.strength : by.rulerSide.strength,
  };
}
