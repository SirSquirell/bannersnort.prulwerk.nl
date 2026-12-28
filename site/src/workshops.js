// Werkplaatsen van de speler: wat ze uitbetalen, waarom een kas niet groeit, en of omzetten naar een ander bedrijf loont. Pure
// functies zonder React; Now > Money, het advies en de briefing lezen dezelfde uitkomst.
//
// Een werkplaats betaalt alleen uit wat hij boven zijn startkapitaal heeft (profit = capital - startkapitaal, nooit onder 0). Het
// startkapitaal stuurt de mod vanaf 0.9.1; daarvoor is het af te leiden uit een eigen werkplaats met winst. Nooit een vast getal: mods
// kunnen het wijzigen. De mod stuurt niet waarom een werkplaats stilstaat, alleen de gegevens waar het spel dat op baseert.
//
// Omzetten is een schatting: basissnelheid zonder perks, de prijzen die de speler nu van die stad kent, en van elke categorie het
// eerste goed. Zonder prijs of goed is er geen marge, en dan zegt de site niets.
import { obj, arr, str, strs, plot, yes, n, plural } from './format.js';
import { T } from './text.js';
import { LOYALTY_REBEL } from './companions.js';
import { goldInfo } from './model.js';
import { townsView } from './extras.js';

export const IDLE_DAYS = 3; // zo lang niets gemaakt telt als stilstaan (keuze van de site)
const CLEARLY = 1.5; // zoveel keer de marge van nu voordat omzetten het noemen waard is
const PAYBACK_DAYS = 84; // één jaar in het spel; duurt terugverdienen langer, dan is de schatting te los

const pos = (v) => (plot(v) && v > 0 ? v : null);
const count = (v) => (plot(v) && v >= 0 ? v : null);

/* ---------------------------------------------------------------- marge per type */

// De prijzen in één stad die nog gelden, met of het er oorlog is. null als de speler er geen kent.
function townPrices(snap, town) {
  const trade = obj(obj(snap.world).trade);
  const t = arr(trade.towns).find((x) => str(x.name) && x.name === town);
  if (!t) return null;
  const today = obj(snap.key).day;
  const goods = new Map();
  arr(t.goods).forEach((g) => {
    if (!str(g.item) || goods.has(g.item) || (plot(g.until) && plot(today) && g.until < today)) return;
    goods.set(g.item, { buy: pos(g.buy), sell: pos(g.sell) });
  });
  const names = new Map(arr(trade.items).filter((i) => str(i.id) && str(i.name)).map((i) => [i.id, i.name]));
  return { goods, names, hostile: yes(t.hostile) };
}

// [{ name, count, price }] of null als er van één goed geen prijs is. Grondstof tegen de koopprijs, opbrengst tegen de verkoopprijs.
function priced(list, prices, side) {
  const rows = arr(list).map((g) => {
    const [id] = strs(g.items);
    const price = id && prices.goods.has(id) ? prices.goods.get(id)[side] : null;
    return price && pos(g.count) ? { name: prices.names.get(id) || str(g.name) || id, count: g.count, price } : null;
  });
  return rows.length && rows.every(Boolean) ? rows : null;
}
const worth = (rows) => rows.reduce((t, r) => t + r.count * r.price, 0);

function lineOf(line, prices) {
  const inputs = priced(line.inputs, prices, 'buy');
  const outputs = priced(line.outputs, prices, 'sell');
  if (!inputs || !outputs || !pos(line.speed)) return null;
  const perDay = line.speed * (worth(outputs) - worth(inputs));
  return plot(perDay) ? { inputs, outputs, perDay } : null;
}

// Marge per dag van een type, na de vaste kosten. Hoe het spel meerdere lijnen naast elkaar laat lopen is niet na te gaan, dus twee
// kanten: `low` rekent alleen de beste lijn, `high` alle lijnen met winst (null als er van één lijn een prijs ontbreekt).
export function typeMargin(type, prices, expense) {
  const all = arr(obj(type).lines);
  const lines = all.map((l) => lineOf(l, prices));
  const known = lines.filter(Boolean).sort((a, b) => b.perDay - a.perDay);
  return {
    best: known[0] || null,
    low: known.length ? known[0].perDay - expense : null,
    high: all.length && known.length === all.length ? known.reduce((t, l) => t + Math.max(0, l.perDay), 0) - expense : null,
  };
}

/* ---------------------------------------------------------------- waarom hij niet uitbetaalt */

