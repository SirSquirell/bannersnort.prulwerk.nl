// Afgeleide gegevens uit mod a0.5.0: huwelijk, gevangen lords, toernooien, quests op aanbod, dorpen en
// werkplaatsen per stad. Pure functies zonder React; de kaarten, het advies en de briefing lezen
// allemaal deze uitkomst. Alles is optioneel: een oude upload heeft de velden niet, dan geeft elke
// functie null (of null als advies) en valt de kaart of regel weg. Elk veld kan van het verkeerde type
// zijn; dat wordt overgeslagen, nooit een fout. Ids zijn alleen sleutels in een Map; ze komen nooit in
// het DOM, een pad of een class.
import { T } from './text.js';
import { isNum, plot, obj, arr, str, yes } from './format.js';

const MAX_MARRIAGE = 40;
const MAX_CAPTIVES = 60;
const MAX_TOURNAMENTS = 30;
const MAX_ISSUES = 60;
const MAX_TOWNS = 60;
const MAX_VILLAGES = 12;
const MAX_WORKSHOPS = 8;

// Getal of null; bedragen en prijzen alleen als ze groter dan 0 zijn.
const num = (v) => (plot(v) ? v : null);
const money = (v) => (plot(v) && v > 0 ? v : null);

// Rijk-id naar { name, strength } uit world.kingdoms; voor de namen bij een kandidaat of gevangene.
function kingdomMap(snap) {
  const m = new Map();
  arr(obj(snap.world).kingdoms).forEach((k) => {
    if (str(k.id) && !m.has(k.id)) m.set(k.id, { name: str(k.name), strength: num(k.strength) });
  });
  return m;
}
const kingdomName = (map, id) => (str(id) && map.has(id) ? map.get(id).name : null);

/* ---------------------------------------------------------------- huwelijk */

// snapshot.marriage = { married, spouse?, candidates? }. null zonder blok of zonder echte true/false.
// Getrouwd: alleen de partner. Anders de kandidaten zoals de mod ze stuurt (hoogste clantier eerst).
export function marriageView(snap) {
  const m = obj(snap.marriage);
  if (typeof m.married !== 'boolean') return null;
  if (m.married) return { married: true, spouse: str(m.spouse), candidates: [], listed: false };
  const kmap = kingdomMap(snap);
  const candidates = arr(m.candidates).filter((c) => str(c.name)).slice(0, MAX_MARRIAGE).map((c) => ({
    name: c.name,
    clan: str(c.clan),
    kingdomId: str(c.kingdomId),
    kingdom: kingdomName(kmap, c.kingdomId),
    age: num(c.age),
    relation: num(c.relation),
    tier: num(c.clanTier),
    traits: c.traits,
  }));
  return { married: false, spouse: null, candidates, listed: Array.isArray(m.candidates) };
}

// Rijken die als sterk gelden: het eigen rijk en de drie sterkste rijken in world.kingdoms.
function strongKingdoms(snap) {
  const set = new Set();
  const own = str(obj(snap.clan).kingdomId);
  if (own) set.add(own);
  arr(obj(snap.world).kingdoms)
    .filter((k) => str(k.id) && isNum(k.strength))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3)
    .forEach((k) => set.add(k.id));
  return set;
}

// De beste kandidaat voor het advies: niet getrouwd, clantier 4 of hoger en in het eigen of een sterk
// rijk. Hoogste tier, dan hoogste relatie. null als er geen is.
export function marriagePick(snap) {
  const v = marriageView(snap);
  if (!v || v.married) return null;
  const strong = strongKingdoms(snap);
  const list = v.candidates.filter((c) => c.tier !== null && c.tier >= 4 && c.kingdomId && strong.has(c.kingdomId));
  list.sort((a, b) => b.tier - a.tier || (b.relation ?? -Infinity) - (a.relation ?? -Infinity));
  return list[0] || null;
}

/* ---------------------------------------------------------------- gevangen lords */

