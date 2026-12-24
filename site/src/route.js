// Handelsroute: wat de speler waar koopt en waar hij het verkoopt, op basis van wat hij heeft. Pure functie
// zonder React; de kaart "Your route" op de tab Trade en de briefing lezen allebei deze uitkomst.
//
// Invoer (alles optioneel, schema 1):
//   snapshot.world.trade = { items: [{ id, name, weight }], towns: [{ id, name, x, y, hostile, goods: [{ item, buy, sell, until }] }] }
//   snapshot.party = { capacity, weight, x, y, speed, wage, cargo: [{ item, name, count, weight }] }
//   snapshot.key = { gold, day }
// `weight` is per stuk. `hostile` = in oorlog met de speler: daar kan hij niet handelen.
//
// Keuzes van de regisseur (13 december, zie docs/plan.md onder "Prijzen per stad"):
//   - budget = goud min 7 dagen loon (party.wage × 7, als bekend), nooit onder 0; vrije ruimte =
//     capacity − weight. Wat onbekend is, beperkt niet (de kaart zegt dat in de noot);
//   - hooguit 3 etappes, gretig: per etappe het paar steden A (kopen) → B (verkopen) met de hoogste
//     score; A ≠ B, geen van beide hostile;
//   - kopen in A: goederen met een bekende verkoopprijs in B en een positieve marge, op volgorde van
//     marge per gewichtseenheid, per goed hooguit 20 (de rumors tonen alleen de huidige prijs, en die
//     loopt op als je veel koopt), binnen budget en vrije ruimte. Zonder gewicht telt een goed als 1;
//   - etappe 1 verkoopt ook de cargo: elk goed in A of in B, waar het meer opbrengt (gelijk: A). Wat in
//     A verkocht wordt, geeft vóór het kopen ruimte en goud vrij. Cargo telt voor zijn volle
//     verkoopprijs, want wat de speler ervoor betaalde weten we niet;
//   - score = winst / afstand (huidige positie → A + A → B), hemelsbreed met x/y. Zonder positie van de
//     party alleen A → B. Kaartstand geldt zodra minstens twee steden een positie hebben; een stad
//     zonder positie doet dan niet mee (anders zou een stad zonder afstand altijd winnen). Zonder
//     kaartstand: score = winst;
//   - na elke etappe: positie = B, budget += winst; de ruimte van verkochte cargo komt erbij. Een goed
//     dat in een stad al gekocht of verkocht is, doet daar in een latere etappe niet meer mee: de prijs
//     is dan verschoven, en zo stelt de route niet drie keer dezelfde rit voor;
//   - alleen verkopen (één stad, geen inkoop) is de terugval in etappe 1 als er niets winstgevends te
//     kopen valt (geen goud, geen ruimte of geen marge) maar de speler wel cargo heeft;
//   - reistijd ruw: afstand / (speed × 24) dagen, als speed bekend is ("about"). Een prijs die verloopt
//     (until) vóór de geschatte aankomst in die stad telt niet mee. Zonder afstand naar A (geen
//     positie van de party) telt de reis daarheen als 0: een ondergrens.
// Alles kan ontbreken of van het verkeerde type zijn; ids zijn alleen sleutels in een Map en komen nooit
// in het DOM, een pad of een class.
import { obj, arr, str, plot, yes, n } from './format.js';
import { T } from './text.js';

export const STAGES = 3;
export const PER_GOOD = 20;
export const RESERVE_DAYS = 7;

const price = (v) => (plot(v) && v > 0 ? v : null);
// Positie, afstand en reistijd: ook voor de recruiting tour (tour.js), zodat er één regel is.
export const where = (o) => (plot(o.x) && plot(o.y) ? { x: o.x, y: o.y } : null);
export const dist = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null);
// Windstreek van a naar b als index in T.compass, met de klok mee vanaf noord; y loopt in het spel omhoog. null als je er al bent.
export const compass = (a, b) => (dist(a, b) < 1 ? null : (Math.round(Math.atan2(b.x - a.x, b.y - a.y) / (Math.PI / 4)) + 8) % 8);
export const speedOf = (party) => (plot(party.speed) && party.speed > 0 ? party.speed : null);
export const travelDays = (d, speed) => (d !== null && speed !== null ? d / (speed * 24) : null);
// Reistijd of afstand als tekst; null zonder kaart. Dagen op één decimaal.
export function travelText(d, km) {
  if (d !== null) { const r = Math.round(d * 10) / 10; return T.route.aboutDays(r, n(r, 1)); }
  return km !== null ? T.route.distance(n(km)) : null;
}
const weightOk = (v) => plot(v) && v > 0;

