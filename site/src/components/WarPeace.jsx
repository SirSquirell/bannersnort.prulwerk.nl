// Oorlog en vrede op Realm > War: alle andere rijken in één lijst (warpeace.js). Een oorlog heeft eronder zijn verliezen. De raad bovenaan en
// "Add to plan" zijn voor de speler zelf, niet voor een kijker.
import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, NUM, DENSE, SR_ONLY, PLAN_CELL, toneColor } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import AddToPlan from './AddToPlan.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed, plural } from '../format.js';
import { warPeace } from '../warpeace.js';

const W = () => T.war;
const planOf = (k) => ({ text: T.plans.todo.target(k.name), detail: k.strength === null ? null : T.plans.todo.strength(n(k.strength)) });
const Small = ({ children, sx }) => <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere', ...sx }}>{children}</Typography>;

function Name({ k }) {
  const days = k.war && k.war.days !== null ? plural(k.war.days, 'day') : null;
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{k.name}</Typography>
      {k.ruler || k.atWar ? (
        <Small>
          {k.ruler}{k.ruler && k.atWar ? ' · ' : null}
          {k.atWar ? <Box component="span" sx={{ color: toneColor('down'), fontWeight: 500 }}>{W().atWar(days)}</Box> : null}
        </Small>
      ) : null}
    </>
  );
}

function Strength({ k }) {
  return (
    <>
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{k.strength === null ? T.dash : n(k.strength)}</Typography>
      {k.share !== null ? <Small>{W().ofYours(n(k.share))}</Small> : null}
      {k.withWars !== null ? <Small sx={k.over ? { color: toneColor('warn'), fontWeight: 500 } : undefined}>{W().withWars(n(k.withWars))}</Small> : null}
    </>
  );
}

const enemyNames = (k) => [...k.enemies, k.unknown ? W().unknownN(k.unknown, n(k.unknown)) : null].filter(Boolean).join(', ');
const enemyForce = (k) => (k.enemyStrength === null ? null : k.partial ? W().togetherSome(n(k.enemyStrength)) : W().together(n(k.enemyStrength)));

// Tribute, met hoe lang nog en hoe lang het al vrede is. De mod kent die duur alleen bij lopende tribute.
const hasPact = (k) => Boolean(k.theyPay || k.wePay || k.peaceDays);
function Pact({ k }) {
  const sub = [k.daysLeft === null ? null : W().daysLeft(plural(k.daysLeft, 'day')), k.peaceDays ? W().peaceFor(plural(k.peaceDays, 'day')) : null].filter(Boolean).join(' · ');
  return (
    <>
      {k.theyPay ? <Typography variant="body2" sx={{ ...NUM, color: toneColor('up') }}>{W().theyPay(n(k.theyPay))}</Typography> : null}
      {k.wePay ? <Typography variant="body2" sx={{ ...NUM, color: toneColor('down') }}>{W().wePay(n(k.wePay))}</Typography> : null}
      {sub ? <Small>{sub}</Small> : null}
    </>
  );
}

// Verliezen en gewonnen belegeringen als "jij / zij". Wat aan beide kanten onbekend of 0 is valt weg.
function warLine(k) {
  if (!k.war) return null;
  const pair = ([a, b]) => (a || b ? `${n(a)} / ${n(b)}` : null);
  const bits = ['losses', 'ships', 'sieges', 'townSieges'].map((key) => { const p = pair(k.war[key]); return p && W()[key](p); }).filter(Boolean);
  return bits.length ? `${W().sides} ${bits.join(', ')}` : null;
}

function verdictText({ verdict: v, strength, rows }) {
  if (!v) return null;
  const V = W().verdict;
  if (v.kind === 'already') return V.already(v.count, rows.some((r) => r.atWar && r.strength === null), n(v.total), n(strength));
  if (v.kind === 'none') return V.none(v.count, n(strength));
  const names = v.names.length > 4 ? [...v.names.slice(0, 3), W().others(n(v.names.length - 3))] : v.names;
  return V.some(v.count, W().or(names), n(strength));
}

