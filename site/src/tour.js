// Recruiting tour (22 december): een korte rondreis langs de kansrijkste clanleiders uit Clans to invite.
// Pure functie zonder React; het blok op Realm en de briefing lezen allebei deze uitkomst.
//
// Kandidaten uit recruitTargets: kaartpositie en een plek met naam bekend, niet gevangen, rijk niet in
// oorlog met jou, relatie met jou bekend en boven 0, en bij vazallen niet "nee" van de game check
// (onbekend mag) en geen prijs die het spel altijd weigert. De TOUR_STOPS hoogste relaties, dan telkens de dichtstbijzijnde volgende stop vanaf
// party.x/party.y. Afstand, windstreek (vanaf de vorige stop) en reistijd met dezelfde regel als de handelsroute (route.js).
// null zonder eigen positie of met minder dan twee stops; een oude mod stuurt geen posities.
import { isNum, obj } from './format.js';
import { recruitTargets } from './recruit.js';
import { where, dist, compass, speedOf, travelDays } from './route.js';

export const TOUR_STOPS = 5;

export function recruitTour(snap) {
  const party = obj(obj(snap).party);
  const here = where(party);
  const r = here ? recruitTargets(snap) : null;
  if (!r) return null;
  const left = r.groups
    .flatMap((g) => g.clans.filter((c) => g.key !== 'vassals' || (c.canDefect !== false && !(c.deal && c.deal.key === 'never'))))
    .filter((c) => c.at && (c.place || c.seat) && !c.prisoner && !c.atWar && isNum(c.leaderRelation) && c.leaderRelation > 0)
    .sort((a, b) => b.leaderRelation - a.leaderRelation)
    .slice(0, TOUR_STOPS);
  if (left.length < 2) return null;

  const speed = speedOf(party);
  const stops = [];
  let at = here;
  while (left.length) {
    const from = at;
    const i = left.reduce((best, c, ix) => (dist(from, c.at) < dist(from, left[best].at) ? ix : best), 0);
    const [c] = left.splice(i, 1);
    const d = dist(from, c.at);
    stops.push({ ...c, dist: d, dir: compass(from, c.at), days: travelDays(d, speed) });
    at = c.at;
  }
  return { here, stops, limits: r.limits, dist: stops.reduce((t, s) => t + s.dist, 0), days: speed === null ? null : stops.reduce((t, s) => t + s.days, 0) };
}
