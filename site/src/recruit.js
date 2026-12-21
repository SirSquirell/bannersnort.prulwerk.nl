// Clans werven (21 december): welke clans een vorst voor zijn rijk kan proberen te winnen, met wie hij
// moet spreken en waar die het laatst gezien is. Pure functie zonder React; de kaart op Realm en de
// briefing lezen allebei deze uitkomst.
//
// Alleen een indeling en een volgorde. Welke voorwaarden het spel in het gesprek stelt (prijs, relatie,
// trekken) staat niet in de data, dus hier geen eigen drempels: de kaart zegt dat ook.
//
// Kandidaten: elke clan uit world.clans behalve
//   - je eigen clan (isPlayer);
//   - clans die al in je rijk zitten (zelfde kingdomId), ook huurlingen in jouw dienst;
//   - de heersende clan van een ander rijk (rulingClan van dat rijk, anders leader === rulerName).
//     Kent de site dat rijk niet (geen rij in world.kingdoms, bijvoorbeeld een mod-rijk), dan valt
//     niets uit te sluiten en staat de clan gewoon in de lijst.
// Groepen, in deze volgorde:
//   - none: geen kingdomId;
//   - mercs: isMercenary of isMinorFaction, in dienst van een ander rijk;
//   - vassals: de rest.
// Binnen een groep eerst de clans waarvan het spel zegt dat de leider naar jou kan overlopen
// (leaderCanDefect true, mod 0.6.0), dan de hoogste relatie van de leider met jou (onbekend onderaan),
// dan de sterkste. false en ontbrekend tellen gelijk: alleen een ja van het spel zegt iets.
//
// Huurlingen (groep mercs) werf je in het spel door ze in te huren, in een ander gesprek dan overlopen;
// het spel geeft daar altijd false. Daarom bij hen geen controle (canDefect null) en telt die niet mee
// voor de volgorde of voor hasDefect; de kaart en de briefing zetten één regel bij de groepskop.
//
// leaderCanDefect is het antwoord van DefectionModel.CanHeroDefectToFaction(leider, jouw rijk). Wat dat
// model precies controleert weten we niet; het is de eigen controle van het spel, geen garantie dat de
// leider in het gesprek ja zegt (prijs en overtuigen komen daar pas).
import { isNum, obj, arr, str, yes } from './format.js';
import { playerRole, relLimits } from './model.js';

export const RECRUIT_GROUPS = ['none', 'mercs', 'vassals'];

const rel = (v) => (isNum(v) ? v : -Infinity);
const strength = (c) => (isNum(c.strength) ? c.strength : 0);
const first = (c) => (c.canDefect === true ? 1 : 0);
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);

// null als de kaart er niet hoort: geen vorst, geen world-blok (oude mod) of geen eigen rijk te vinden.
export function recruitTargets(snap) {
  const s = obj(snap);
  if (playerRole(s) !== 'ruler') return null;
  const world = obj(s.world);
  if (!Array.isArray(world.clans)) return null;

  const all = arr(world.clans).filter((c) => str(c.name));
  const kingdoms = arr(world.kingdoms);
  const mine = all.find((c) => yes(c.isPlayer)) || null;
  // Het eigen rijk: clan.kingdomId, anders de eigen rij in world.clans, anders de naam van het rijk.
  const kname = str(obj(s.kingdom).name) || str(obj(s.clan).kingdom);
  const kid = str(obj(s.clan).kingdomId) || (mine ? str(mine.kingdomId) : null)
    || (kname ? str((kingdoms.find((k) => k.name === kname) || {}).id) : null);
  if (!kid) return null;

  const byId = new Map(kingdoms.filter((k) => str(k.id)).map((k) => [k.id, k]));
  const myWars = new Set(ids(obj(byId.get(kid)).wars));
  const isRulingOf = (c, k) => {
    if (!k) return false;
    if (str(k.rulingClan)) return c.name === k.rulingClan;
    return Boolean(str(k.rulerName)) && c.leader === k.rulerName;
  };

  // Of de data waar de leider is al meestuurt (mod 0.6.0); een oude mod heeft het veld bij geen clan.
  const hasPlaces = all.some((c) => Object.hasOwn(c, 'leaderSettlement') || Object.hasOwn(c, 'leaderIsPrisoner'));
  // Idem voor de controle van het spel (leaderCanDefect, mod 0.6.0): alleen dan de uitleg bij de kaart.
  let hasDefect = false;

  const buckets = { none: [], mercs: [], vassals: [] };
  all.forEach((c) => {
    if (yes(c.isPlayer)) return;
    const ck = str(c.kingdomId);
    if (ck === kid) return;
    const k = ck ? byId.get(ck) : null;
    if (isRulingOf(c, k)) return;
    const row = {
      name: c.name,
      tier: isNum(c.tier) ? c.tier : null,
      // Een clan die overloopt neemt zijn fiefs mee.
      fiefs: isNum(c.fiefs) ? c.fiefs : null,
      strength: isNum(c.strength) ? c.strength : null,
      leader: str(c.leader),
      leaderRelation: isNum(c.leaderRelation) ? c.leaderRelation : null,
      // Relatie met de eigen vorst alleen voor een vazal; huurlingen dienen voor geld.
      withRuler: null,
      kingdom: k ? str(k.name) : null,
      atWar: Boolean(ck) && (myWars.has(ck) || ids(obj(k).wars).includes(kid)),
      place: str(c.leaderSettlement),
      prisoner: yes(c.leaderIsPrisoner),
      // true, false of null (oude mod, of het spel gaf geen antwoord).
      canDefect: typeof c.leaderCanDefect === 'boolean' ? c.leaderCanDefect : null,
    };
    const merc = Boolean(ck) && (yes(c.isMercenary) || yes(c.isMinorFaction));
    if (merc) row.canDefect = null;
    if (row.canDefect !== null) hasDefect = true;
    if (!ck) buckets.none.push(row);
    else if (merc) buckets.mercs.push(row);
    else {
      row.withRuler = isNum(c.leaderRelationWithRuler) ? c.leaderRelationWithRuler : null;
      buckets.vassals.push(row);
    }
  });

  const groups = RECRUIT_GROUPS.map((key) => ({
    key,
    clans: buckets[key].slice().sort((a, b) => first(b) - first(a) || rel(b.leaderRelation) - rel(a.leaderRelation) || strength(b) - strength(a)),
  })).filter((g) => g.clans.length);

  return {
    kingdom: str(obj(byId.get(kid)).name) || kname,
    limits: relLimits(s),
    hasPlaces,
    hasDefect,
    count: groups.reduce((t, g) => t + g.clans.length, 0),
    groups,
  };
}
