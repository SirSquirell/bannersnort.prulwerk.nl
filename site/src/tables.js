// Markdown-tabellen van de betrekkingen, voor de knop "Copy table" op Realm en voor de briefing.
// Eén functie voor beide, zodat wat de speler kopieert en wat het model leest hetzelfde is.
// Platte tekst, zonder React. Gamedata blijft tekst: alleen | en regeleinden worden onschadelijk
// gemaakt, zodat een naam uit een mod de tabel niet kan breken.
import { T } from './text.js';
import { isNum, plot, str, yes } from './format.js';

// Eén cel: geen regeleinde (breekt de rij), | en \ ge-escaped (breken de kolommen).
const cell = (v) => (typeof v === 'string' ? v : '').replace(/[\r\n\t]+/g, ' ').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').trim();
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
