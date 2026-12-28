// De planlijst (28 december): afvinkregels in de notities van de speler. Pure functies zonder React.
//
// De notities blijven één tekst. Onderaan, na een lege regel, staan de plannen als gewone regels:
//   - [ ] Talk to Ingalther of dey Cortain · Last seen near Marunath, Summer 9, 1095
//   - [x] Varcheg: fix its food · Summer 9, 1095
// De lijst op Plans is dat blok; het tekstvak is alles erboven. Een regel die er alleen op lijkt, of midden in de tekst staat,
// is tekst van de speler. Elke functie laat alles buiten de regel waar het om gaat teken voor teken staan, ook Windows-regeleinden.
//
// Een plan is { text, detail }: text herkent het plan terug (dus zonder getallen die elke dag anders zijn), detail en de
// speldatum zijn de momentopname van het toevoegen en staan na de laatste " · ".
import { obj, str, plot, n } from './format.js';
import { T } from './text.js';

export const MAX_NOTES = 20000; // grens van de dienst
const LINE = /^- \[([ x])\] (\S.*)$/;
const DOT = ' · ';
// Lange namen uit mods: een plan blijft een korte regel.
const flat = (v, max) => {
  const s = Array.from(v.replace(/\s+/g, ' ').trim());
  return s.length > max ? `${s.slice(0, max - 1).join('').trimEnd()}…` : s.join('');
};
const bare = (row) => row.replace(/\r?\n$/, '');

// Notities in { head, text, rows }. head is alles vóór het blok, text hetzelfde zonder de lege regel ertussen.
function parse(notes) {
  const all = notes.match(/[^\n]*\n|[^\n]+$/g) || [];
  let i = all.length;
  while (i > 0 && LINE.test(bare(all[i - 1]))) i -= 1;
  if (i === all.length || (i > 0 && bare(all[i - 1]) !== '')) return { head: notes, text: notes, rows: [] };
  const head = all.slice(0, i).join('');
  const rows = all.slice(i).map((raw) => {
    const [, mark, text] = LINE.exec(bare(raw));
    return { raw, text, done: mark === 'x' };
  });
  return { head, text: head.replace(/(\r?\n){1,2}$/, ''), rows };
}

const eol = (notes) => (notes.includes('\r') ? '\r\n' : '\n');
const join = (text, rows, nl) => (rows.length && text ? text + nl + nl : text) + rows.map((r) => r.raw).join('');

export const planText = (notes) => parse(notes).text;

// De lijst: { text, done }, elke tekst één keer. Staat een regel er twee keer (zelf getypt), dan is hij af als beide af zijn.
export function planItems(notes) {
  const items = new Map();
  parse(notes).rows.forEach((r) => items.set(r.text, r.done && items.get(r.text) !== false));
  return [...items].map(([text, done]) => ({ text, done }));
}

// clan: alleen als de pagina meer dan één campagne heeft; de lijst is voor de hele pagina.
const keyOf = (plan, clan) => flat(plan.text, 200) + (clan ? DOT + flat(clan, 60) : '');
const isPlan = (text, key) => text === key || planParts(text)[0] === key;
// Het plan zelf en de momentopname erachter, voor de lijst.
export function planParts(text) {
  const at = text.lastIndexOf(DOT);
  return at > 0 ? [text.slice(0, at), text.slice(at)] : [text, ''];
}
export const onPlan = (items, plan, clan) => {
  const key = keyOf(plan, clan);
  return items.some((x) => !x.done && isPlan(x.text, key));
};

// Speldatum, anders de dag. null als de upload geen van beide heeft.
export function gameDate(snap) {
  const key = obj(obj(snap).key);
  return str(key.date) || (plot(key.day) ? T.dayUpper(n(Math.floor(key.day))) : null);
}

