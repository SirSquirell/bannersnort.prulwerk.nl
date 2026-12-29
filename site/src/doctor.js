// Fief doctor (28 december): waarom gaat het mis met dit leengoed, wat scheelt het per dag en wat doe je eerst. Pure
// functies zonder React. De uitklaprij op Clan > Governors, de dialoog van het leengoed, het advies en de briefing lezen
// allemaal deze uitkomst.
//
// Alleen rekenen met de posten die het spel zelf geeft (fiefs[].explain); geen eigen spelregels. De namen van die posten zijn
// vertaald in de taal van de speler, dus herkennen gaat waar het kan op het getal of op een eigennaam:
//   - een dorp: de post met de naam uit fiefs[].villages;
//   - het garnizoen: de voedselpost van -garrison / 20, de welvaart: die van -prosperity / 40. Klopt op alle zes de
//     leengoederen van de echte upload (28 december). Past er geen of meer dan één post, dan zeggen we niets over wie het is
//     (een mod kan een andere factor hebben) en staat er de naam uit het spel;
//   - een minpost die al je leengoederen betalen, zoals de cultuur van de eigenaar: op de gelijke naam bij allemaal;
//   - honger in de loyaliteit: alleen op trefwoord, dus alleen in een spel met Engelse namen. Zonder herkenning valt die zin
//     weg en blijven de cijfers staan.
import { T } from './text.js';
import { obj, arr, str, plot, yes, n, signed, perDay, plural, words } from './format.js';
import { LOYALTY_REBEL, inTrouble, loyaltyWhy, governorPlan, noGovernor } from './companions.js';
import { siegeOf } from './armies.js';
import { where, dist, speedOf, travelDays } from './route.js';

const MATCH = 0.02; // de posten zijn op 2 decimalen afgerond, de welvaart op 1
const PER_FOOD = { garrison: 20, prosperity: 40 };
const SUMS = 0.1; // zoveel mag de som van de posten van de verandering per dag afwijken

// Minder dan zoveel dagen voedsel is een melding (alerts in model.js) en een stap hier.
export const FOOD_SOON = 10;

// Tekort aan voedsel: { days, left, short }, met days 0 als het op is en left de dagen om te tonen. null als er niets af gaat of iets onbekend is.
export function foodShortage(f) {
  if (!plot(f.food) || !plot(f.foodChange) || f.foodChange >= 0) return null;
  const days = f.food > 0 ? f.food / -f.foodChange : 0;
  return { days, left: Math.max(1, Math.round(days)), short: -f.foodChange };
}

// Wanneer de loyaliteit in dit tempo LOYALTY_REBEL kruist: { up, days, left }, met left de dagen om te tonen. null als het tempo onbekend is,
// de andere kant op gaat, of het langer dan LOYALTY_DAYS duurt: het tempo verandert elke dag, dus verder vooruit zegt het niets.
export const LOYALTY_DAYS = 30;
export function loyaltyCross(f) {
  if (!plot(f.loyalty) || !plot(f.loyaltyChange) || !f.loyaltyChange) return null;
  const up = f.loyalty < LOYALTY_REBEL;
  if (up !== f.loyaltyChange > 0) return null;
  const days = (LOYALTY_REBEL - f.loyalty) / f.loyaltyChange;
  return days < LOYALTY_DAYS ? { up, days, left: Math.max(1, Math.round(days)) } : null;
}
export const crossText = (x) => (x ? T.fief.cross[x.up ? 'up' : 'down'](n(LOYALTY_REBEL), plural(x.left, 'day')) : null);
// Hetzelfde voor de voedselvoorraad van een leengoed, binnen dezelfde termijn.
export function foodText(f) {
  const food = foodShortage(f);
  return food && food.days < LOYALTY_DAYS ? (food.days > 0 ? T.fief.cross.food(plural(food.left, 'day')) : T.fief.cross.noFood) : null;
}

const near = (a, b) => Math.abs(a - b) <= MATCH;

// De twee grootste eters, met wie het is als het getal precies één post aanwijst.
function eatersOf(f, lines) {
  const who = new Map();
  Object.keys(PER_FOOD).forEach((key) => {
    if (!plot(f[key]) || f[key] <= 0) return;
    const hits = lines.filter((r) => near(r.value, -f[key] / PER_FOOD[key]));
    // Wijzen garnizoen en welvaart dezelfde post aan, dan weten we het van geen van beide.
    if (hits.length === 1) who.set(hits[0], who.has(hits[0]) ? null : key);
  });
  return lines.filter((r) => r.value < 0).sort((a, b) => a.value - b.value).slice(0, 2).map((r) => {
    const kind = who.get(r) || null;
    return { name: r.name, value: -r.value, kind, count: kind ? f[kind] : null };
  });
}

