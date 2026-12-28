// Eén gebeurtenis als rij (Chronicle en het logboek van een sessie), en wat eronder of ernaast komt als je hem opent. De rijen
// zijn gewone elementen met één stijl op de lijst (EVENTS): met honderden tegelijk zijn losse MUI-onderdelen traag.
import { memo } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import { BattleIcon, TradeIcon, BirthIcon, SkillIcon, RealmIcon, OtherIcon, ShipIcon, VictoryIcon, PlansIcon } from './icons.js';
import { Delta, NUM, clampLines } from './bits.jsx';
import { T } from '../text.js';
import { isNum, obj, str, txt, n, plural, dayLabel, pct } from '../format.js';
import { catOf, eventText, eventDetail, isNaval, battleKind } from '../model.js';
import { okDay } from '../chronicle.js';

export const CAT_ICON = { battle: BattleIcon, fleet: ShipIcon, trade: TradeIcon, family: BirthIcon, skills: SkillIcon, realm: RealmIcon, other: OtherIcon };
// Hoe een leengoed van eigenaar wisselde (vaste waarde uit het spel); een onbekende waarde zegt niets.
const whyOf = (e) => ((e.type === 'fiefGained' || e.type === 'fiefLost') && str(e.detail) && Object.hasOwn(T.log.fiefWhy, e.detail) ? T.log.fiefWhy[e.detail] : null);
const subOf = (e) => eventDetail(e) || whyOf(e);
export const whenOf = (e) => str(e.date) || dayLabel(e);
const BAD = new Set(['shipLost', 'fiefLost', 'death', 'captured']);

// Stijl voor een <ul> met EventRow erin.
export const EVENTS = {
  m: 0, p: 0, listStyle: 'none',
  '& .ev': (t) => ({
    ...t.typography.body2, display: 'flex', alignItems: 'center', gap: '12px', width: '100%', minHeight: 40, p: '6px 16px', m: 0, border: 0,
    borderTop: `1px solid ${t.palette.divider}`, bgcolor: 'transparent', color: 'text.primary', textAlign: 'left', cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
    '&:hover': { bgcolor: 'action.hover' },
    '&[data-picked]': { bgcolor: 'action.selected', boxShadow: `inset 3px 0 0 ${t.palette.primary.main}` },
    '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 },
    '&[data-arrived]:focus': { outlineOffset: -2 },
    '@media (pointer: coarse)': { minHeight: 48 },
  }),
  '& .ev svg': { fontSize: 18, flexShrink: 0, color: 'text.secondary' },
  '& .ev[data-bad] svg': { color: 'error.main' },
  '& .ev[data-picked] svg, & .ev[data-picked] time, & .ev[data-picked] small': { color: 'text.primary' },
  '& .ev span': { flex: 1, minWidth: 0 },
  '& .ev b': { fontWeight: 400, ...clampLines(3) },
  '& .ev small': { fontSize: '0.75rem', lineHeight: 1.4, color: 'text.secondary', ...NUM, ...clampLines(2) },
  '& .ev time': { flexShrink: 0, maxWidth: '42%', overflowWrap: 'anywhere', textAlign: 'right', fontSize: '0.75rem', color: 'text.secondary', ...NUM },
};

// id: DOM-id; open: uitgeklapt, of undefined als de details ergens anders staan; near: zie Detail.
export const EventRow = memo(function EventRow({ id, rowKey, e, open, picked, onToggle, near }) {
  const Icon = isNaval(e) ? ShipIcon : CAT_ICON[catOf(e)] || OtherIcon;
  const bad = (e.type === 'battle' && e.result === 'lost') || BAD.has(e.type);
  const sub = subOf(e);
  return (
    <li>
      <button type="button" className="ev" id={id} data-day={okDay(e.day) ? e.day : undefined} data-bad={bad ? '' : undefined} data-picked={picked ? '' : undefined}
        aria-expanded={open} aria-pressed={open === undefined ? Boolean(picked) : undefined} onClick={() => onToggle(rowKey, e)}>
        <Icon aria-hidden="true" />
        <span><b>{eventText(e)}</b>{sub ? <small>{sub}</small> : null}</span>
        <time>{whenOf(e)}</time>
      </button>
      {open ? <Box sx={{ px: 2, pb: 2, pt: 1 }}><EventDetail e={e} near={near} inRow /></Box> : null}
    </li>
  );
});

