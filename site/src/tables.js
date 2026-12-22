// Markdown-tabellen van de betrekkingen (knop "Copy table" op Realm) en van notabelen en handel (briefing).
// De heren staan in de briefing in een eigen, veel kortere vorm: zie briefingClans.js.
// Platte tekst, zonder React. Gamedata blijft tekst: alleen regeleinden, codeblokken en | worden
// onschadelijk gemaakt, zodat een naam uit een mod de tabel niet kan breken.
import { T } from './text.js';
import { isNum, plot, str, yes } from './format.js';
import { traitText } from './traits.js';
import { recruitInfo } from './model.js';

// Gamedata plat voor Markdown, op één plek voor de tabellen en de briefing: regeleinden en tabs worden
// een spatie (geen nieuwe regel, dus geen kop, lijst of rij), en een reeks van 3 of meer backticks of
// tildes wordt één teken (geen codeblok). Een naam uit een mod kan zo de opbouw niet breken.
export const flat = (v) => (typeof v === 'string' ? v : '')
  .replace(/[\r\n\t\v\f\u0085\u2028\u2029]+/g, ' ')
  .replace(/`{3,}/g, "'")
  .replace(/~{3,}/g, '~')
  .trim();
// Eén cel: plat (zie flat), | en \ ge-escaped (breken de kolommen).
export const cell = (v) => flat(v).replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
// Naam in een lijst met , ; : en dergelijke als scheiding (briefing): staat er zo'n teken in, begint de naam niet met een
// letter of eindigt hij op een cijfer, dan tussen aanhalingstekens. Zo blijft de regel leesbaar.
export const tok = (v) => {
  const s = flat(v);
  return /[,;:()[\]"@*|=+/]|^[^\p{L}]|\d$/u.test(s) ? `"${s.replace(/"/g, "'")}"` : s;
};
// Getal zonder opmaak van de browser en met een gewoon minteken: "+64", "-12", "0".
const sgn = (v) => (plot(v) ? (v > 0 ? `+${Math.round(v)}` : String(Math.round(v))) : '');
const int = (v) => (plot(v) ? String(Math.round(v)) : '');

function table(head, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(head.map(cell)), line(head.map(() => '---')), ...rows.map((r) => line(r.map(cell)))].join('\n');
}

const M = () => T.rel.md;

// Alle heren in de volgorde waarin ze binnenkomen. Lege cel = onbekend of niet van toepassing
// (geen rijk, geen vorst).
// Last seen (settlement, mod 0.6.0) staat er alleen als minstens één heer een plek heeft: een oude mod
// geeft zo geen lege kolom.
export function lordsMarkdown(lords) {
  const list = (Array.isArray(lords) ? lords : []).filter((x) => x && str(x.name));
  const seen = list.some((x) => str(x.settlement));
  const rows = list.map((x) => [
    x.name,
    int(x.age),
    str(x.clan) || '',
    str(x.kingdom) || '',
    ...(seen ? [str(x.settlement) || ''] : []),
    sgn(x.relation),
    yes(x.isRuler) ? M().ruler : yes(x.isClanLeader) ? M().clanLeader : '',
    yes(x.atWarWithYou) ? M().yes : '',
    sgn(x.relationWithRuler),
    int(x.clanTier),
    traitText(x.traits, { ascii: true }),
    [yes(x.isMercenary) ? M().mercenary : null, yes(x.isPrisoner) ? M().prisoner : null].filter(Boolean).join(', '),
  ]);
  const head = M().lordCols;
  return table(seen ? [...head.slice(0, 4), M().seenCol, ...head.slice(4)] : head, rows);
}