// Toestand van een dorp in woorden; null als er niets aan de hand is. Een toestand die de site niet kent staat er zoals hij komt.
export function villageState(v) {
  if (!str(v.state) || v.state === 'Normal') return null;
  return Object.hasOwn(T.fief.villageStates, v.state) ? T.fief.villageStates[v.state] : words(v.state);
}
export const raidedVillages = (f) => arr(f.villages).filter((v) => str(v.name) && v.state === 'BeingRaided').map((v) => v.name);

// Wat elk dorp brengt. Een dorp zonder post brengt 0, maar alleen als een ander dorp wel op naam te vinden is.
function villagesOf(f, lines) {
  const list = arr(f.villages).filter((v) => str(v.name)).map((v) => {
    const post = lines.find((r) => r.name === v.name);
    return { name: v.name, value: post ? post.value : null, state: villageState(v) };
  });
  return list.some((v) => v.value !== null) ? list.map((v) => ({ ...v, value: v.value ?? 0 })) : [];
}

// De grootste pluspost die een ander leengoed van hetzelfde type (stad of kasteel) heeft en dit leengoed
// niet, bijvoorbeeld een gebouw. Is het type van een van beide onbekend, dan telt het andere niet mee:
// een stadsgebouw past niet in een kasteel. De drift (naar het evenwicht) is geen zet en telt niet; de
// naam komt uit het spel, dus in een andere taal valt hij niet weg (dan staat er een drift, geen fout).
function plusElsewhere(snap, f) {
  if (!str(f.type)) return null;
  const own = new Set(loyaltyWhy(f).map((r) => r.name.toLowerCase()));
  let best = null;
  arr(snap.fiefs).forEach((o) => {
    if (o === f || !str(o.name) || o.type !== f.type) return;
    loyaltyWhy(o).forEach((r) => {
      if (r.value > 0 && !/drift/i.test(r.name) && !own.has(r.name.toLowerCase()) && (!best || r.value > best.value)) best = { fief: o.name, name: r.name, value: r.value };
    });
  });
  return best;
}

const isCulture = (post) => /cultur/i.test(post.name);

// Betalen al je leengoederen deze post, ook die met een governor? Dan hoort hij bij jou en niet bij dit leengoed: geen "zonder
// deze post" en geen tip. Dit gaat op de post zelf, dus ook in een spel in een andere taal.
function everywhere(snap, post) {
  const all = arr(snap.fiefs).filter((o) => loyaltyWhy(o).length);
  if (all.length < 2 || !all.every((o) => loyaltyWhy(o).some((r) => r.name === post.name && r.value < 0))) return null;
  return all.some((o) => str(o.governor)) && all.some(noGovernor) ? 'both' : 'all';
}

