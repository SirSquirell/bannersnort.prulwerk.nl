// War targets op Realm: de andere rijken naast het jouwe (wartargets.js), alleen voor de vorst.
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
import AddToPlan from './AddToPlan.jsx';
import { T } from '../text.js';
import { n, plural } from '../format.js';
import { warTargets } from '../wartargets.js';

const W = () => T.targets;
const planOf = (k) => ({ text: T.plans.todo.target(k.name), detail: k.strength === null ? null : T.plans.todo.strength(n(k.strength)) });

function Name({ k }) {
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{k.name}</Typography>
      {k.ruler ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{k.ruler}</Typography> : null}
      {k.atWar ? <Typography variant="caption" component="div" sx={{ color: toneColor('down'), fontWeight: 500 }}>{W().atWar}</Typography> : null}
    </>
  );
}

function Strength({ k }) {
  return (
    <>
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{k.strength === null ? T.dash : n(k.strength)}</Typography>
      {k.share !== null ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{W().ofYours(n(k.share))}</Typography> : null}
    </>
  );
}

const enemyNames = (k) => [...k.enemies.map((e) => e.name), k.unknown ? W().unknownN(k.unknown, n(k.unknown)) : null].filter(Boolean).join(', ');
const enemyForce = (k) => (k.enemyStrength === null ? null : k.partial ? W().togetherSome(n(k.enemyStrength)) : W().together(n(k.enemyStrength)));

// Lopende tribute, met de duur van de vrede; null als er niets loopt.
function Tribute({ k }) {
  const sub = [k.daysLeft === null ? null : T.war.daysLeft(plural(k.daysLeft, 'day')), k.peaceDays === null ? null : W().peaceFor(plural(k.peaceDays, 'day'))].filter(Boolean).join(' · ');
  return (
    <>
      {k.theyPay ? <Typography variant="body2" sx={{ ...NUM, color: toneColor('up') }}>{T.war.theyPay(n(k.theyPay))}</Typography> : null}
      {k.wePay ? <Typography variant="body2" sx={{ ...NUM, color: toneColor('down') }}>{T.war.wePay(n(k.wePay))}</Typography> : null}
      {sub ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{sub}</Typography> : null}
    </>
  );
}
const pays = (k) => Boolean(k.theyPay || k.wePay);

export default function WarTargets({ snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const v = useMemo(() => warTargets(snap), [snap]);
  if (!v) return null;
  const cols = ['kingdom', 'strength', 'fiefs', 'enemies', 'tribute'];
  return (
    <SectionCard title={W().heading} subheader={W().sub(v.kingdom, v.strength === null ? null : n(v.strength))} noPad titleId="card-targets">
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, pb: 1.5 }}>{W().rule}</Typography>
      {phone ? v.rows.map((k, i) => (
        <Stack key={i} direction="row" alignItems="flex-start" spacing={1.5} sx={{ pl: 2, pr: 0.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Name k={k} />
            <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, mt: 0.5, overflowWrap: 'anywhere' }}>
              {W().fighting(enemyNames(k) || W().nobody(k.atWar))}{enemyForce(k) ? ` (${enemyForce(k)})` : ''}
            </Typography>
            {pays(k) ? <Box sx={{ mt: 0.5 }}><Tribute k={k} /></Box> : null}
          </Box>
          <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
            <Strength k={k} />
            {k.fiefs !== null ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{plural(k.fiefs, 'fief')}</Typography> : null}
          </Box>
          <AddToPlan plan={planOf(k)} />
        </Stack>
      )) : (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table size="small" aria-labelledby="card-targets" sx={DENSE}>
            <TableHead>
              <TableRow>
                {cols.map((id) => <TableCell key={id} align={id === 'strength' || id === 'fiefs' ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>{W().cols[id]}</TableCell>)}
                <TableCell sx={PLAN_CELL}><Box component="span" sx={SR_ONLY}>{T.plans.list}</Box></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {v.rows.map((k, i) => (
                <TableRow key={i} hover>
                  <TableCell component="th" scope="row" sx={{ minWidth: 120 }}><Name k={k} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}><Strength k={k} /></TableCell>
                  <TableCell align="right" sx={NUM}>{k.fiefs === null ? T.dash : n(k.fiefs)}</TableCell>
                  <TableCell sx={{ minWidth: 110 }}>
                    <Typography variant="body2" color={enemyNames(k) ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>{enemyNames(k) || W().nobody(k.atWar)}</Typography>
                    {enemyForce(k) ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{enemyForce(k)}</Typography> : null}
                  </TableCell>
                  <TableCell sx={{ minWidth: 120 }}>{pays(k) ? <Tribute k={k} /> : <Typography variant="body2" color="text.secondary">{T.dash}</Typography>}</TableCell>
                  <TableCell sx={PLAN_CELL}><AddToPlan plan={planOf(k)} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{W().note}</Typography>
    </SectionCard>
  );
}
