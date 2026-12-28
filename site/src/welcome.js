// Welcome back (28 december): na een pauze in hooguit vijf regels wat er in de laatste sessie gebeurde en hoeveel er nog op de
// planlijst staat. Pure functie zonder React, alleen uit de upload zelf: events, het begin van de sessie en de laatste stand.
//
// Volgorde, belangrijkste eerst: leengoederen, oorlog en vrede, familie, de grootste slag, goud, plannen. De plannen vallen
// nooit weg; past het niet, dan vervalt de laatste van de rest. Veranderde iets in de sessie twee keer (oorlog en weer vrede),
// dan telt het laatste. Een event zonder naam (mod, oude upload) valt weg.
import { isNum, obj, arr, str, plot, ev, n, signed } from './format.js';
import { T } from './text.js';
import { goldSpan } from './model.js';

// Tijdens het spelen komt er elke paar minuten een upload, dus na deze pauze (in seconden) is de sessie zeker voorbij.
export const AWAY = 6 * 3600;
const MAX_LINES = 5;
const NAMES = 3;

const names = (list) => T.welcome.names(list.slice(0, NAMES), list.length > NAMES ? n(list.length - NAMES) : null);

// Per naam het eerste en laatste event van deze soorten: { name, first, last }.
function lastPer(events, types, field) {
  const map = new Map();
  events.forEach((e) => {
    const name = types.includes(e.type) ? str(ev(e, field)) : null;
    if (!name) return;
    if (map.has(name)) map.get(name).last = e.type;
    else map.set(name, { name, first: e.type, last: e.type });
  });
  return [...map.values()];
}

function fiefLine(events) {
  const W = T.welcome;
  const list = lastPer(events, ['fiefGained', 'fiefLost'], 'settlement');
  const of = (first, last) => list.filter((x) => x.first === first && x.last === last).map((x) => x.name);
  const parts = [
    [W.gained, of('fiefGained', 'fiefGained')],
    [W.lost, of('fiefLost', 'fiefLost')],
    [W.wonBack, of('fiefLost', 'fiefGained')],
    [W.passed, of('fiefGained', 'fiefLost')],
  ].filter(([, l]) => l.length).map(([f, l]) => f(names(l)));
  return parts.join(' ') || null;
}

function warLine(events) {
  const list = lastPer(events, ['war', 'peace'], 'faction');
  const of = (last) => list.filter((x) => x.last === last).map((x) => x.name);
  return [of('war').length ? T.welcome.war(names(of('war'))) : null, of('peace').length ? T.welcome.peace(names(of('peace'))) : null].filter(Boolean).join(' ') || null;
}

function familyLine(events) {
  const W = T.welcome;
  const who = (type, field) => events.filter((e) => e.type === type).map((e) => str(ev(e, field))).filter(Boolean);
  const pairs = events.filter((e) => e.type === 'marriage' && str(ev(e, 'a')) && str(ev(e, 'b')));
  const parts = [
    ...(who('death', 'hero').length ? [W.died(names(who('death', 'hero')))] : []),
    ...pairs.slice(0, 2).map((e) => W.married(ev(e, 'a'), ev(e, 'b'))),
    ...(who('birth', 'hero').length ? [W.born(names(who('birth', 'hero')))] : []),
  ];
  return parts.join(' ') || null;
}

// De slag met de meeste gevallenen aan beide kanten samen; zonder aantallen weet niemand welke de grootste was.
function battleLine(events) {
  const lost = (side) => { const v = obj(side).casualties; return plot(v) && v > 0 ? v : 0; };
  const best = events.filter((e) => e.type === 'battle')
    .map((e) => ({ e, own: lost(e.own), enemy: lost(e.enemy) }))
    .sort((a, b) => b.own + b.enemy - a.own - a.enemy)[0];
  if (!best || !(best.own + best.enemy)) return null;
  const { result } = best.e;
  const verb = typeof result === 'string' && Object.hasOwn(T.welcome.result, result) ? T.welcome.result[result] : T.welcome.result.draw;
  return T.welcome.battle(verb, str(obj(best.e.enemy).leader), n(best.enemy), n(best.own));
}

// Alleen een verschil van minstens 1%: de rest is de dagelijkse kost.
function goldLine(start, end) {
  const g = goldSpan(start, end);
  if (!plot(g.from) || !plot(g.to)) return null;
  const d = g.to - g.from;
  if (!d || Math.abs(d) < Math.abs(g.from) / 100) return null;
  return (g.purse ? T.welcome.purse : T.welcome.gold)(signed(d), n(g.to));
}

// { id, lines, last } of null: nog aan het spelen, of niets te melden. id: de sessie, om hem weg te tikken. open: aantal open plannen.
export function welcomeBack(data, lastUploadAt, open, now = Date.now() / 1000) {
  if (!isNum(lastUploadAt) || lastUploadAt <= 0 || now - lastUploadAt < AWAY) return null;
  const session = obj(obj(data).session);
  const key = obj(obj(obj(data).snapshot).key);
  const events = arr(session.events);
  const lines = [
    ['fiefs', fiefLine(events)], ['war', warLine(events)], ['family', familyLine(events)], ['battle', battleLine(events)], ['gold', goldLine(session.start, key)],
  ].filter(([, text]) => text).slice(0, open ? MAX_LINES - 1 : MAX_LINES).map(([k, text]) => ({ key: k, text }));
  if (open) lines.push({ key: 'plan', text: T.welcome.plan(open, n(open)) });
  if (!lines.length) return null;
  const dates = [str(obj(session.start).date), str(key.date)].filter(Boolean);
  return { id: str(session.id) || String(lastUploadAt), lines, dates: [...new Set(dates)].join(' – ') || null };
}
