// Chronicle: één tijdlijn van een campagne. Pure functies zonder React. De elementen van events en dagpunten komen ongezien
// uit een upload: elk veld kan ontbreken of een vreemd type hebben. Overal: nieuwste sessie eerst.
import { isNum, has, obj, arr, str, yes, plot, signed, plural } from './format.js';
import { catOf, goldSpan, eventText, eventDetail } from './model.js';
import { T } from './text.js';

const FULL = 400; // zoveel events of dagpunten bewaart de mod per sessie; het oudste valt weg
const GAP = 2; // vanaf zoveel speeldagen tussen twee sessies is er iets te melden
const MAX_EXTRA = 10;
// Een speeldag die op de tijdas mag. Het spel begint rond dag 91.000; alles hierbuiten is onzin.
export const okDay = (d) => isNum(d) && d >= 0 && d < 1e6;

// Alle sessies van de campagne. summaries: de sessielijst; answer: /v1/chronicle, of niets zolang dat er niet is; loaded: hele
// uploads per sessie-id, met daarin altijd de lopende sessie. De nieuwste bron telt. Zonder events is een sessie `omitted`.
export function timeline(summaries, answer, loaded) {
  const rich = new Map(arr(obj(answer).sessions).filter((s) => str(s.id)).map((s) => [s.id, s]));
  const known = new Set(summaries.map((s) => s.id));
  const one = (s) => {
    const base = { id: s.id, startedAt: s.startedAt, updatedAt: s.updatedAt };
    const a = rich.get(s.id);
    const d = Object.hasOwn(loaded, s.id) ? obj(loaded[s.id]) : {};
    const ses = obj(d.session);
    if (has(d.session) && !(a && !yes(a.omitted) && a.updatedAt > d.receivedAt)) {
      const events = arr(ses.events);
      const series = arr(ses.series);
      return {
        ...base, updatedAt: isNum(d.receivedAt) ? d.receivedAt : s.updatedAt, start: obj(ses.start), end: obj(obj(d.snapshot).key), events, series,
        eventsCapped: events.length >= FULL, seriesCapped: series.length >= FULL,
      };
    }
    if (!a) return { ...base, start: obj(s.start), end: obj(s.end), events: [], series: [], omitted: true };
    return {
      ...base, updatedAt: a.updatedAt, start: obj(a.start), end: obj(a.end), events: arr(a.events), series: arr(a.series),
      omitted: yes(a.omitted), eventsCapped: yes(a.eventsCapped), seriesCapped: yes(a.seriesCapped), unreadable: yes(a.unreadable),
    };
  };
  const began = (s) => (isNum(s.startedAt) ? s.startedAt : 0);
  return [...summaries, ...[...rich.values()].filter((s) => !known.has(s.id))].map(one).sort((a, b) => began(b) - began(a));
}

// Staat er een sessie in de lijst waar we niets van hebben en die na het antwoord begon? Dan is het antwoord te oud.
export const missesSession = (summaries, answer, loaded) => {
  const ids = new Set(arr(obj(answer).sessions).map((s) => s.id));
  return summaries.some((s) => !ids.has(s.id) && !Object.hasOwn(loaded, s.id));
};

/* ---------------------------------------------------------------- momenten */

const MOMENTS = new Set(['war', 'peace', 'fiefGained', 'fiefLost', 'birth', 'marriage', 'death', 'captured', 'tier']);
const fell = (side) => { const v = obj(side).casualties; return plot(v) && v > 0 ? v : 0; };

// De events die er standaard staan. Van de gevechten: elk verlies, het bloedigste van elke sessie en het bloedigste tiende deel
// van de campagne (gevallenen van beide kanten samen). Zo telt de maat van de speler zelf, van 40 man tot een leger.
export function momentsOf(list) {
  const out = new Set();
  const sized = [];
  list.forEach((s) => {
    let best = null;
    s.events.forEach((e) => {
      if (MOMENTS.has(e.type)) out.add(e);
      if (e.type !== 'battle') return;
      if (e.result === 'lost') out.add(e);
      const b = { e, size: fell(e.own) + fell(e.enemy) };
      if (!b.size) return;
      sized.push(b);
      if (!best || b.size > best.size) best = b;
    });
    if (best) out.add(best.e);
  });
  sized.sort((a, b) => b.size - a.size).slice(0, Math.ceil(sized.length / 10)).forEach((b) => out.add(b.e));
  return out;
}

