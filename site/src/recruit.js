// Clans werven (21 december): welke clans een vorst voor zijn rijk kan proberen te winnen, met wie hij
// moet spreken en waar die het laatst gezien is. Pure functie zonder React; de kaart op Realm en de
// briefing lezen allebei deze uitkomst.
//
// Vanaf mod 0.10.2 staat ook in de data wat een leider wil hebben (leaderJoinPrice); dealOf zegt dan of hij wil praten.
// Of het overtuigen in het gesprek daarna lukt, weet de site niet: de kaart zegt dat ook.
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
// (leaderCanDefect true, mod 0.6.0; met prijs: wil praten, meer goud nodig, onbekend, weigert), dan de hoogste relatie van de leider met jou (onbekend onderaan),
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
import { isNum, obj, arr, str, yes, n } from './format.js';
import { playerRole, relLimits } from './model.js';
import { T } from './text.js';

export const RECRUIT_GROUPS = ['none', 'mercs', 'vassals'];

const rel = (v) => (isNum(v) ? v : -Infinity);
const strength = (c) => (isNum(c.strength) ? c.strength : 0);
const DEAL_ORDER = { talks: 4, gold: 3, never: 1 };
const first = (c) => (c.canDefect !== true ? 0 : c.deal ? DEAL_ORDER[c.deal.key] : 2);

// De grens waarop een leider zegt "I am happy with my current liege. Neither your purse nor our relationship is deep
// enough": hij weigert als zijn prijs hoger is dan 250.000 + een derde van het goud dat de speler bij zich heeft, met
// een ondergrens van 500.000 en een plafond van 2.000.000 (nagelezen in het spel 1.5.8, LordDefectionCampaignBehavior,
// conversation_lord_persuade_option_reaction_pre_reject_on_condition). Goud op een bank van een mod telt niet mee.
const LIMIT_MIN = 500000;
const LIMIT_MAX = 2000000;
const LIMIT_BASE = 250000;

// null zonder prijs (oude mod). key: never (geen bedrag helpt), gold (meer goud bij je nodig) of talks.
// need: zoveel moet je bij je hebben om het gesprek te krijgen en de prijs te kunnen betalen.
export function dealOf(price, gold) {
  if (!isNum(price)) return null;
  if (price > LIMIT_MAX) return { key: 'never', price, need: null };
  const need = price > LIMIT_MIN ? (price - LIMIT_BASE) * 3 : price;
  return { key: isNum(gold) && gold >= need ? 'talks' : 'gold', price, need };
}

// De regel op de kaart en in de briefing; null als het spel geen antwoord gaf.
export function dealText(c) {
  const R = T.recruit;
  if (c.canDefect === null) return null;
  if (!c.canDefect) return R.checkNo;
  if (!c.deal) return R.checkYes;
  if (c.deal.key === 'never') return R.dealNever;
  if (!c.deal.price) return R.dealFree;
  return c.deal.key === 'gold' ? R.dealGold(n(c.deal.need), n(c.deal.price)) : R.dealTalks(n(c.deal.price));
}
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
  // Idem voor de prijs (leaderJoinPrice, mod 0.10.2).
  let hasPrice = false;
  const gold = obj(s.hero).gold;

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
    row.deal = row.canDefect ? dealOf(c.leaderJoinPrice, gold) : null;
    if (row.deal) hasPrice = true;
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
    hasPrice,
    count: groups.reduce((t, g) => t + g.clans.length, 0),
    groups,
  };
}