// Eén oorzaak, zwaarste eerst: { key, value? }. null als de data niets aanwijst. guess: een vermoeden, geen gegeven uit het spel.
function causeOf(w, profit, loyalty) {
  if (yes(w.rebellious)) return { key: 'rebels' };
  if (w.inputsInMarket === false) return { key: yes(w.inputsFromWarehouse) ? 'marketEmpty' : 'noGoods' };
  const kept = pos(w.toWarehouse);
  if (kept) return { key: 'kept', value: Math.min(1, kept) };
  if (count(w.idleDays) >= IDLE_DAYS) return { key: yes(w.inputsInMarket) ? 'noProfit' : 'idle', value: w.idleDays };
  if (profit === 0 && typeof w.rebellious !== 'boolean' && plot(loyalty) && loyalty < LOYALTY_REBEL) return { key: 'loyalty', value: loyalty };
  return null;
}

// De oorzaak en de kas als zin, voor de kaart en de briefing.
export function causeText({ cause, town }) {
  const C = T.workshops.cause;
  const where = town || T.workshops.thisTown;
  const { key, value } = cause;
  if (key === 'kept') return C.kept(n(Math.max(1, value * 100)));
  if (key === 'noProfit' || key === 'idle') return C[key](plural(Math.floor(value), 'day'));
  return key === 'loyalty' ? C.loyalty(where, n(Math.floor(value)), n(LOYALTY_REBEL)) : C[key](where);
}
export const tillText = (r) => (r.capital === null ? null : T.workshops.till(n(r.capital), r.start === null ? null : n(r.start)));
// "2 × Grapes (18)": aantal en prijs per stuk.
export const goodsText = (rows) => rows.map((g) => T.workshops.goods(n(g.count), g.name, n(g.price))).join(' + ');

/* ---------------------------------------------------------------- het geheel */

// null zonder werkplaatsen. rows: [{ type, town, profit, capital, start, perDay, cause, produces }] in de volgorde van de upload;
// convert: hooguit één voorstel, { index, town, from, to, now, then, cost, days, inputs, outputs }.
export function workshopsView(snap) {
  const s = obj(snap);
  const list = arr(s.workshops);
  if (!list.length) return null;
  // Alleen als alle werkplaatsen met winst hetzelfde bedrag geven.
  const starts = new Set(list.filter((w) => pos(w.profit) && plot(w.capital)).map((w) => w.capital - w.profit));
  const derived = starts.size === 1 ? pos([...starts][0]) : null;
  const towns = new Map(((townsView(s) || {}).rows || []).map((t) => [t.town, t]));
  const loyalty = new Map(arr(s.fiefs).filter((f) => str(f.name)).map((f) => [f.name, f.loyalty]));
  const rows = list.map((w) => {
    const profit = count(w.profit);
    const town = str(w.town);
    return {
      type: str(w.type), town, profit, capital: count(w.capital), start: pos(w.initialCapital) || derived,
      perDay: profit === null ? null : Math.round(profit / 5),
      cause: causeOf(w, profit, loyalty.get(town)),
      produces: [...new Set((towns.get(town) || { villages: [] }).villages.map((v) => v.produces).filter(Boolean))],
    };
  });
  return { rows, convert: bestConversion(s, list, rows) };
}

// Het voorstel dat het meest scheelt. Hooguit één: een tweede werkplaats met hetzelfde product drukt de prijs. Met rust blijft wat
// uitbetaalt, wat in een opstandige of vijandige stad staat (of als dat onbekend is), en wat zijn productie naar het magazijn stuurt.
function bestConversion(s, list, rows) {
  const types = arr(obj(s.world).workshopTypes).filter((t) => str(t.id) && str(t.name));
  if (!types.length) return null;
  const { purse } = goldInfo(s);
  let best = null;
  list.forEach((w, index) => {
    const { town, type, profit, cause } = rows[index];
    const expense = count(w.expense);
    const current = types.find((t) => t.id === w.typeId);
    if (!town || !type || profit !== 0 || w.rebellious !== false || (cause && cause.key === 'kept') || expense === null || !current) return;
    const prices = townPrices(s, town);
    if (!prices || prices.hostile) return;
    const now = typeMargin(current, prices, expense).high;
    if (now === null) return;
    const here = new Set(list.filter((x) => str(x.town) === town).map((x) => x.typeId));
    types.forEach((t) => {
      const cost = count(t.cost);
      if (here.has(t.id) || cost === null || (purse !== null && cost > purse)) return;
      const m = typeMargin(t, prices, expense);
      if (m.low === null || m.low <= 0 || m.low < CLEARLY * now) return;
      const gain = m.low - now;
      const days = Math.ceil(cost / gain);
      if (days > PAYBACK_DAYS || (best && best.gain >= gain)) return;
      best = { index, town, from: type, to: t.name, now, then: m.low, gain, cost, days, inputs: m.best.inputs, outputs: m.best.outputs };
    });
  });
  return best;
}