// null als het leengoed niet belegerd wordt, niet in de problemen zit (inTrouble) en niet zonder voedsel. Anders { fief, loyalty, change, steps },
// met de stappen in volgorde van aanpakken:
//   - siege: { siege, facts }: gaat altijd voor;
//   - food: { short, days, post, without, eaters, villages, building, f }; post is de honger in de loyaliteit;
//   - drain: { post, without, all, elsewhere }: de grootste andere minpost;
//   - governor: { who, why, leads }: het voorstel uit governorPlan, of who null als er niemand vrij is.
// without: de loyaliteit per dag zonder die post, de rest gelijk. null als de posten niet optellen tot de verandering per dag.
// Voedsel gaat voor als loyaliteit zonder honger stijgt, als honger zelf de grootste post is, of als je aan de andere
// post niets kunt doen (cultuur, of een post die al je leengoederen betalen).
export function fiefDoctor(snap, f, plan) {
  const trouble = inTrouble(f);
  const food = foodShortage(f);
  const siege = siegeOf(snap, f);
  if (!siege && !trouble && !(food && food.days === 0)) return null;
  const posts = loyaltyWhy(f);
  const change = plot(f.loyaltyChange) ? f.loyaltyChange : null;
  const adds = change !== null && Math.abs(posts.reduce((t, r) => t + r.value, 0) - change) <= SUMS;
  const without = (post) => (post && adds ? change - post.value : null);

  // Een post over voedsel terwijl er nog voorraad is, is geen honger.
  const hunger = (plot(f.food) && f.food > 0 ? null : posts.find((r) => r.value < 0 && /food|starv|hunger/i.test(r.name))) || null;
  const drain = trouble ? posts.find((r) => r.value < 0 && r !== hunger) || null : null;

  const steps = [];
  const all = drain ? everywhere(snap, drain) : null;
  const fixed = Boolean(drain) && (isCulture(drain) || Boolean(all));
  if (drain) {
    steps.push({ key: 'drain', post: drain, without: fixed ? null : without(drain), all, elsewhere: plusElsewhere(snap, f) });
  }
  if (hunger || (food && food.days < FOOD_SOON)) {
    const lines = arr(obj(f.explain).food).filter((r) => str(r.name) && plot(r.value));
    const step = {
      key: 'food', short: food ? food.short : null, days: food ? food.days : null, left: food ? food.left : null, post: hunger, without: without(hunger),
      eaters: food ? eatersOf(f, lines) : [], villages: food ? villagesOf(f, lines) : [], building: !siege && 'building' in f ? str(f.building) || '' : null, // tijdens een beleg geen tip over bouwen
    };
    const first = fixed || (hunger && (step.without > 0 || !drain || hunger.value <= drain.value));
    if (first) steps.unshift(step);
    else steps.push(step);
  }
  if (trouble) {
    const c = obj((plan || governorPlan(snap)).get(f)).clan;
    if (c || noGovernor(f)) steps.push({ key: 'governor', none: noGovernor(f), who: c ? c.name : null, why: c ? c.why : null, leads: Boolean(c && c.leads) });
  }
  if (siege) steps.unshift({ key: 'siege', siege, facts: siegeFacts(snap, siege) });
  return steps.length ? { fief: str(f.name), type: f.type, loyalty: f.loyalty, change, steps } : null;
}

/* ---------------------------------------------------------------- in woorden */