// inRow: de rij erboven toont de toelichting al. near(e): { label, from, to, days }, de stand van de gekozen reeks rond dit moment, of null.
export function EventDetail({ e, near, inRow }) {
  const around = near ? near(e) : null;
  // Een lange handel is in de rij afgekapt; hier staat hij heel.
  const detail = e.type === 'battle' || (inRow && e.type !== 'trade') ? null : subOf(e);
  return (
    <Stack spacing={1.5}>
      {e.type === 'battle' ? <Battle b={e} /> : null}
      {detail ? <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{detail}</Typography> : null}
      {around ? (
        <Box>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{around.label}</Typography>
          <Stack direction="row" useFlexGap sx={{ columnGap: 3, rowGap: 0.5, flexWrap: 'wrap', alignItems: 'baseline', ...NUM }}>
            <Typography variant="body2" sx={NUM}>{`${T.chronicle.before} ${n(around.from)}`}</Typography>
            <Typography variant="body2" sx={NUM}>{`${T.chronicle.after(plural(around.days, 'day'))} ${n(around.to)}`}</Typography>
            <Delta value={around.to - around.from} />
          </Stack>
        </Box>
      ) : null}
      {e.type !== 'battle' && !detail && !around ? <Typography variant="body2" color="text.secondary">{T.chronicle.noDetail}</Typography> : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------- een gevecht */

const startOf = (side) => (isNum(side.remaining) && isNum(side.casualties) ? side.remaining + side.casualties : null);

function Side({ title, side, align }) {
  const start = startOf(side);
  const parties = Array.isArray(side.parties) ? side.parties.length : isNum(side.parties) ? side.parties : null;
  return (
    <Box sx={{ textAlign: align, minWidth: 0, flex: 1 }}>
      <Typography variant="caption" color="text.secondary" component="div">{title}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{txt(side.leader, title)}</Typography>
      {isNum(start) ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>
          {(parties > 1 ? plural(parties, 'party') + ' · ' : '') + plural(start, 'man')}
        </Typography>
      ) : null}
    </Box>
  );
}

function Battle({ b }) {
  const won = b.result === 'won';
  const lost = b.result === 'lost';
  const own = obj(b.own);
  const foe = obj(b.enemy);
  const ownStart = startOf(own) || 0;
  const foeStart = startOf(foe) || 0;
  const total = ownStart + foeStart;
  const naval = isNaval(b);
  const meta = [naval ? null : battleKind(b.kind), str(b.settlement) ? T.battle.at(b.settlement) : null].filter(Boolean).join(' · ');
  const shipLoss = isNum(own.shipCasualties) || isNum(foe.shipCasualties);
  const gains = [];
  if (isNum(b.renown) && b.renown) gains.push(T.battle.renown(n(b.renown, 1)));
  if (isNum(b.influence) && b.influence) gains.push(T.battle.influence(n(b.influence, 1)));
  if (isNum(b.plunder) && b.plunder) gains.push(T.battle.loot(n(b.plunder)));
  if (isNum(b.died) && b.died) gains.push(T.battle.died(plural(b.died, 'man'), isNum(b.woundedInBattle) && b.woundedInBattle ? n(b.woundedInBattle) : null));
  const rows = [
    [T.battle.casualties, n(own.casualties), n(foe.casualties)],
    [T.battle.remaining, n(own.remaining), n(foe.remaining)],
    ...(shipLoss ? [[T.battle.shipsLost, n(own.shipCasualties), n(foe.shipCasualties)]] : []),
  ];
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Chip size="small" label={won ? T.battle.victory : lost ? T.battle.defeat : T.battle.draw}
            color={won ? 'primary' : lost ? 'error' : 'default'} variant={won ? 'filled' : 'outlined'}
            icon={won ? <VictoryIcon sx={{ fontSize: 16 }} /> : <PlansIcon sx={{ fontSize: 16 }} />} />
          {naval ? <Chip size="small" variant="outlined" label={T.battle.naval} icon={<ShipIcon sx={{ fontSize: 16 }} />} /> : null}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right', overflowWrap: 'anywhere', minWidth: 0 }}>{meta}</Typography>
      </Stack>
      <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ mb: 1 }}>
        <Side title={T.battle.yourSide} side={own} align="left" />
        <Side title={T.battle.enemy} side={foe} align="right" />
      </Stack>
      {total > 0 && ownStart >= 0 && foeStart >= 0 ? (
        <Box sx={{ display: 'flex', height: 8, borderRadius: '4px', overflow: 'hidden', mb: 1, gap: '2px' }} aria-hidden="true">
          <Box sx={{ bgcolor: 'primary.main' }} style={{ width: `${pct((ownStart / total) * 100)}%` }} />
          <Box sx={{ flex: 1, bgcolor: 'chart.muted' }} />
        </Box>
      ) : null}
      <Table size="small" sx={{ '& td, & th': { px: 0, py: 0.75, ...NUM }, '& tr:last-child > *': { borderBottom: 0 } }}>
        <TableBody>
          {rows.map(([label, a, z]) => (
            <TableRow key={label}>
              <TableCell component="th" scope="row" sx={{ color: 'text.secondary', fontSize: '0.75rem' }}>{label}</TableCell>
              <TableCell>{a}</TableCell>
              <TableCell align="right">{z}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {gains.length ? (
        <>
          <Divider sx={{ my: 1 }} />
          {gains.map((g, i) => <Typography key={i} variant="caption" color="text.secondary" component="p" sx={{ m: 0, ...NUM }}>{g}</Typography>)}
        </>
      ) : null}
    </Paper>
  );
}
