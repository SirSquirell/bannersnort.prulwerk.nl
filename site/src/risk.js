// Fiefs at risk (29 december): je eigen leengoederen op volgorde van hoe kwetsbaar ze zijn voor je vijanden. Pure functie zonder React,
// voor Realm > War en de briefing.
//
// Geen score, maar vier regels na elkaar:
//   1. belegerd;
//   2. een vijand dichtbij: onder de vijf dichtstbijzijnde steden en kastelen is er een van een rijk waarmee je in oorlog bent. Zo telt
//      geen vaste afstand, want een kaart uit een mod kan een andere schaal hebben;
//   3. voedsel voor minder dan FOOD_SOON dagen (dezelfde grens als de melding en de fief doctor);
//   4. de minste mannen binnen (garnizoen plus militie).
// Hoe sterk een aanvaller is weten we niet, dus geen uitspraak over wie een beleg wint. Opstand komt van binnen: dat staat bij Attention en
// bij de fief doctor en telt hier niet mee voor de volgorde.
import { T } from './text.js';
import { obj, arr, str, plot } from './format.js';
import { enemyInfo } from './model.js';
import { warMap } from './places.js';
import { siegeOf } from './armies.js';
import { FOOD_SOON, foodShortage } from './doctor.js';
import { dist, speedOf, travelDays, travelText } from './route.js';

export const CLOSE = 5;
const LONG = 365; // dagen; daarboven zegt een reistijd niets

// null zonder leengoederen of zonder oorlog: dan dreigt er geen vijand, en wat er los daarvan speelt staat al bij Attention.
// { rows: [{ fief, siege, foe: { name, kingdom, days, distance }, close, short, men }], placed }; placed is false zonder world.places (mod voor 0.8.0).
export function fiefsAtRisk(snap) {
  const s = obj(snap);
  const fiefs = arr(s.fiefs).filter((f) => str(f.name));
  if (!fiefs.length || !enemyInfo(s).enemies.length) return null;
  const map = warMap(s);
  const places = map ? map.places : [];
  const speed = speedOf(obj(s.party));

  // Een leengoed heeft in de upload geen id. Zijn er twee met dezelfde naam en soort, dan is niet te zeggen welke plek bij welk hoort.
  const placeOf = (f) => {
    if (fiefs.filter((x) => x.name === f.name && x.type === f.type).length > 1) return null;
    const same = places.filter((p) => p.name === f.name);
    const mine = same.filter((p) => p.kind === 'mine');
    const best = mine.length ? mine : same;
    return best.length > 1 ? best.find((p) => p.type === f.type) || null : best[0] || null;
  };
  const rows = fiefs.map((f) => {
    const place = placeOf(f);
    const around = place ? places.filter((p) => p !== place).map((p) => ({ p, d: dist(place.at, p.at) })).sort((a, b) => a.d - b.d) : [];
    const nr = around.findIndex((x) => x.p.kind === 'war');
    const foe = nr < 0 ? null : around[nr];
    const days = foe ? travelDays(foe.d, speed) : null;
    const food = foodShortage(f);
    const men = [f.garrison, f.militia].filter((v) => plot(v) && v >= 0);
    return {
      fief: f,
      siege: siegeOf(s, f),
      foe: foe && { name: foe.p.name, kingdom: foe.p.kingdom || null, days: days !== null && days < LONG ? days : null, distance: foe.d },
      close: nr >= 0 && nr < CLOSE,
      short: food && food.days < FOOD_SOON ? food : null,
      men: men.length ? men.reduce((a, b) => a + b, 0) : null,
    };
  });
  const last = (v) => (v === null ? Infinity : v);
  const order = (a, b) => (last(a) === last(b) ? 0 : last(a) - last(b));
  rows.sort((a, b) => Boolean(b.siege) - Boolean(a.siege) || b.close - a.close || Boolean(b.short) - Boolean(a.short)
    || order(a.men, b.men) || order(a.foe && a.foe.distance, b.foe && b.foe.distance));
  return { rows, placed: Boolean(map) };
}

// "Khuzait at Lochana Castle, about 2 days." De reistijd is die van jou, want hoe snel een vijand is weten we niet.
export const foeText = (foe) => (foe ? T.risk.foe(foe.name, foe.kingdom, travelText(foe.days, foe.distance)) : null);