const hay = new WeakMap();
const hayOf = (e) => {
  if (!hay.has(e)) hay.set(e, `${eventText(e)} ${eventDetail(e) || ''} ${str(e.date) || ''}`.toLowerCase());
  return hay.get(e);
};

// Per sessie de rijen die bij het filter passen, nieuwste eerst: { key, e }. De sleutel overleeft een verversing, ook als de
// mod het oudste event weggooit. Zoeken zonder ander filter gaat door alles, niet alleen door de momenten.
export function rowsOf(s, filter, needle, moments) {
  const seen = new Map();
  const rows = [];
  s.events.forEach((e) => {
    const base = [s.id, isNum(e.at) ? e.at : '', isNum(e.day) ? e.day : '', str(e.type) || ''].join('|');
    const nr = seen.get(base) || 0;
    seen.set(base, nr + 1);
    if (filter === 'moments' ? !needle && !moments.has(e) : filter !== 'all' && catOf(e) !== filter) return;
    if (needle && !hayOf(e).includes(needle)) return;
    rows.push({ key: `${base}|${nr}`, e });
  });
  return rows.reverse();
}

// Wat er naast de momenten gebeurde, geteld: "12 trades (+34,000 gold), 8 skill milestones". Het goud alleen als van elke
// handel beide bedragen bekend zijn. null als er niets over is.
export function restOf(s, moments) {
  const rest = s.events.filter((e) => !moments.has(e));
  const of = (type) => rest.filter((e) => e.type === type);
  const trades = of('trade');
  const counted = { trade: trades, smallBattle: of('battle'), skill: of('skill'), level: of('level') };
  const known = Object.values(counted).reduce((c, l) => c + l.length, 0);
  const bits = Object.entries(counted).filter(([, l]) => l.length).map(([unit, l]) => {
    const text = plural(l.length, unit);
    if (unit !== 'trade' || !trades.every((t) => plot(t.earned) && plot(t.spent))) return text;
    return T.chronicle.tradeSum(text, signed(trades.reduce((c, t) => c + t.earned - t.spent, 0)));
  });
  if (rest.length > known) bits.push(plural(rest.length - known, 'otherEvent'));
  return bits.length ? bits.join(', ') : null;
}

// Wat een sessie opleverde: goud (met bank als beide kanten die kennen), roem en leengoederen. Nul valt weg.
export function gainsOf(s) {
  const C = T.chronicle;
  const g = goldSpan(s.start, s.end);
  const diff = (a, b) => (plot(a) && plot(b) && Math.round(b - a) ? Math.round(b - a) : null);
  const gold = diff(g.from, g.to);
  const renown = diff(s.start.renown, s.end.renown);
  const fiefs = diff(s.start.fiefs, s.end.fiefs);
  return [
    gold === null ? null : (g.purse ? T.sessions.purseDelta : T.sessions.goldDelta)(signed(gold)),
    renown === null ? null : C.renownDelta(signed(renown)),
    fiefs === null ? null : C.fiefDelta(Math.abs(fiefs), signed(fiefs)),
  ].filter(Boolean).join(' · ');
}

// Tussen een sessie en de vorige: dagen zonder de mod, of dagen die opnieuw gespeeld zijn na het laden van een oudere save.
export function between(newer, older) {
  if (!older || !okDay(newer.start.day) || !okDay(older.end.day)) return null;
  const d = newer.start.day - older.end.day;
  const days = plural(Math.round(Math.abs(d)), 'day');
  return d >= GAP ? T.chronicle.gap(days) : d <= -GAP ? T.chronicle.again(days) : null;
}

/* ---------------------------------------------------------------- grafiek */