export default function WarPeace({ snap }) {
  const { visitor } = useApp();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const v = useMemo(() => warPeace(snap), [snap]);
  if (!v) return null;
  const votes = v.role === 'ruler' || v.role === 'vassal';
  const merc = v.role === 'mercenary';
  const none = v.role === 'none';
  const advice = visitor ? null : merc ? W().merc : [verdictText(v), v.role === 'vassal' ? W().vote : null].filter(Boolean).join(' ');
  const plan = v.role === 'ruler' && !visitor;
  const pacts = v.rows.some(hasPact);
  const cols = ['kingdom', 'strength', 'fiefs', 'enemies', ...(pacts ? ['tribute'] : [])];
  const right = (id) => id === 'strength' || id === 'fiefs';
  const span = cols.length + (plan ? 1 : 0);
  // Je oorlogen altijd in beeld; de tribute staat opgeteld in de kop.
  const first = Math.max(3, v.wars);
  const title = merc ? W().headingMerc : W().heading;
  return (
    <SectionCard title={title} titleId="card-war" noPad
      subheader={none ? W().subNone : W().sub(v.kingdom, v.strength === null ? null : n(v.strength), votes && v.tribute ? signed(v.tribute) : null)}>
      {advice ? <Typography variant="body2" sx={{ px: 2, pb: 1.5, ...NUM, overflowWrap: 'anywhere' }}>{advice}</Typography> : null}
      {phone ? (
        <ShowAll items={v.rows} first={first} label={title}>{(k, i) => (
          <Box key={i} sx={{ pl: 2, pr: plan ? 0.5 : 2, py: 1, borderTop: i || advice ? 1 : 0, borderColor: 'divider' }}>
            <Stack direction="row" alignItems="flex-start" spacing={1.5}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Name k={k} />
                {enemyNames(k) ? <Small>{W().fighting(enemyNames(k), none)}{enemyForce(k) ? ` (${enemyForce(k)})` : ''}</Small> : null}
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                <Strength k={k} />
                {k.fiefs !== null ? <Small>{plural(k.fiefs, 'fief')}</Small> : null}
              </Box>
              {plan ? <AddToPlan plan={planOf(k)} /> : null}
            </Stack>
            {warLine(k) ? <Small>{warLine(k)}</Small> : null}
            {hasPact(k) ? <Pact k={k} /> : null}
          </Box>
        )}</ShowAll>
      ) : (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table size="small" aria-labelledby="card-war" sx={DENSE}>
            <TableHead>
              <TableRow>
                {cols.map((id) => <TableCell key={id} align={right(id) ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{none && id === 'enemies' ? W().fightingCol : W().cols[id]}</TableCell>)}
                {plan ? <TableCell sx={PLAN_CELL}><Box component="span" sx={SR_ONLY}>{T.plans.list}</Box></TableCell> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              <ShowAll items={v.rows} first={first} label={title} colSpan={span}>{(k, i) => (
                <TableRow key={i} hover>
                  <TableCell component="th" scope="row" sx={{ minWidth: 120 }}>
                    <Name k={k} />
                    {warLine(k) ? <Small>{warLine(k)}</Small> : null}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}><Strength k={k} /></TableCell>
                  <TableCell align="right" sx={NUM}>{k.fiefs === null ? T.dash : n(k.fiefs)}</TableCell>
                  <TableCell sx={{ minWidth: 110 }}>
                    <Typography variant="body2" color={enemyNames(k) ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>{enemyNames(k) || W().nobody}</Typography>
                    {enemyForce(k) ? <Small>{enemyForce(k)}</Small> : null}
                  </TableCell>
                  {pacts ? <TableCell sx={{ minWidth: 120 }}>{hasPact(k) ? <Pact k={k} /> : <Typography variant="body2" color="text.secondary">{T.dash}</Typography>}</TableCell> : null}
                  {plan ? <TableCell sx={PLAN_CELL}><AddToPlan plan={planOf(k)} /></TableCell> : null}
                </TableRow>
              )}</ShowAll>
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {merc ? null : <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{W().order[none && !v.wars ? 'none' : 'own']} {W().note}</Typography>}
    </SectionCard>
  );
}