// snapshot.captives: eigen clanleden bovenaan (met losgeld), de rest gegroepeerd op wie ze vasthoudt.
// Groepen waar jouw clan de vasthouder is eerst, dan de grootste groep. null zonder lijst.
export function captivesView(snap) {
  if (!Array.isArray(snap.captives)) return null;
  const kmap = kingdomMap(snap);
  const rows = arr(snap.captives).filter((c) => str(c.name)).slice(0, MAX_CAPTIVES).map((c) => ({
    name: c.name,
    clan: str(c.clan),
    kingdom: kingdomName(kmap, c.kingdomId),
    heldBy: str(c.heldBy),
    faction: str(c.heldByFaction),
    inSettlement: yes(c.inSettlement),
    own: yes(c.ownClan),
    byYou: yes(c.heldByYou),
    ransom: money(c.ransom),
  }));
  const own = rows.filter((r) => r.own);
  const groups = new Map();
  rows.filter((r) => !r.own).forEach((r) => {
    const key = `${r.heldBy || ''}\u0000${r.faction || ''}`;
    if (!groups.has(key)) groups.set(key, { heldBy: r.heldBy, faction: r.faction, inSettlement: r.inSettlement, byYou: r.byYou, rows: [] });
    groups.get(key).rows.push(r);
  });
  const list = [...groups.values()].sort((a, b) => (b.byYou === true) - (a.byYou === true) || b.rows.length - a.rows.length || String(a.heldBy).localeCompare(String(b.heldBy)));
  return { own, groups: list, total: rows.length };
}

// "held in Town" of "held by Party"; null zonder naam.
export const heldText = (r) => (r.heldBy ? (r.inSettlement ? T.captives.heldIn(r.heldBy) : T.captives.heldBy(r.heldBy)) : null);

/* ---------------------------------------------------------------- toernooien en quests */

// world.tournaments: [{ town, townId, prize?, prizeValue?, hostile? }]. Volgorde van de mod (duurste prijs eerst).
export function tournamentsView(snap) {
  const list = obj(snap.world).tournaments;
  if (!Array.isArray(list)) return null;
  return arr(list).filter((t) => str(t.town)).slice(0, MAX_TOURNAMENTS).map((t) => ({
    town: t.town,
    townId: str(t.townId),
    prize: str(t.prize),
    prizeValue: money(t.prizeValue),
    hostile: yes(t.hostile),
  }));
}

// world.issues: [{ title, giver, settlement?, relation, isLord? }]. Volgorde van de mod (hoogste relatie eerst).
// isLord alleen als echt true een lord; al het andere is een notable.
export function issuesView(snap) {
  const list = obj(snap.world).issues;
  if (!Array.isArray(list)) return null;
  return arr(list).filter((q) => str(q.title)).slice(0, MAX_ISSUES).map((q) => ({
    title: q.title,
    giver: str(q.giver),
    settlement: str(q.settlement),
    relation: num(q.relation),
    lord: yes(q.isLord),
  }));
}

// snapshot.storyHeroes (mod 0.6.1): de twee mentoren uit de hoofdquest, [{ role, name, settlement?,
// isPrisoner?, isDead? }]. Ontbreekt in sandbox en bij een oude mod: dan null. role is alleen een sleutel
// in T.mentors.roles; een onbekende rol geeft geen label, alleen de naam. Hooguit MAX_MENTORS regels.
const MAX_MENTORS = 4;
export function mentorsView(snap) {
  const list = obj(snap).storyHeroes;
  if (!Array.isArray(list)) return null;
  const rows = arr(list).filter((h) => str(h.name)).slice(0, MAX_MENTORS).map((h) => {
    const near = str(h.settlement);
    const state = yes(h.isDead) ? 'dead' : yes(h.isPrisoner) ? 'prisoner' : near ? 'near' : null;
    return {
      name: h.name,
      role: typeof h.role === 'string' && Object.hasOwn(T.mentors.roles, h.role) ? T.mentors.roles[h.role] : null,
      state,
      status: state === 'dead' ? T.mentors.dead : state === 'prisoner' ? T.mentors.prisoner : state === 'near' ? T.mentors.near(near) : T.dash,
    };
  });
  return rows.length ? rows : null;
}

