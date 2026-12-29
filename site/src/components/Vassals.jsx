// Your vassals op Realm, alleen voor de vorst (vassals.js): bovenaan wie het volgende leengoed toekomt en wie kan weglopen, dan
// alle clans in het rijk. Vanaf sm een tabel die op elke kolom sorteert, op de telefoon één regel per clan die uitklapt.
import { useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableSortLabel from '@mui/material/TableSortLabel';
import Tooltip from '@mui/material/Tooltip';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, NUM, DENSE, TOUCH, HeadTip, toneColor } from './bits.jsx';
import { RelValue } from './RelValue.jsx';
import ShowAll from './ShowAll.jsx';
import AddToPlan from './AddToPlan.jsx';
import { ExpandIcon } from './icons.js';
import { T } from '../text.js';
import { obj, n, signed, plural } from '../format.js';
import { leaderOf } from '../recruit.js';
import { traitText, traitsByName } from '../traits.js';

const V = () => T.vassals;
const num = (v) => (v === null ? T.dash : n(v));
const fiefText = (v) => (v === 0 ? V().noFiefs : plural(v, 'fief'));
const facts = (c) => V().facts(n(c.tier), fiefText(c.fiefs));

// Kolommen: hoe ze sorteren en in welke richting de eerste klik gaat. Onbekend staat altijd onderaan.
const COLS = {
  clan: { get: (c) => c.name, dir: 'asc' },
  tier: { get: (c) => c.tier, dir: 'desc' },
  fiefs: { get: (c) => c.fiefs, dir: 'desc' },
  strength: { get: (c) => c.strength, dir: 'desc' },
  you: { get: (c) => c.relation, dir: 'desc' },
  order: { get: (c) => c.order, dir: 'asc' },
};
const KEYS = Object.keys(COLS);

function sorted(rows, { col, dir }) {
  const { get } = COLS[col];
  const sign = dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (x === null || y === null) return (x === null) - (y === null);
    return sign * (col === 'clan' ? x.localeCompare(y) : x - y);
  });
}

function Answer({ q, title, tone, lines, plan }) {
  return (
    <Box sx={{ position: 'relative', px: 1.5, py: 1, borderRadius: 1, border: 1, borderColor: 'divider', minWidth: 0 }}>
      {plan ? <AddToPlan plan={plan} sx={{ position: 'absolute', top: 4, right: 4 }} /> : null}
      <Typography variant="overline" component="h3" color="text.secondary" sx={{ display: 'block', lineHeight: 1.8 }}>{q}</Typography>
      <Typography variant="body1" sx={{ pr: plan ? 6 : 0, fontWeight: 600, color: toneColor(tone), overflowWrap: 'anywhere' }}>{title}</Typography>
      {lines.filter(Boolean).map((l) => <Typography key={l} variant="body2" color="text.secondary" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{l}</Typography>)}
    </Box>
  );
}

function nextAnswer(v) {
  const [c, ...rest] = v.next;
  if (!c) return { title: V().nextNone, lines: [] };
  const bits = [facts(c), c.strength === null ? null : T.rel.strengthN(n(c.strength))].filter(Boolean).join(', ');
  return {
    title: c.name,
    plan: { text: T.plans.todo.nextFief(c.name), detail: bits },
    lines: [`${bits[0].toUpperCase()}${bits.slice(1)}.`, rest.length ? V().then(rest.slice(0, 2).map((x) => `${x.name} (${facts(x)})`).join(', ')) : null],
  };
}

function lowAnswer(v) {
  if (!v.low) return { title: V().unknown, lines: [V().unknownWhy] };
  const { level, clans, all } = v.low;
  const [c] = clans;
  const rel = signed(c.relation);
  if (level === 'calm') return { title: V().calm, lines: [V().calmWhy(leaderOf(c.leader, c.name), rel, all)] };
  if (level === 'watch') return { title: V().watch, lines: [V().watchWhy(leaderOf(c.leader, c.name), rel)] };
  const more = clans.slice(1).filter((x) => x.relation < 0);
  const list = more.slice(0, 3).map((x) => `${x.name} (${signed(x.relation)})`);
  if (more.length > 3) list.push(V().andMore(n(more.length - 3)));
  return { title: c.name, tone: 'warn', lines: [V().riskWhy(c.leader || c.name, rel), list.length ? V().riskMore(list.join(', ')) : null] };
}