// Staat het plan er al open, dan verandert er niets. Is het af, dan komt het er opnieuw op in plaats van de oude regel.
export function addPlan(notes, plan, clan, date) {
  const p = parse(notes);
  const key = keyOf(plan, clan);
  const same = p.rows.filter((r) => isPlan(r.text, key));
  if (same.some((r) => !r.done)) return notes;
  const nl = eol(notes);
  const kept = p.rows.filter((r) => !same.includes(r)).map((r) => ({ ...r, raw: bare(r.raw) === r.raw ? r.raw + nl : r.raw }));
  const stamp = [plan.detail, date].filter(Boolean).map((x) => flat(x, 100).replaceAll(DOT, ', ')).join(', ');
  const fresh = { raw: `- [ ] ${key}${stamp ? DOT + stamp : ''}${p.rows.length && notes.endsWith('\n') ? nl : ''}` };
  return p.rows.length ? p.head + [...kept, fresh].map((r) => r.raw).join('') : join(notes, [fresh], nl);
}

export function tickPlan(notes, text, done) {
  const p = parse(notes);
  return p.head + p.rows.map((r) => (r.text === text ? r.raw.replace(/^- \[[ x]\]/, done ? '- [x]' : '- [ ]') : r.raw)).join('');
}

// Haalt de afgevinkte plannen weg die de speler voor zich had (texts), niet wat een ander scherm net afvinkte.
export function clearPlans(notes, texts) {
  const p = parse(notes);
  const rows = p.rows.filter((r) => !(r.done && texts.includes(r.text)));
  if (rows.length === p.rows.length) return notes;
  if (!rows.length) return p.text;
  const left = p.head + rows.map((r) => r.raw).join('');
  return notes.endsWith('\n') ? left : bare(left);
}

/* ---------------------------------------------------------------- het tekstvak */

// Regels met het regeleinde dat ervóór staat. Vergelijken gaat op de regel zelf: een tekstvak maakt van elk regeleinde \n.
function lines(s) {
  const parts = s.split(/(\r\n|\r|\n)/);
  return parts.filter((x, i) => i % 2 === 0).map((t, i) => ({ t, e: i ? parts[i * 2 - 1] : '' }));
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x.t === b[i].t);

// Het stuk van a dat in b anders is: a[from..to) werd put.
function change(a, b) {
  let from = 0;
  while (from < a.length && from < b.length && a[from].t === b[from].t) from += 1;
  let to = a.length;
  let end = b.length;
  while (to > from && end > from && a[to - 1].t === b[end - 1].t) { to -= 1; end -= 1; }
  return { from, to, put: b.slice(from, end) };
}

// base: waar de speler vanaf typte, mine: wat hij ervan maakte, theirs: wat er nu bewaard is. Verschillende plekken komen samen;
// bij dezelfde regels blijven beide versies staan, de eigen bovenaan (clash).
export function mergeText(base, mine, theirs) {
  const [b, m, t] = [base, mine, theirs].map(lines);
  const A = change(b, m);
  const B = change(b, t);
  const shift = t.length - b.length;
  const write = (from, to, put) => [...t.slice(0, from), ...put, ...t.slice(to)].map((l, i) => (i ? l.e || '\n' : '') + l.t).join('');
  if ((A.from === A.to && !A.put.length) || same(m, t)) return { text: theirs, clash: false };
  if (A.to <= B.from) return { text: write(A.from, A.to, A.put), clash: false };
  if (B.to <= A.from) return { text: write(A.from + shift, A.to + shift, A.put), clash: false };
  const from = Math.min(A.from, B.from);
  const to = Math.max(A.to, B.to);
  return { text: write(from, from, [...b.slice(from, A.from), ...A.put, ...b.slice(A.to, to)]), clash: true };
}

// De notities met een andere vrije tekst; het blok met plannen blijft zoals het is.
function withText(notes, p, text) {
  return text === p.text ? notes : join(text, p.rows, eol(notes));
}
// merged: een ander scherm had de tekst intussen veranderd.
export function saveText(notes, base, mine) {
  const p = parse(notes);
  const { text, clash } = mergeText(base, mine, p.text);
  return { notes: withText(notes, p, text), clash, merged: !same(lines(base), lines(p.text)) };
}
// Voor de briefing: de notities met wat er nu in het tekstvak staat.
export const notesWith = (notes, text) => withText(notes, parse(notes), text);
