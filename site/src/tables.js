// Markdown-tabellen van de betrekkingen (knop "Copy table" op Realm en de briefing) en van de handel
// (briefing).
// Eén functie voor beide, zodat wat de speler kopieert en wat het model leest hetzelfde is.
// Platte tekst, zonder React. Gamedata blijft tekst: alleen regeleinden, codeblokken en | worden
// onschadelijk gemaakt, zodat een naam uit een mod de tabel niet kan breken.
import { T } from './text.js';
import { isNum, plot, str, yes } from './format.js';
import { traitText } from './traits.js';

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
// Getal zonder opmaak van de browser en met een gewoon minteken: "+64", "-12", "0".
const sgn = (v) => (plot(v) ? (v > 0 ? `+${Math.round(v)}` : String(Math.round(v))) : '');
const int = (v) => (plot(v) ? String(Math.round(v)) : '');

function table(head, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(head.map(cell)), line(head.map(() => '---')), ...rows.map((r) => line(r.map(cell)))].join('\n');
}

const M = () => T.rel.md;

// Alle heren in de volgorde waarin ze binnenkomen. Lege cel = onbekend of niet van toepassing
// (geen rijk, geen vorst); dat scheelt tekens in de briefing.
export function lordsMarkdown(lords) {
  const rows = (Array.isArray(lords) ? lords : []).filter((x) => x && str(x.name)).map((x) => [
    x.name,
    str(x.clan) || '',
    str(x.kingdom) || '',
    sgn(x.relation),
    yes(x.isRuler) ? M().ruler : yes(x.isClanLeader) ? M().clanLeader : '',
    yes(x.atWarWithYou) ? M().yes : '',
    sgn(x.relationWithRuler),
    int(x.clanTier),
    traitText(x.traits, { ascii: true }),
    [yes(x.isMercenary) ? M().mercenary : null, yes(x.isPrisoner) ? M().prisoner : null].filter(Boolean).join(', '),
  ]);
  return table(M().lordCols, rows);
}

// Notabelen: Occupation komt als enumnaam (GangLeader); met spaties is hij leesbaar.
export function notablesMarkdown(notables) {
  const rows = (Array.isArray(notables) ? notables : []).filter((x) => x && str(x.name)).map((x) => [
    x.name,
    str(x.settlement) || '',
    str(x.occupation) ? x.occupation.replace(/([a-z])([A-Z])/g, '$1 $2') : '',
    sgn(x.relation),
    isNum(x.power) ? int(x.power) : '',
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