// Telefoon: naam, tier en leengoederen, met de relatie rechts; een tik klapt de leider, de sterkte en de volgorde uit.
function VassalLine({ c, limits, traits, open, onToggle, first }) {
  const id = useId();
  const more = [
    [c.leader, traits || null].filter(Boolean).join(' · '),
    c.strength === null ? null : `${V().cols.strength}: ${n(c.strength)}`,
    c.order === null ? null : V().orderN(n(c.order)),
  ].filter(Boolean);
  return (
    <Box sx={{ borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <ButtonBase onClick={onToggle} aria-expanded={open} aria-controls={open ? id : undefined}
        sx={(t) => ({ width: '100%', minHeight: 56, px: 2, py: 1, gap: 1, textAlign: 'left', '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 } })}>
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
          <Typography component="span" variant="caption" color="text.secondary" sx={{ ...NUM, display: 'block' }}>
            {[c.tier === null ? null : T.rel.tier(n(c.tier)), c.merc || c.fiefs === null ? null : fiefText(c.fiefs)].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <RelValue value={c.relation} limits={limits} bar={false} />
        <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
      </ButtonBase>
      {open ? (
        <Box id={id} sx={{ px: 2, pb: 1.5 }}>
          {(more.length ? more : [T.rel.noMore]).map((m) => <Typography key={m} variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{m}</Typography>)}
        </Box>
      ) : null}
    </Box>
  );
}

function VassalRow({ c, limits, traits }) {
  return (
    <TableRow hover>
      <TableCell component="th" scope="row" sx={{ minWidth: 120 }}>
        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{[c.leader, traits].filter(Boolean).join(' · ')}</Typography>
      </TableCell>
      <TableCell align="right" sx={NUM}>{num(c.tier)}</TableCell>
      <TableCell align="right" sx={NUM}>{num(c.fiefs)}</TableCell>
      <TableCell align="right" sx={NUM}>{num(c.strength)}</TableCell>
      <TableCell align="right"><RelValue value={c.relation} limits={limits} /></TableCell>
      <TableCell align="right" sx={NUM}>{num(c.order)}</TableCell>
    </TableRow>
  );
}

function MercHead({ mercs }) {
  return (
    <>
      <Typography variant="overline" component="h3" color="text.secondary" sx={{ display: 'block', lineHeight: 1.6 }}>{V().mercs}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{`${plural(mercs.length, 'clan')}. ${V().mercNote}`}</Typography>
    </>
  );
}

export default function VassalsCard({ v, snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const [sort, setSort] = useState({ col: 'order', dir: 'asc' });
  const [open, setOpen] = useState({});
  const byName = useMemo(() => traitsByName(obj(snap.relations).lords), [snap]);
  const traits = (c) => traitText(byName.get(c.leader), { short: true });
  const limits = v.limits;
  const few = v.vassals.length + v.mercs.length <= 5; // dan staat alles al in beeld
  const click = (col) => setSort((s) => ({ col, dir: s.col === col ? (s.dir === 'asc' ? 'desc' : 'asc') : COLS[col].dir }));
  const tip = (id) => (id === 'you' ? T.politics.tip.you(limits) : V().tip[id]);
  const me = v.me;
  const mine = me ? [me.tier === null ? null : T.rel.tier(n(me.tier)), me.fiefs === null ? null : fiefText(me.fiefs), me.strength === null ? null : T.rel.strengthN(n(me.strength))].filter(Boolean).join(', ') : '';
  const line = (c, i) => <VassalLine key={c.key} c={c} limits={limits} traits={traits(c)} open={Boolean(open[c.key])} onToggle={() => setOpen((o) => ({ ...o, [c.key]: !o[c.key] }))} first={i === 0} />;
  const row = (c) => <VassalRow key={c.key} c={c} limits={limits} traits={traits(c)} />;

  return (
    <SectionCard title={V().heading} subheader={V().sub(v.kingdom, plural(v.vassals.length, 'clan'), v.mercs.length ? V().mercsN(v.mercs.length, n(v.mercs.length)) : null)} noPad titleId="card-vassals" sx={TOUCH}>
      {v.vassals.length ? (
        <Box sx={{ px: 2, pt: 0.5, pb: 2, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
          <Answer q={V().nextQ} {...nextAnswer(v)} />
          <Answer q={V().lowQ} {...lowAnswer(v)} />
        </Box>
      ) : null}
      {phone ? (
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          <ShowAll items={v.vassals} first={5} label={V().heading}>{line}</ShowAll>
          {v.mercs.length ? (
            <Box component="section" aria-label={V().mercs}>
              <Box sx={{ px: 2, pt: 1.5, pb: 0.75, borderTop: 1, borderColor: 'divider' }}><MercHead mercs={v.mercs} /></Box>
              <ShowAll items={v.mercs} label={V().mercs}>{line}</ShowAll>
            </Box>
          ) : null}
        </Box>
      ) : (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table size="small" aria-labelledby="card-vassals" sx={{ ...DENSE, '& tbody:last-of-type tr:last-child > *': { borderBottom: 0 } }}>
            <TableHead>
              <TableRow>
                {KEYS.map((id) => (
                  <TableCell key={id} align={id === 'clan' ? 'left' : 'right'} sortDirection={!few && sort.col === id ? sort.dir : false}>
                    {few ? <HeadTip label={V().cols[id]} tip={tip(id)} /> : (
                      <Tooltip title={tip(id)} placement="top" enterDelay={300} describeChild>
                        <TableSortLabel active={sort.col === id} direction={sort.col === id ? sort.dir : COLS[id].dir} onClick={() => click(id)}>{V().cols[id]}</TableSortLabel>
                      </Tooltip>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              <ShowAll items={sorted(v.vassals, sort)} label={V().heading} colSpan={KEYS.length}>{row}</ShowAll>
            </TableBody>
            {v.mercs.length ? (
              <TableBody>
                <TableRow><TableCell component="th" scope="colgroup" colSpan={KEYS.length} sx={{ '&&': { pt: 2 } }}><MercHead mercs={v.mercs} /></TableCell></TableRow>
                <ShowAll items={sorted(v.mercs, sort)} label={V().mercs} colSpan={KEYS.length}>{row}</ShowAll>
              </TableBody>
            ) : null}
          </Table>
        </TableContainer>
      )}
      <Stack spacing={0.5} sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        {[
          mine ? V().own(mine) : null,
          v.sides ? V().sides(n(limits ? limits.friendAbove : 0), n(limits ? limits.enemyBelow : 0), n(v.sides.loyal), n(v.sides.against)) : null,
          v.vassals.length ? V().note : null,
        ].filter(Boolean).map((l) => <Typography key={l} variant="caption" color="text.secondary" component="p" sx={{ ...NUM, m: 0, maxWidth: '110ch' }}>{l}</Typography>)}
      </Stack>
    </SectionCard>
  );
}