export function tradeRoute(snap) {
  const s = obj(snap);
  const trade = obj(obj(s.world).trade);
  if (!Array.isArray(trade.towns)) return null;
  const key = obj(s.key);
  const party = obj(s.party);
  const today = plot(key.day) ? key.day : null;

  // Goederen: naam en gewicht per id.
  const names = new Map();
  const weights = new Map();
  arr(trade.items).forEach((it) => {
    const id = str(it.id);
    if (!id) return;
    if (str(it.name) && !names.has(id)) names.set(id, it.name);
    if (weightOk(it.weight) && !weights.has(id)) weights.set(id, it.weight);
  });
  const nameOf = (id) => names.get(id) || id;

  // Steden met hun prijzen. Een stad zonder naam valt weg, een dubbele stad telt één keer.
  const towns = [];
  const seen = new Set();
  let hostile = 0;
  arr(trade.towns).forEach((t) => {
    const name = str(t.name);
    if (!name) return;
    const k = str(t.id) ? `i:${t.id}` : `n:${name}`;
    if (seen.has(k)) return;
    seen.add(k);
    if (yes(t.hostile)) { hostile += 1; return; }
    const goods = new Map();
    arr(t.goods).forEach((g) => {
      const item = str(g.item);
      if (!item || goods.has(item)) return;
      const until = plot(g.until) ? g.until : null;
      if (until !== null && today !== null && until < today) return;
      const buy = price(g.buy);
      const sell = price(g.sell);
      if (buy === null && sell === null) return;
      goods.set(item, { buy, sell, until });
    });
    if (goods.size) towns.push({ ix: towns.length, name, at: where(t), goods });
  });

  // Wat de speler heeft.
  const gold = plot(key.gold) && key.gold >= 0 ? key.gold : null;
  const wage = plot(party.wage) && party.wage > 0 ? party.wage : null;
  const reserve = gold !== null && wage !== null ? wage * RESERVE_DAYS : null;
  const budget0 = gold === null ? null : Math.max(0, gold - (reserve || 0));
  const capacity = plot(party.capacity) && party.capacity > 0 ? party.capacity : null;
  const load = plot(party.weight) && party.weight >= 0 ? party.weight : null;
  const free0 = capacity !== null && load !== null ? Math.max(0, capacity - load) : null;
  const speed = speedOf(party);
  const here = where(party);

  // Cargo per goed samengevoegd; zonder id of zonder aantal valt een regel weg.
  const cargoMap = new Map();
  arr(party.cargo).forEach((c) => {
    const id = str(c.item);
    const count = plot(c.count) && c.count >= 1 ? Math.floor(c.count) : 0;
    if (!id || !count) return;
    const prev = cargoMap.get(id);
    if (prev) { prev.count += count; return; }
    const w = weightOk(c.weight) ? c.weight : weights.has(id) ? weights.get(id) : 1;
    cargoMap.set(id, { id, name: str(c.name) || nameOf(id), count, w });
  });
  const cargo = [...cargoMap.values()];

  const mapped = towns.filter((t) => t.at).length >= 2;
  const unplaced = mapped ? towns.filter((t) => !t.at).length : 0;
  const days = (d) => travelDays(d, speed);

  // Prijs in een stad bij aankomst op dag t (null = onbekend); verlopen telt niet.
  const priceAt = (town, id, t, side) => {
    const p = town.goods.get(id);
    if (!p || p[side] === null) return null;
    if (p.until !== null && t !== null && p.until < t) return null;
    return p[side];
  };

  // Cargo verkopen in A of B: waar het meer opbrengt. B = null: alleen A.
  function sellCargo(list, A, tA, B, tB) {
    const atA = [];
    const atB = [];
    list.forEach((c) => {
      const a = priceAt(A, c.id, tA, 'sell');
      const b = B ? priceAt(B, c.id, tB, 'sell') : null;
      if (a === null && b === null) return;
      const line = { id: c.id, name: c.name, count: c.count, cargo: true, w: c.w };
      if (a !== null && (b === null || a >= b)) atA.push({ ...line, price: a, total: a * c.count });
      else atB.push({ ...line, price: b, total: b * c.count });
    });
    return { atA, atB };
  }

  // Regel voor de uitkomst: zonder id (sleutel) en gewicht (alleen om te rekenen).
  const plain = ({ id, w, ...line }) => line;
  const total = (list) => list.reduce((x, l) => x + l.total, 0);
  const freed = (list) => list.reduce((x, l) => x + (l.cargo ? l.w * l.count : 0), 0);

  // Eén etappe A → B (B = null: alleen cargo verkopen in A).
  function plan(A, B, st) {
    if (mapped && (!A.at || (B && !B.at))) return null;
    const toA = mapped ? dist(st.at, A.at) : null;
    const ab = B && mapped ? dist(A.at, B.at) : null;
    const dToA = days(toA);
    const dAB = B ? days(ab) : null;
    const tA = today !== null && st.clock !== null ? today + st.clock + (dToA || 0) : null;
    const tB = tA !== null && B ? tA + (dAB || 0) : null;

    const { atA, atB } = sellCargo(st.cargo, A, tA, B, tB);
    const buys = [];
    const sellB = atB.slice();
    const marks = [...atA.map((l) => `s${A.ix}|${l.id}`), ...atB.map((l) => `s${B.ix}|${l.id}`)];
    if (B) {
      let budget = st.budget === null ? null : st.budget + total(atA);
      let free = st.free === null ? null : st.free + freed(atA);
      const cands = [];
      A.goods.forEach((p, id) => {
        const buy = priceAt(A, id, tA, 'buy');
        if (buy === null) return;
        if (st.done.has(`b${A.ix}|${id}`) || st.done.has(`s${B.ix}|${id}`)) return;
        const sell = priceAt(B, id, tB, 'sell');
        if (sell === null || sell <= buy) return;
        const known = weights.has(id);
        cands.push({ id, buy, sell, w: known ? weights.get(id) : 1, known });
      });
      cands.sort((x, y) => (y.sell - y.buy) / y.w - (x.sell - x.buy) / x.w || (y.sell - y.buy) - (x.sell - x.buy) || (x.id < y.id ? -1 : 1));
      cands.forEach((c) => {
        let k = PER_GOOD;
        if (budget !== null) k = Math.min(k, Math.floor(budget / c.buy));
        if (free !== null) k = Math.min(k, Math.floor(free / c.w));
        if (k < 1) return;
        const name = nameOf(c.id);
        buys.push({ name, count: k, price: c.buy, total: k * c.buy, guessed: !c.known });
        marks.push(`b${A.ix}|${c.id}`, `s${B.ix}|${c.id}`);
        sellB.push({ name, count: k, price: c.sell, total: k * c.sell, cargo: false });
        if (budget !== null) budget -= k * c.buy;
        if (free !== null) free -= k * c.w;
      });
      // Een paar zonder inkoop is geen etappe; alleen verkopen is de terugval (B = null).
      if (!buys.length) return null;
    }
    const cost = total(buys);
    const gain = total(atA) + total(sellB) - cost;
    if (gain <= 0) return null;
    const travel = (toA || 0) + (ab || 0);
    return {
      buyTown: A.name,
      sellTown: B ? B.name : null,
      at: [A.at, B ? B.at : null],
      sellA: atA.map(plain),
      buys,
      sellB: sellB.map(plain),
      cost,
      gain,
      dist: { toA, ab: B ? ab : null },
      days: { toA: dToA, ab: dAB },
      score: mapped ? gain / Math.max(travel, 1) : gain,
      marks,
      next: B || A,
      freed: freed(atA) + freed(atB),
      took: (dToA || 0) + (dAB || 0),
    };
  }

  const stages = [];
  const st = { at: here, clock: speed !== null ? 0 : null, budget: budget0, free: free0, cargo, done: new Set() };
  for (let i = 0; i < STAGES; i += 1) {
    let best = null;
    const better = (p) => p && (!best || p.score > best.score || (p.score === best.score && p.gain > best.gain));
    towns.forEach((A) => towns.forEach((B) => {
      if (A === B) return;
      const p = plan(A, B, st);
      if (better(p)) best = p;
    }));
    if (!best && st.cargo.length) towns.forEach((A) => { const p = plan(A, null, st); if (better(p)) best = p; });
    if (!best) break;
    const { score, next, freed: fr, took, marks, ...stage } = best;
    marks.forEach((m) => st.done.add(m));
    stages.push(stage);
    st.at = next.at;
    if (st.clock !== null) st.clock += took;
    if (st.budget !== null) st.budget += stage.gain;
    if (st.free !== null) st.free += fr;
    st.cargo = [];
  }

  let reason = null;
  if (!stages.length) {
    if (towns.length < 2 && !cargo.length) reason = 'tooFew';
    else if (budget0 === 0 && !cargo.length) reason = 'noGold';
    else if (free0 === 0 && !cargo.length) reason = 'noSpace';
    else reason = 'noProfit';
  }
  const timed = speed !== null && mapped;
  return {
    stages,
    gain: stages.reduce((x, p) => x + p.gain, 0),
    days: timed && stages.length ? stages.reduce((x, p) => x + (p.days.toA || 0) + (p.days.ab || 0), 0) : null,
    gold,
    wage,
    reserve,
    budget: budget0,
    capacity,
    load,
    free: free0,
    cargo: cargo.length,
    hostile,
    unplaced,
    known: { gold: gold !== null, space: free0 !== null, map: mapped, here: here !== null, speed: speed !== null },
    guessedWeight: stages.some((p) => p.buys.some((b) => b.guessed)),
    reason,
  };
}