// Alle punten van oud naar nieuw: { day, date, p, cut }. cut: hiervoor speelde de speler zonder de mod, dus geen lijn erheen.
// Van nieuw naar oud telt alleen wat vóór het vorige punt ligt: wat na het laden van een oudere save is overgedaan, valt zo weg.
export function chartPoints(list) {
  const out = [];
  let last = Infinity;
  list.forEach((s) => {
    const { start, end } = s;
    const bound = okDay(start.day) && okDay(end.day) && end.day >= start.day;
    let first = true;
    [start, ...s.series, end].reverse().forEach((p) => {
      if (!okDay(p.day) || p.day > last || (bound && (p.day < start.day - 1 || p.day > end.day + 1))) return;
      if (first && out.length && last - (okDay(end.day) ? end.day : p.day) >= GAP) out[out.length - 1].cut = true;
      first = false;
      last = p.day;
      out.push({ day: p.day, date: str(p.date), p });
    });
  });
  return out.reverse();
}

const PLAIN = ['netWorth', 'gold', 'bank', 'troops', 'renown', 'influence', 'workshopIncome', 'caravanGold', 'wage', 'food', 'morale', 'prosperity'];

// Eén reeks: { day, date, v, cut } per punt met een waarde.
export function lineOf(points, get) {
  const pts = [];
  let cut = false;
  points.forEach((x) => {
    cut = cut || Boolean(x.cut);
    const v = get(x.p);
    if (!plot(v)) return;
    pts.push({ day: x.day, date: x.date, v, cut });
    cut = false;
  });
  return pts;
}

// De reeksen met minstens twee punten: { metrics: [{ id, label, get, byFief }], fiefs }. get(punt, leengoed) geeft de waarde. Goud in
// buidel en bank samen staat vooraan: geld naar de bank brengen is geen verlies. Sleutels uit `extra` komen van andere
// mods en zijn alleen tekst op het scherm.
export function metricsOf(points) {
  const M = T.chronicle.metrics;
  const fiefs = new Set();
  const extras = new Set();
  points.forEach(({ p }) => {
    arr(p.fiefStats).forEach((f) => { if (str(f.name)) fiefs.add(f.name); });
    Object.entries(obj(p.extra)).forEach(([k, v]) => { if (extras.size < MAX_EXTRA && plot(v)) extras.add(k); });
  });
  const metrics = [
    { id: 'total', label: M.total, get: (p) => (plot(p.gold) && plot(p.bank) ? p.gold + p.bank : null) },
    ...PLAIN.map((k) => ({ id: k, label: M[k], get: (p) => p[k] })),
    ...['prosperity', 'loyalty'].map((k) => ({ id: `fief-${k}`, label: M[`fief-${k}`], byFief: true, get: (p, fief) => obj(arr(p.fiefStats).find((f) => f.name === fief))[k] })),
    ...[...extras].map((k, i) => ({ id: `extra-${i}`, label: k, get: (p) => obj(p.extra)[k] })),
  ].filter((m) => (m.byFief ? fiefs.size : lineOf(points, m.get).length > 1));
  return { metrics, fiefs: [...fiefs] };
}

// Jaren op de tijdas: het laatste getal in de datum uit het spel, die in elke taal met het jaar eindigt. Anders niets.
export function yearsOf(points) {
  const out = [];
  let year = null;
  points.forEach(({ day, date }) => {
    const m = date && /(\d{3,5})\D*$/.exec(date);
    if (!m || m[1] === year) return;
    if (year !== null) out.push({ day, label: m[1] });
    [, year] = m;
  });
  return out;
}

export const nearest = (list, day) => list.reduce((best, x) => (best && Math.abs(best.day - day) <= Math.abs(x.day - day) ? best : x), null);

// Het punt bij een dag, of null als er in de week eromheen niets bekend is.
export const pointAt = (pts, day) => { const p = nearest(pts, day); return p && Math.abs(p.day - day) <= 7 ? p : null; };

// De stand vlak voor een moment en hooguit een week erna, om te zien wat het deed: { from, to, days }. null zonder punt ervoor.
export function around(pts, day) {
  if (!okDay(day)) return null;
  const from = pts.findLast((p) => p.day < day);
  const to = pts.findLast((p) => p.day <= day + 7);
  if (!from || !to || to.day <= day || day - from.day > 7) return null;
  return { from: from.v, to: to.v, days: Math.max(1, Math.round(to.day - day)) };
}