const D = () => T.doctor;
export const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${D().and} ${list[list.length - 1]}`);

// Door wie: "Monchug of Khuzait", een van beide, of null (oude mod).
export const besieger = (s) => (s.by && s.faction ? T.siege.byOf(s.by, s.faction) : s.by || s.faction);

// Wat er binnen is, als losse stukken: het garnizoen met de militie, en hoe lang het voedsel nog duurt.
export function insideBits(f) {
  const S = T.siege;
  const food = foodShortage(f);
  const men = [plot(f.garrison) ? S.garrison(n(f.garrison)) : null, plot(f.militia) ? S.militia(n(f.militia)) : null].filter(Boolean);
  let left = null;
  if (food && food.days < LONG) left = food.days > 0 ? S.food(plural(food.left, 'day')) : S.noFood;
  else if (plot(f.food) && plot(f.foodChange)) left = S.foodHolds;
  return [and(men), left].filter(Boolean);
}

// Wat telt bij een beleg van je eigen leengoed, als losse zinnen (of null): { holds, raided, away }. holds is garnizoen, militie en
// voedsel; away hoe ver je zelf bent. Hoe sterk de belegeraar is stuurt de mod niet, dus geen uitspraak over wie er wint.
const LONG = 365; // dagen; daarboven is een getal onzin (kapotte coördinaat) of raakt het voedsel niet op
export function siegeFacts(snap, s) {
  const S = T.siege;
  const f = obj(s.fief);
  const p = obj(obj(snap).party);
  const bits = insideBits(f);
  const raided = raidedVillages(f);
  const days = travelDays(dist(where(p), s.place && s.place.at), speedOf(p));
  const inside = str(p.inSettlement) === s.name;
  return {
    holds: bits.length ? S.holds(bits) : null,
    raided: raided.length ? S.raided(and(raided), raided.length) : null,
    away: inside ? S.inside : days === null || days > LONG ? null : days < 1 ? S.near : S.away(plural(Math.round(days), 'day')),
  };
}

const eaterText = (e) => (e.kind ? D().eater[e.kind](n(e.count), n(e.value, 1)) : D().eater.other(e.name, n(e.value, 1)));
const foodTitle = (s) => (s.short === null ? D().hungry : s.days > 0 ? D().foodFor(plural(s.left, 'day'), n(s.short, 1)) : D().foodOut(n(s.short, 1)));
const governorText = (s) => (!s.who ? D().nobody : D().tryGovernor(s.who, [T.companions.reason[s.why], s.leads ? D().leads : null].filter(Boolean).join(', ')));
const elsewhereText = (d, s) => (s.elsewhere && d.fief ? D().elsewhere(s.elsewhere.fief, signed(s.elsewhere.value, 1), s.elsewhere.name, d.fief) : null);

// Korte tip bij een post, op trefwoord in de naam. Festivals and Games is een project voor steden; een kasteel heeft het niet.
function drainTip(d, s) {
  if (s.all) return D().everywhere[s.all];
  if (isCulture(s.post)) return null;
  if (/polic/i.test(s.post.name)) return D().tipPolicy;
  if (/secur/i.test(s.post.name)) return D().tipSecurity;
  return d.type === 'town' ? D().tipFestival : null;
}

// Elke stap als titel, wat het scheelt (effect, of null) en losse zinnen. plan: de stap voor de planlijst (plan.js), of null als je
// er niets aan kunt doen (cultuur, of een post die al je leengoederen betalen).
export function doctorSteps(d) {
  // De titel van een drain noemt de post al; bij voedsel staat de honger er nog niet in.
  const effect = (s) => (s.post && s.without !== null ? D().without(s.key === 'food' ? D().post(s.post.name, signed(s.post.value, 1)) : null, perDay(s.without), perDay(d.change)) : null);
  const P = T.plans.todo;
  const fief = d.fief || T.fief.fief;
  return d.steps.map((s) => {
    if (s.key === 'siege') return { key: s.key, plan: P.relieve(fief), title: D().siege(besieger(s.siege)), effect: s.facts.holds, lines: [s.facts.raided, s.facts.away].filter(Boolean) };
    if (s.key === 'food') {
      return {
        key: s.key,
        plan: P.food(fief),
        title: foodTitle(s),
        effect: effect(s),
        lines: [
          s.eaters.length ? D().eaters(and(s.eaters.map(eaterText))) : null,
          s.villages.length ? D().villages(s.villages.map((v) => D().village(v.name, n(v.value, 1), v.state)).join(', ')) : null,
          s.building === null ? null : s.building ? D().building(s.building) : D().noBuilding,
        ].filter(Boolean),
      };
    }
    if (s.key === 'drain') return { key: s.key, plan: s.all || isCulture(s.post) ? null : P.drain(fief, s.post.name), title: D().drain(s.post.name, signed(s.post.value, 1)), effect: effect(s), lines: [drainTip(d, s), elsewhereText(d, s)].filter(Boolean) };
    return { key: s.key, plan: P.governor(fief, s.who), title: s.none ? D().noGovernor : D().betterGovernor, effect: null, lines: [governorText(s)] };
  });
}

// Alles in één regel, voor de briefing.
export const doctorLine = (d) => doctorSteps(d).map((s, i) => [`(${i + 1}) ${s.title}.`, s.effect, ...s.lines].filter(Boolean).join(' ')).join(' ');

// Eén alinea voor het advies: wat er eerst moet, en het voorstel voor een governor. null zonder post in de loyaliteit.
export function doctorAdvice(d) {
  const drain = d.steps.find((s) => s.key === 'drain');
  const food = d.steps.find((s) => s.key === 'food');
  const gov = d.steps.find((s) => s.key === 'governor');
  if (!drain && !(food && food.post)) return null;
  const foodFirst = Boolean(food && food.post) && d.steps[0] === food;
  const bits = [D().low(d.fief, n(d.loyalty), d.change === null ? null : perDay(d.change))];
  const shortage = food && food.short !== null ? D().shortage(food.days > 0 ? plural(food.left, 'day') : null, n(food.short, 1), food.eaters.length ? and(food.eaters.map(eaterText)) : null) : null;
  if (foodFirst) bits.push(food.without === null ? D().foodFirst : D().foodFirstWithout(food.post.name, signed(food.post.value, 1), perDay(food.without)), shortage);
  else {
    bits.push(D().biggest(drain.post.name, signed(drain.post.value, 1), drain.without === null ? null : perDay(drain.without)), drainTip(d, drain), shortage);
  }
  if (gov) bits.push(gov.none ? D().noGovernorSo(governorText(gov)) : governorText(gov));
  if (!foodFirst) bits.push(elsewhereText(d, drain));
  return bits.filter(Boolean).join(' ');
}