// De steden van de route op volgorde, voor de kaart: { here, stops: [{ name, at }], nrs: per etappe [nummer koopstad, nummer
// verkoopstad] }. Begint een etappe waar de vorige eindigde, dan is dat dezelfde stop. null zonder kaartstand, of als alles
// op één plek ligt.
export function routeStops(r, snap) {
  if (!r || !r.known.map || !r.stages.length) return null;
  const stops = [];
  const add = (name, at) => {
    const last = stops[stops.length - 1];
    if (!last || dist(last.at, at) >= 1) stops.push({ name, at });
    return stops.length;
  };
  const nrs = r.stages.map((p) => [add(p.buyTown, p.at[0]), p.sellTown ? add(p.sellTown, p.at[1]) : null]);
  const here = where(obj(obj(snap).party));
  return stops.length > 1 || (here && dist(here, stops[0].at) >= 1) ? { here, stops, nrs } : null;
}

// Zinnen voor de noot onder de kaart (T.route, tegen de speler) en in de briefing (T.plans.brief.routeNotes,
// in de ik-vorm): alleen wat voor deze uitkomst geldt. Aantallen zijn klein (hooguit 60 steden), dus
// zonder opmaak van de browser.
export function routeNotes(r, R = T.route) {
  if (!r) return [];
  return [
    r.known.gold ? null : R.noGoldKnown,
    r.known.space ? null : R.noSpaceKnown,
    r.known.map ? null : R.noMap,
    r.known.map && !r.known.here ? R.noHere : null,
    r.known.map && !r.known.speed ? R.noSpeed : null,
    r.guessedWeight ? R.guessed : null,
    r.hostile ? R.hostileN(r.hostile, String(r.hostile)) : null,
    r.unplaced ? R.unplacedN(r.unplaced, String(r.unplaced)) : null,
  ].filter(Boolean);
}
