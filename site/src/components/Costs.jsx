// Waar gaat je goud heen (money.js): op Now > Money elk garnizoen, elke party en karavaan met het loon, duurste eerst, en bij een
// leengoed wat er onder de streep overblijft; in de dialoog van het leengoed de opbouw. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import { SectionCard, KV, NUM, DENSE, toneColor } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { GoIcon } from './icons.js';
import { T } from '../text.js';
import { n, signed, plural } from '../format.js';
import { costsView, fiefMoney } from '../money.js';

const C = () => T.costs;
const nameOf = (r) => (r.kind === 'you' ? C().yourParty : r.name || C().unnamed);
const subOf = (r) => [C().kinds[r.kind], r.men === null ? null : plural(r.men, 'man')].filter(Boolean).join(' · ');
const loses = (r) => r.net !== null && r.net < 0;
const lossSx = (r) => (loses(r) ? { color: toneColor('down'), fontWeight: 600 } : { color: 'text.secondary' });

function Name({ r }) {
  return (
    <Box component="span" sx={{ display: 'block', minWidth: 0 }}>
      <Typography className="cost-name" component="span" variant="body2" sx={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{nameOf(r)}</Typography>
      <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', ...NUM }}>{subOf(r)}</Typography>
    </Box>
  );
}

// Telefoon: loon rechts, met eronder wat een leengoed overhoudt. Een leengoed opent zijn opbouw.
function PhoneRow({ r, first, onOpen }) {
  const sx = { width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, textAlign: 'left', borderTop: first ? 0 : 1, borderColor: 'divider' };
  const body = (
    <>
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}><Name r={r} /></Box>
      <Box component="span" sx={{ textAlign: 'right', flexShrink: 0 }}>
        <Typography component="span" variant="body2" sx={{ display: 'block', ...NUM, fontWeight: 500 }}>{n(r.wage)}</Typography>
        {r.net !== null ? <Typography component="span" variant="caption" sx={{ display: 'block', ...NUM, ...lossSx(r) }}>{loses(r) ? C().loses(n(-r.net)) : C().leaves(n(r.net))}</Typography> : null}
      </Box>
      <GoIcon sx={{ fontSize: 20, color: 'text.secondary', visibility: r.fief ? 'visible' : 'hidden' }} aria-hidden="true" />
    </>
  );
  if (!r.fief) return <Box sx={sx}>{body}</Box>;
  return (
    <ButtonBase onClick={() => onOpen(r.fief)} sx={(t) => ({ ...sx, '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 } })}>{body}</ButtonBase>
  );
}

function TableLine({ r, fiefs, onOpen }) {
  return (
    <TableRow hover>
      <TableCell component="th" scope="row">
        {r.fief ? (
          <ButtonBase onClick={() => onOpen(r.fief)} aria-label={T.fief.open(nameOf(r))} sx={(t) => ({
            textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 }, '&:hover .cost-name': { textDecoration: 'underline' },
            '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
          })}><Name r={r} /></ButtonBase>
        ) : <Name r={r} />}
      </TableCell>
      {fiefs ? <TableCell align="right" sx={NUM}>{r.fief ? n(r.income) : null}</TableCell> : null}
      <TableCell align="right" sx={{ ...NUM, fontWeight: 500 }}>{n(r.wage)}</TableCell>
      {fiefs ? <TableCell align="right" sx={{ ...NUM, ...lossSx(r), ...(loses(r) ? {} : { color: 'text.primary' }) }}>{r.fief ? n(r.net) : null}</TableCell> : null}
    </TableRow>
  );
}

const TOTAL = { fontWeight: 600, color: 'text.primary', fontSize: 'body2.fontSize' };

export default function CostsCard({ snap, mobile, onOpen }) {
  const v = costsView(snap);
  if (!v) return null;
  const fiefs = v.rows.some((r) => r.fief);
  const names = v.losing.slice(0, 3).map(nameOf);
  return (
    <SectionCard title={C().heading} subheader={v.fiefs ? C().sub(n(v.fiefs.income), n(v.fiefs.net)) : C().subOnly} noPad titleId="card-costs">
      {names.length ? (
        <Typography variant="body2" sx={{ px: 2, py: 1, color: toneColor('down'), fontWeight: 500, overflowWrap: 'anywhere' }}>
          {C().losing(T.welcome.names(names, v.losing.length > 3 ? n(v.losing.length - 3) : null), v.losing.length)}
        </Typography>
      ) : null}
      {mobile ? (
        <>
          <Box aria-hidden="true" sx={{ display: 'flex', justifyContent: 'space-between', pl: 2, pr: 5.5, pb: 0.5 }}>
            <Typography variant="caption" color="text.secondary">{C().cols.name}</Typography>
            <Typography variant="caption" color="text.secondary">{C().cols.wage}</Typography>
          </Box>
          <ShowAll items={v.rows} label={C().heading}>{(r, i) => <PhoneRow key={i} r={r} first={!i} onOpen={onOpen} />}</ShowAll>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', pl: 2, pr: 5.5, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="body2" sx={TOTAL}>{C().total}</Typography>
            <Typography variant="body2" sx={{ ...NUM, ...TOTAL }}>{n(v.wages)}</Typography>
          </Box>
        </>
      ) : (
        <Table size="small" aria-labelledby="card-costs" sx={DENSE}>
          <TableHead>
            <TableRow>
              <TableCell>{C().cols.name}</TableCell>
              {fiefs ? <TableCell align="right">{C().cols.income}</TableCell> : null}
              <TableCell align="right">{C().cols.wage}</TableCell>
              {fiefs ? <TableCell align="right">{C().cols.net}</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={v.rows} label={C().heading} colSpan={fiefs ? 4 : 2}>{(r, i) => <TableLine key={i} r={r} fiefs={fiefs} onOpen={onOpen} />}</ShowAll>
            <TableRow>
              <TableCell component="th" scope="row" sx={TOTAL}>{C().total}</TableCell>
              {fiefs ? <TableCell /> : null}
              <TableCell align="right" sx={{ ...NUM, ...TOTAL }}>{n(v.wages)}</TableCell>
              {fiefs ? <TableCell /> : null}
            </TableRow>
          </TableBody>
        </Table>
      )}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{C().note}</Typography>
    </SectionCard>
  );
}

// In de dialoog van een leengoed: de opbouw, met wat er overblijft. null zonder de velden (oude mod).
export function fiefMoneyRows(f) {
  const m = fiefMoney(f);
  if (!m) return null;
  return [
    [C().tax, signed(m.tax)],
    [C().tariffs, signed(m.tariffs)],
    [C().projects, signed(m.projects)],
    m.villages === null && !Array.isArray(f.villages) ? null : [C().villages, signed(m.villages)],
    [C().garrison, m.wage === null ? T.dash : signed(-m.wage)],
    [C().net, signed(m.net), m.net !== null && m.net < 0 ? 'down' : null],
  ];
}