// Rekruten als "2/3: Recruit T1, Veteran T2": hoeveel slots je kunt nemen van het totaal, en welke
// troepen dat zijn. Zonder canRecruit alleen het totaal en alle troepen. Lege cel = geen rekruten bekend.
function recruitsCell(x) {
  const r = recruitInfo(x);
  if (!r.total) return '';
  const take = r.rows.filter((t) => t.open !== false).map((t) => M().recruitTroop(flat(t.name), t.tier));
  const head = r.open === null ? String(r.total) : `${r.open}/${r.total}`;
  return take.length ? `${head}: ${take.join(', ')}` : head;
}

// Notabelen: Occupation komt als enumnaam (GangLeader); met spaties is hij leesbaar.
export function notablesMarkdown(notables) {
  const rows = (Array.isArray(notables) ? notables : []).filter((x) => x && str(x.name)).map((x) => [
    x.name,
    str(x.settlement) || '',
    str(x.occupation) ? x.occupation.replace(/([a-z])([A-Z])/g, '$1 $2') : '',
    sgn(x.relation),
    isNum(x.power) ? int(x.power) : '',
    recruitsCell(x),
  ]);
  return table(M().notableCols, rows);
}

// Handel: rijen uit tradeView (trade.js), in de volgorde waarin ze binnenkomen. Lege cel = onbekend.
export function tradeMarkdown(rows) {
  const list = (Array.isArray(rows) ? rows : []).map((r) => [
    str(r.name) || '', str(r.buyTown) || '', int(r.buy), str(r.sellTown) || '', int(r.sell), sgn(r.margin), int(r.days),
  ]);
  return table(M().tradeCols, list);
}

// Handelsroute uit tradeRoute (route.js): één tabel met de etappes en één met alle aankopen en
// verkopen. Getallen zonder opmaak; lege cel = onbekend. Steden en goederen gaan door cell().
const B = () => T.plans.brief;
const dec1 = (v) => (plot(v) ? String(Math.round(v * 10) / 10) : '');
// Som van twee afstanden of reistijden; null als beide onbekend zijn.
const both = (a, b) => (a === null && b === null ? null : (a || 0) + (b || 0));

export function routeMarkdown(route) {
  const stages = Array.isArray(route && route.stages) ? route.stages : [];
  const head = stages.map((p, i) => [
    String(i + 1), str(p.buyTown) || '', str(p.sellTown) || '', sgn(p.gain),
    int(both(p.dist.toA, p.dist.ab)), dec1(both(p.days.toA, p.days.ab)),
  ]);
  const lines = [];
  stages.forEach((p, i) => {
    const row = (town, action, l) => [String(i + 1), town || '', action, str(l.name) || '', int(l.count), int(l.price), int(l.total)];
    p.sellA.forEach((l) => lines.push(row(p.buyTown, B().routeSellCargo, l)));
    p.buys.forEach((l) => lines.push(row(p.buyTown, B().routeBuy, l)));
    p.sellB.forEach((l) => lines.push(row(p.sellTown, l.cargo ? B().routeSellCargo : B().routeSell, l)));
  });
  return `${table(B().stageCols, head)}\n\n${table(B().routeCols, lines)}`;
}

// Kandidaten voor een huwelijk uit marriageView (extras.js), in de volgorde waarin ze binnenkomen.
// Lege cel = onbekend. Kingdom is de naam; traits platte tekst zonder opmaak.
export function marriageMarkdown(rows) {
  const list = (Array.isArray(rows) ? rows : []).map((r) => [
    str(r.name) || '', int(r.age), str(r.clan) || '', int(r.tier), str(r.kingdom) || '', sgn(r.relation), traitText(r.traits, { ascii: true }),
  ]);
  return table(M().marriageCols, list);
}

// Quests op aanbod uit issuesView (extras.js). Type is lord of notable.
export function issuesMarkdown(rows) {
  const list = (Array.isArray(rows) ? rows : []).map((r) => [
    str(r.title) || '', str(r.giver) || '', r.lord ? T.plans.brief.issueLord : T.plans.brief.issueNotable, str(r.settlement) || '', sgn(r.relation),
  ]);
  return table(M().issueCols, list);
}
