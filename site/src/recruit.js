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
import { where } from './route.js';
import { isNum, obj, arr, str, yes } from './format.js';
import { playerRole, relLimits } from './model.js';
import { T } from './text.js';

export const RECRUIT_GROUPS = ['none', 'mercs', 'vassals'];

const rel = (v) => (isNum(v) ? v : -Infinity);
const strength = (c) => (isNum(c.strength) ? c.strength : 0);
const first = (c) => (c.canDefect === true ? 1 : 0);
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);

// Het eigen rijk als { id, name }: clan.kingdomId, anders de eigen rij in world.clans, anders de naam van
// het rijk in world.kingdoms. id is null als dat niet te vinden is.
export function ownKingdom(snap) {
  const s = obj(snap);
  const world = obj(s.world);
  const mine = arr(world.clans).find((c) => yes(c.isPlayer)) || {};
  const kingdoms = arr(world.kingdoms);
  const name = str(obj(s.kingdom).name) || str(obj(s.clan).kingdom);
  const id = str(obj(s.clan).kingdomId) || str(mine.kingdomId) || (name ? str((kingdoms.find((k) => k.name === name) || {}).id) : null);
  return { id, name: str((kingdoms.find((k) => id && k.id === id) || {}).name) || name };
}

// Waar je de leider kunt vinden, voor de kaart en de briefing; null als niets bekend is. Gevangen gaat
// voor; dan de laatst bekende plek, anders de zetel van de clan (mod 0.7.0) met "not met yet" als
// het spel zegt dat je de leider nog niet kent (leaderMet false; ontbreekt het, dan niets).
export function whereText(c) {
  const R = T.recruit;
  if (c.prisoner) return c.place ? R.prisonerNear(c.place) : R.prisoner;
  const at = c.place ? R.lastSeen(c.place) : c.seat ? R.trySeat(c.seat) : null;
  if (c.met !== false) return at;
  return at ? `${at}, ${R.notMet}` : R.notMetOnly;
}

// "Ingalther of dey Cortain". Zit de clannaam al in de naam van de leider ("Phelenos of the Eleftheroi"), dan alleen de
// naam. Hele woorden, zodat een korte clannaam uit een mod niet toevallig in een naam past.
const plain = (v) => ` ${v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
export function leaderOf(leader, clan) {
  if (!str(leader)) return clan;
  return plain(leader).includes(plain(clan)) ? leader : T.recruit.leaderOf(leader, clan);
}

// Voor de planlijst (plan.js): met wie je praat, en waar die nu is als momentopname.
export const talkPlan = (c) => ({ text: T.plans.todo.talk(leaderOf(c.leader, c.name)), detail: whereText(c) });

// null als de kaart er niet hoort: geen vorst, geen world-blok (oude mod) of geen eigen rijk te vinden.
export function recruitTargets(snap) {
  const s = obj(snap);
  if (playerRole(s) !== 'ruler') return null;
  const world = obj(s.world);
  if (!Array.isArray(world.clans)) return null;

  const all = arr(world.clans).filter((c) => str(c.name));
  const kingdoms = arr(world.kingdoms);
  const own = ownKingdom(s);
  const kid = own.id;
  if (!kid) return null;

  const byId = new Map(kingdoms.filter((k) => str(k.id)).map((k) => [k.id, k]));
  const myWars = new Set(ids(obj(byId.get(kid)).wars));
  const isRulingOf = (c, k) => {
    if (!k) return false;
    if (str(k.rulingClan)) return c.name === k.rulingClan;
    return Boolean(str(k.rulerName)) && c.leader === k.rulerName;
  };

  // Of de data waar de leider is al meestuurt (mod 0.6.0); een oude mod heeft het veld bij geen clan.
  const hasPlaces = all.some((c) => ['leaderSettlement', 'leaderIsPrisoner', 'seat'].some((f) => Object.hasOwn(c, f)));
  // Zetel (mod 0.7.0): alleen dan de extra uitleg bij de kolom Where.
  const hasSeats = all.some((c) => str(c.seat));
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
      seat: str(c.seat),
      // false alleen als het spel zegt dat je de leider nog niet kent; ontbreekt het, dan null.
      met: typeof c.leaderMet === 'boolean' ? c.leaderMet : null,
      // Kaartpositie van de laatst bekende plek, anders van de zetel; null bij een oude mod.
      at: where(c),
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
    kingdom: own.name,
    limits: relLimits(s),
    hasPlaces,
    hasSeats,
    hasDefect,
    count: groups.reduce((t, g) => t + g.clans.length, 0),
    groups,
  };
}