/* ---------------------------------------------------------------- steden: dorpen en werkplaatsen */

// world.towns gekoppeld aan world.trade via townId (= world.trade.towns[].id): of de stad in oorlog is met
// de speler, hoeveel prijzen bekend zijn en wat het hoofdproduct van een dorp er kost (de koopprijs in
// die stad, zolang de prijs niet verlopen is). world.tournaments (zelfde townId) markeert steden met een
// toernooi. null zonder world.towns.
export function townsView(snap) {
  const world = obj(snap.world);
  if (!Array.isArray(world.towns)) return null;
  const trade = obj(world.trade);
  const today = plot(obj(snap.key).day) ? snap.key.day : null;
  const idByName = new Map();
  arr(trade.items).forEach((it) => { if (str(it.id) && str(it.name) && !idByName.has(it.name)) idByName.set(it.name, it.id); });
  const priced = new Map(); // townId -> { hostile, goods: Map(itemId -> koopprijs), known }
  arr(trade.towns).forEach((t) => {
    if (!str(t.id) || priced.has(t.id)) return;
    const goods = new Map();
    arr(t.goods).forEach((g) => {
      if (!str(g.item) || !(plot(g.buy) && g.buy > 0)) return;
      if (plot(g.until) && today !== null && g.until < today) return;
      if (!goods.has(g.item)) goods.set(g.item, g.buy);
    });
    priced.set(t.id, { hostile: yes(t.hostile), goods, known: arr(t.goods).length });
  });
  const tournaments = new Set((tournamentsView(snap) || []).map((t) => t.townId).filter(Boolean));

  const rows = arr(world.towns).filter((t) => str(t.town)).slice(0, MAX_TOWNS).map((t) => {
    const p = str(t.townId) && priced.has(t.townId) ? priced.get(t.townId) : null;
    const villages = arr(t.villages).filter((v) => str(v.name)).slice(0, MAX_VILLAGES).map((v) => {
      const produces = str(v.produces);
      const id = produces && idByName.has(produces) ? idByName.get(produces) : null;
      return { name: v.name, produces, price: p && id && p.goods.has(id) ? p.goods.get(id) : null };
    });
    const workshops = arr(t.workshops).filter((w) => str(w.type)).slice(0, MAX_WORKSHOPS).map((w) => ({
      type: w.type,
      owner: str(w.owner),
      mine: yes(w.mine),
      forSale: yes(w.forSale),
      price: money(w.price),
    }));
    return {
      town: t.town,
      townId: str(t.townId),
      villages,
      workshops,
      hostile: p ? p.hostile : false,
      known: p ? p.known : null,
      tournament: Boolean(str(t.townId)) && tournaments.has(t.townId),
    };
  });
  const s = obj(world.workshopSlots);
  const slots = isNum(s.owned) && isNum(s.max) ? { owned: s.owned, max: s.max, free: Math.max(0, s.max - s.owned) } : null;
  return { rows, slots };
}

// Voor het advies: is er een vrij slot en waar staat iets te koop? De goedkoopste met bekende prijs, anders
// de eerste zonder prijs (die noemt de eigenaar pas in het gesprek). Steden in oorlog met de speler tellen
// niet (de mod zet daar forSale al uit; hostile uit de handelsdata vangt de rest). null zonder vrij slot of
// zonder aanbod.
export function workshopPick(snap) {
  const v = townsView(snap);
  if (!v || !v.slots || v.slots.free < 1) return null;
  const offers = [];
  v.rows.forEach((t) => {
    if (t.hostile) return;
    t.workshops.forEach((w) => { if (w.forSale && !w.mine) offers.push({ town: t.town, type: w.type, price: w.price }); });
  });
  if (!offers.length) return null;
  const priced = offers.filter((o) => o.price !== null).sort((a, b) => a.price - b.price);
  const best = priced[0] || offers[0];
  return { free: v.slots.free, town: best.town, type: best.type, price: best.price };
}
