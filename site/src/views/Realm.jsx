// Tab Realm: advies voor je positie, koninkrijk, beleid met oordeel, besluiten, gevangenen,
// oorlogen, betrekkingen (tabel met filters), notabelen en clans per rijk.
import { useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableSortLabel from '@mui/material/TableSortLabel';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, KV, Lines, Empty, NUM, toneColor } from '../components/bits.jsx';
import { WarnIcon, ExpandIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, has, obj, arr, strs, txt, str, yes, n, signed } from '../format.js';
import { warInfo, playerRole, policyView, influenceInfo, relLimits, standing, advice } from '../model.js';

const mark = (
  <WarnIcon sx={{ fontSize: 18, color: 'warning.main', flexShrink: 0 }} aria-label={T.realm.open} />
);
const ROLE_LABEL = { ruler: T.realm.ruler, vassal: T.realm.vassal, mercenary: T.realm.mercenary, none: null };

export default function Realm() {
  const { snap } = useApp();
  const wi = warInfo(snap);
  const k = wi.kingdom;
  const kname = wi.kname; // tekst of null; een object als naam telt als geen koninkrijk
  const decisions = strs(snap.decisions);
  const prisoners = arr(snap.prisonerHeroes);
  const role = playerRole(snap);
  const strong = (r) => isNum(r.strength) && isNum(k.strength) && r.strength > k.strength * 1.25;
  const rows = (kname ? [{ name: T.realm.you(kname), ruler: k.ruler, fiefs: k.fiefs, strength: k.strength, armies: k.armies, own: true }] : []).concat(wi.mine);
  const tips = advice(snap);
  const rel = obj(snap.relations);
  const world = obj(snap.world);

  return (
    <Stack spacing={2}>
      {tips.length ? <AdviceCard tips={tips} /> : null}

      <Grid container spacing={2} alignItems="flex-start">
        <Grid item xs={12} md={5}>
          <Stack spacing={2}>
            <SectionCard title={kname || T.realm.noKingdom} titleId="card-kingdom"
              subheader={kname ? [ROLE_LABEL[role], str(k.ruler) ? T.realm.ruledBy(k.ruler) : null].filter(Boolean).join(' · ') : null}>
              {kname ? (
                <KV rows={[
                  [T.realm.ruler, txt(k.ruler)],
                  str(k.rulingClan) ? [T.realm.rulingClan, k.rulingClan] : null,
                  [T.realm.clans, n(k.clans)],
                  [T.realm.fiefs, n(k.fiefs)],
                  [T.realm.strength, n(k.strength)],
                  [T.realm.armies, n(k.armies)],
                ]} />
              ) : <Empty>{T.realm.noKingdomText}</Empty>}
            </SectionCard>
            {kname || decisions.length ? (
              <SectionCard title={T.realm.decisions} titleId="card-decisions">
                {has(snap.decisions) ? <Lines items={decisions.map((d, i) => ({ key: i, main: d, icon: mark }))} empty={T.realm.noDecisions} /> : <Empty />}
              </SectionCard>
            ) : null}
            <SectionCard title={T.realm.prisoners} titleId="card-prisoners">
              {has(snap.prisonerHeroes) ? <Lines items={prisoners.map((p, i) => ({ key: i, main: txt(p.name), sub: str(p.faction) }))} empty={T.realm.noPrisoners} /> : <Empty />}
            </SectionCard>
          </Stack>
        </Grid>
        <Grid item xs={12} md={7}>
          <Stack spacing={2}>
            <PoliciesCard snap={snap} kname={kname} />
            <SectionCard title={T.realm.wars} noPad={wi.mine.length > 0} titleId="card-wars">
              {wi.mine.length ? (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>{T.realm.faction}</TableCell>
                        <TableCell align="right">{T.realm.fiefs}</TableCell>
                        <TableCell align="right">{T.realm.armies}</TableCell>
                        <TableCell align="right">{T.realm.strength}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.map((r, i) => (
                        <TableRow key={i} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: r.own ? 500 : 400, overflowWrap: 'anywhere' }}>{txt(r.name)}</Typography>
                            {str(r.ruler) ? <Typography variant="caption" color="text.secondary">{r.ruler}</Typography> : null}
                          </TableCell>
                          <TableCell align="right" sx={NUM}>{n(r.fiefs)}</TableCell>
                          <TableCell align="right" sx={NUM}>{n(r.armies)}</TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="flex-end">
                              {strong(r) ? <WarnIcon sx={{ fontSize: 16, color: 'warning.main' }} aria-label={T.realm.stronger} /> : null}
                              <Typography variant="body2" sx={{ ...NUM, color: toneColor(strong(r) ? 'warn' : null) }}>{n(r.strength)}</Typography>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : <Empty>{kname ? T.realm.atPeace(kname) : T.realm.noWars}</Empty>}
            </SectionCard>
            <SectionCard title={T.realm.warsElsewhere} titleId="card-elsewhere">
              {wi.hasPairs ? <Lines items={wi.others.map((w, i) => ({ key: i, main: `${w.a} – ${w.b}` }))} empty={T.realm.noOtherWars} /> : <Empty />}
            </SectionCard>
          </Stack>
        </Grid>
      </Grid>

      {Array.isArray(rel.lords) ? <RelationsTable snap={snap} /> : <OldRelations snap={snap} />}

      {Array.isArray(rel.notables) || Array.isArray(world.clans) ? (
        <Grid container spacing={2} alignItems="flex-start">
          {Array.isArray(rel.notables) ? <Grid item xs={12} md={5}><NotablesCard notables={arr(rel.notables)} /></Grid> : null}
          {Array.isArray(world.clans) ? <Grid item xs={12} md={Array.isArray(rel.notables) ? 7 : 12}><ClansCard snap={snap} /></Grid> : null}
        </Grid>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------- advies */

function AdviceCard({ tips }) {
  return (
    <SectionCard title={T.advice.heading} subheader={T.advice.sub} titleId="card-advice">
      <Box component="ol" sx={{ m: 0, pl: 0, listStyle: 'none' }}>
        {tips.map((t, i) => (
          <Stack component="li" key={i} direction="row" spacing={1.5} sx={{ py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Typography variant="body2" aria-hidden="true" sx={{ ...NUM, fontWeight: 500, color: 'primary.main', minWidth: 20 }}>{i + 1}.</Typography>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.text}</Typography>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{T.advice.basis(t.basis)}</Typography>
            </Box>
          </Stack>
        ))}
      </Box>
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- beleid */

const scoreColor = (s) => (s > 0 ? 'success' : s < 0 ? 'error' : 'default');

function ScoreChip({ rating }) {
  const label = rating ? T.policy.score[String(rating.score)] || T.policy.score[0] : T.policy.unrated;
  return <Chip size="small" variant="outlined" color={rating ? scoreColor(rating.score) : 'default'} label={label} sx={{ flexShrink: 0 }} />;
}

function PolicyRow({ p, first, right }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const id = useId(); // geen id uit de data in het DOM
  return (
    <Box sx={{ py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Stack direction="row" alignItems="flex-start" spacing={1.5}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
            <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{p.name}</Typography>
            {p.showChip ? <ScoreChip rating={p.rating} /> : null}
          </Stack>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere', mt: 0.25 }}>
            {p.rating ? p.rating.why : p.showChip ? T.policy.unratedWhy : null}
          </Typography>
        </Box>
        {right || null}
      </Stack>
      {p.effects.length ? (
        <>
          <Button size="small" color="inherit" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id}
            endIcon={<ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none', transition: theme.transitions.create('transform') }} />}
            sx={{ mt: 0.5, ml: -1, color: 'text.secondary' }}>
            {open ? T.policy.hideText : T.policy.gameText}
          </Button>
          <Collapse in={open} id={id}>
            <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
              {p.effects.map((e, i) => <Typography component="li" variant="caption" key={i} sx={{ overflowWrap: 'anywhere' }}>{e}</Typography>)}
            </Box>
          </Collapse>
        </>
      ) : null}
    </Box>
  );
}

function PoliciesCard({ snap, kname }) {
  const pv = policyView(snap);
  const policies = strs(snap.policies);
  // Oude mod: alleen namen.
  if (!pv) {
    if (!kname && !policies.length) return null;
    return (
      <SectionCard title={T.realm.policies} subheader={policies.length ? n(policies.length) : null} titleId="card-policies">
        {has(snap.policies) ? <Lines items={policies.map((p, i) => ({ key: i, main: p }))} empty={T.realm.noPolicies} /> : <Empty />}
      </SectionCard>
    );
  }
  const rated = pv.role !== 'none';
  if (!rated && !pv.active.length) return null;
  const voter = pv.role === 'ruler' || pv.role === 'vassal';
  const inf = influenceInfo(snap);
  const costBox = (
    isNum(inf.cost) ? (
      <Box sx={{ textAlign: 'right', flexShrink: 0, maxWidth: '45%' }}>
        <Typography variant="caption" component="div" sx={NUM}>{isNum(inf.have) ? T.policy.cost(n(inf.cost), n(inf.have)) : T.policy.costOnly(n(inf.cost))}</Typography>
        {isNum(inf.have) ? (
          <Typography variant="caption" component="div" sx={{ ...NUM, fontWeight: 500, color: inf.have >= inf.cost ? 'success.main' : 'warning.main' }}>
            {inf.have >= inf.cost ? T.policy.enough : T.policy.short(n(inf.cost - inf.have))}
          </Typography>
        ) : null}
      </Box>
    ) : null
  );
  return (
    <SectionCard title={T.realm.policies} subheader={rated ? T.policy.sub(T.policy.roles[pv.role]) : null} titleId="card-policies">
      {!rated ? <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{T.policy.noRole}</Typography> : null}
      <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.policy.active}</Typography>
      {pv.active.length
        ? pv.active.map((p, i) => <PolicyRow key={p.id || p.name} p={{ ...p, showChip: rated }} first={i === 0} />)
        : <Empty>{T.policy.noActive}</Empty>}
      {rated ? (
        <>
          <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block', mt: 2 }}>{T.policy.worth}</Typography>
          {!voter ? <Empty>{T.policy.mercNote}</Empty> : pv.worth.length
            ? pv.worth.map((p, i) => <PolicyRow key={p.id || p.name} p={{ ...p, showChip: true }} first={i === 0} right={costBox} />)
            : <Empty>{T.policy.worthNone}</Empty>}
        </>
      ) : null}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- betrekkingen */

function OldRelations({ snap }) {
  const rel = obj(snap.relations);
  const relLines = (list, tone) => list.map((r, i) => ({ key: i, main: txt(r.name), sub: str(r.faction), right: isNum(r.value) ? signed(r.value) : '', tone }));
  return (
    <SectionCard title={T.realm.relations} titleId="card-relations">
      {has(snap.relations) ? (
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <Box>
            <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.realm.friends}</Typography>
            <Lines items={relLines(arr(rel.friends).slice(0, 10), 'up')} empty={T.none} />
          </Box>
          <Box>
            <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.realm.enemies}</Typography>
            <Lines items={relLines(arr(rel.enemies).slice(0, 10), 'down')} empty={T.none} />
          </Box>
        </Box>
      ) : <Empty />}
    </SectionCard>
  );
}

// Kleur van een relatie: met drempels vriend/vijand, zonder drempels alleen het teken voor de balk.
const relTone = (v, limits) => {
  const st = standing(v, limits);
  return st === 'friend' ? 'up' : st === 'enemy' ? 'down' : null;
};

// Balkje van -100 tot +100 met het midden als nul.
function RelBar({ value, tone }) {
  if (!isNum(value)) return null;
  const v = Math.max(-100, Math.min(100, value));
  const color = tone === 'up' ? 'success.main' : tone === 'down' ? 'error.main' : 'text.secondary';
  return (
    <Box aria-hidden="true" sx={{ position: 'relative', width: 64, height: 6, borderRadius: 3, bgcolor: 'action.hover', flexShrink: 0 }}>
      <Box sx={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: '1px', bgcolor: 'divider' }} />
      <Box sx={{ position: 'absolute', top: 0, bottom: 0, borderRadius: 3, bgcolor: color, left: v < 0 ? `${50 + v / 2}%` : '50%', width: `${Math.abs(v) / 2}%` }} />
    </Box>
  );
}

function RelValue({ value, limits }) {
  const tone = relTone(value, limits);
  return (
    <Stack direction="row" alignItems="center" spacing={1} justifyContent="flex-end">
      <RelBar value={value} tone={tone ?? (isNum(value) && value > 0 ? 'up' : isNum(value) && value < 0 ? 'down' : null)} />
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, minWidth: 32, textAlign: 'right', color: toneColor(tone) }} aria-label={isNum(value) ? T.rel.relationAria(signed(value)) : undefined}>
        {isNum(value) ? signed(value) : T.dash}
      </Typography>
    </Stack>
  );
}

// Sleutel voor het rijkfilter; '-' voor heren zonder rijk (een lege waarde toont MUI Select niet).
const kingdomKey = (x) => str(x.kingdomId) || str(x.kingdom) || '-';

// Kolommen: hoe ze sorteren. Ontbrekende waarden staan altijd onderaan.
const COLS = [
  { id: 'name', label: T.rel.name, get: (x) => str(x.name) },
  { id: 'clan', label: T.rel.clan, get: (x) => str(x.clan) },
  { id: 'kingdom', label: T.rel.kingdom, get: (x) => str(x.kingdom) },
  { id: 'relation', label: T.rel.relation, get: (x) => (isNum(x.relation) ? x.relation : null), num: true },
  { id: 'leader', label: T.rel.leader, get: (x) => (yes(x.isRuler) ? 2 : yes(x.isClanLeader) ? 1 : 0), num: true },
  { id: 'war', label: T.rel.atWar, get: (x) => (yes(x.atWarWithYou) ? 1 : 0), num: true },
  { id: 'opinion', label: T.rel.opinion, get: (x) => (isNum(x.relationWithRuler) ? x.relationWithRuler : null), num: true },
];

function sortRows(rows, col, dir) {
  const c = COLS.find((x) => x.id === col) || COLS[3];
  const sign = dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const va = c.get(a);
    const vb = c.get(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return sign * (c.num ? va - vb : String(va).localeCompare(String(vb)));
  });
}

function Toggle({ on, onClick, label }) {
  return <Chip label={label} onClick={onClick} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} />;
}

function RelationsTable({ snap }) {
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const rel = obj(snap.relations);
  const limits = relLimits(snap);
  const lords = useMemo(() => arr(rel.lords).filter((x) => str(x.name)), [rel.lords]);
  const [q, setQ] = useState('');
  const [kingdom, setKingdom] = useState('*'); // '*' = alle rijken; ids zijn kleine letters, cijfers en _
  const [stand, setStand] = useState('all');
  const [leaders, setLeaders] = useState(false);
  const [war, setWar] = useState(false);
  const [sort, setSort] = useState({ col: 'relation', dir: 'desc' });

  const kingdoms = useMemo(() => {
    const m = new Map();
    lords.forEach((x) => { const key = kingdomKey(x); if (!m.has(key)) m.set(key, str(x.kingdom) || T.rel.noKingdom); });
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [lords]);

  const needle = q.trim().toLowerCase();
  const shown = sortRows(lords.filter((x) => {
    if (needle && !`${x.name} ${str(x.clan) || ''}`.toLowerCase().includes(needle)) return false;
    if (kingdom !== '*' && kingdomKey(x) !== kingdom) return false;
    if (limits && stand !== 'all' && standing(x.relation, limits) !== stand) return false;
    if (leaders && !yes(x.isClanLeader)) return false;
    if (war && !yes(x.atWarWithYou)) return false;
    return true;
  }), sort.col, sort.dir);

  const cnt = obj(rel.counts);
  const counts = isNum(cnt.friends) && isNum(cnt.neutral) && isNum(cnt.enemies) ? T.rel.counts(n(cnt.friends), n(cnt.neutral), n(cnt.enemies)) : null;
  const clickSort = (col) => setSort((s) => ({ col, dir: s.col === col ? (s.dir === 'asc' ? 'desc' : 'asc') : COLS.find((c) => c.id === col).num ? 'desc' : 'asc' }));

  const flags = (x) => [isNum(x.clanTier) ? T.rel.tier(n(x.clanTier)) : null, yes(x.isMercenary) ? T.rel.mercenary : null, yes(x.isPrisoner) ? T.rel.prisoner : null].filter(Boolean).join(' · ');

  return (
    <SectionCard title={T.realm.relations} subheader={counts} noPad titleId="card-relations">
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pb: 1.5, pt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.rel.search}
          inputProps={{ 'aria-label': T.rel.search, maxLength: 60 }} sx={{ minWidth: 200, flex: { xs: '1 1 100%', sm: '0 1 240px' } }} />
        <TextField select size="small" label={T.rel.kingdom} value={kingdom} onChange={(e) => setKingdom(e.target.value)} sx={{ minWidth: 170 }}>
          <MenuItem value="*">{T.rel.allKingdoms}</MenuItem>
          {kingdoms.map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
        </TextField>
        {limits ? (
          <TextField select size="small" label={T.rel.standing} value={stand} onChange={(e) => setStand(e.target.value)} sx={{ minWidth: 130 }}>
            <MenuItem value="all">{T.rel.all}</MenuItem>
            <MenuItem value="friend">{T.rel.friend}</MenuItem>
            <MenuItem value="neutral">{T.rel.neutral}</MenuItem>
            <MenuItem value="enemy">{T.rel.enemy}</MenuItem>
          </TextField>
        ) : null}
        <Toggle on={leaders} onClick={() => setLeaders((v) => !v)} label={T.rel.leadersOnly} />
        <Toggle on={war} onClick={() => setWar((v) => !v)} label={T.rel.atWarOnly} />
        <Typography variant="caption" color="text.secondary" role="status" sx={{ ...NUM, ml: { sm: 'auto' } }}>{T.rel.sub(n(shown.length), n(lords.length))}</Typography>
      </Stack>

      {!shown.length ? <Box sx={{ px: 2, pb: 2 }}><Empty>{T.rel.noMatch}</Empty></Box> : narrow ? (
        <Box sx={{ maxHeight: '70vh', overflowY: 'auto', borderTop: 1, borderColor: 'divider' }}>
          {shown.map((x, i) => (
            <Box key={i} sx={{ px: 2, py: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
                    {[str(x.clan), str(x.kingdom) || T.rel.noKingdom].filter(Boolean).join(' · ')}
                  </Typography>
                </Box>
                <RelValue value={x.relation} limits={limits} />
              </Stack>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5, ...NUM }}>
                {[yes(x.isRuler) ? T.rel.ruler : yes(x.isClanLeader) ? T.rel.leader : null, flags(x) || null,
                  isNum(x.relationWithRuler) ? T.rel.opinionShort(signed(x.relationWithRuler)) : null].filter(Boolean).join(' · ')}
                {yes(x.atWarWithYou) ? <Box component="span" sx={{ color: 'error.main', fontWeight: 500 }}>{' · ' + T.rel.atWar}</Box> : null}
              </Typography>
            </Box>
          ))}
        </Box>
      ) : (
        <TableContainer sx={{ maxHeight: '70vh' }}>
          <Table stickyHeader size="small" aria-labelledby="card-relations" sx={{ '& th': { bgcolor: 'background.paper' } }}>
            <TableHead>
              <TableRow>
                {COLS.map((c) => (
                  <TableCell key={c.id} align={c.num ? 'right' : 'left'} sortDirection={sort.col === c.id ? sort.dir : false}>
                    <TableSortLabel active={sort.col === c.id} direction={sort.col === c.id ? sort.dir : c.num ? 'desc' : 'asc'} onClick={() => clickSort(c.id)}>
                      {c.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {shown.map((x, i) => (
                <TableRow key={i} hover>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}</Typography>
                    {flags(x) ? <Typography variant="caption" color="text.secondary" component="div">{flags(x)}</Typography> : null}
                  </TableCell>
                  <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(x.clan)}</Typography></TableCell>
                  <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(x.kingdom, T.rel.noKingdom)}</Typography></TableCell>
                  <TableCell align="right"><RelValue value={x.relation} limits={limits} /></TableCell>
                  <TableCell align="right"><Typography variant="body2">{yes(x.isRuler) ? T.rel.ruler : yes(x.isClanLeader) ? T.rel.yes : T.dash}</Typography></TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" sx={{ color: yes(x.atWarWithYou) ? 'error.main' : 'text.secondary', fontWeight: yes(x.atWarWithYou) ? 500 : 400 }}>
                      {yes(x.atWarWithYou) ? T.rel.yes : T.dash}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" sx={{ ...NUM, color: isNum(x.relationWithRuler) && x.relationWithRuler < 0 ? 'warning.main' : 'text.primary' }}>
                      {isNum(x.relationWithRuler) ? signed(x.relationWithRuler) : T.dash}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- notabelen */

// Occupation komt als enumnaam (GangLeader, RuralNotable); met spaties is hij leesbaar.
const words = (v) => (str(v) ? v.replace(/([a-z])([A-Z])/g, '$1 $2') : null);

function NotablesCard({ notables }) {
  const list = notables.filter((x) => str(x.name)).slice().sort((a, b) =>
    String(a.settlement || '').localeCompare(String(b.settlement || '')) || (isNum(b.power) ? b.power : 0) - (isNum(a.power) ? a.power : 0));
  return (
    <SectionCard title={T.rel.notables} subheader={T.rel.notablesSub} noPad titleId="card-notables">
      <Box sx={{ px: 2, pb: 1, maxHeight: '70vh', overflowY: 'auto' }}>
        <Lines empty={T.rel.noNotables} items={list.map((x, i) => ({
          key: i, main: x.name,
          sub: [str(x.settlement), words(x.occupation)].filter(Boolean).join(' · ') || null,
          right: isNum(x.relation) ? signed(x.relation) : T.dash,
          tone: isNum(x.relation) ? (x.relation > 0 ? 'up' : x.relation < 0 ? 'down' : null) : null,
          rightSub: isNum(x.power) ? `${T.rel.power} ${n(x.power)}` : null,
        }))} />
      </Box>
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- clans per rijk */

function ClansCard({ snap }) {
  const world = obj(snap.world);
  const myKid = str(obj(snap.clan).kingdomId);
  const kingdoms = arr(world.kingdoms);
  const groups = new Map();
  arr(world.clans).filter((x) => str(x.name)).forEach((c) => {
    const key = str(c.kingdomId) || '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  });
  const kOf = (key) => kingdoms.find((k) => k.id === key) || {};
  const order = [...groups.keys()].sort((a, b) => {
    if (a === b) return 0;
    if (a === '') return 1;
    if (b === '') return -1;
    if (a === myKid) return -1;
    if (b === myKid) return 1;
    return (isNum(kOf(b).strength) ? kOf(b).strength : 0) - (isNum(kOf(a).strength) ? kOf(a).strength : 0);
  });

  return (
    <SectionCard title={T.rel.clansByKingdom} subheader={T.rel.clansSub} noPad titleId="card-clans">
      <Box sx={{ maxHeight: '70vh', overflowY: 'auto', pb: 1 }}>
        {order.map((key) => {
          const k = kOf(key);
          const head = key === '' ? T.rel.withoutKingdom : txt(k.name, key);
          const meta = key !== '' && (isNum(k.clans) || isNum(k.fiefs)) ? T.rel.kingdomLine(n(k.clans), n(k.fiefs), n(k.strength)) : null;
          return (
            <Box key={key || '-'} component="section" aria-label={head}>
              <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
                <Typography variant="overline" component="h3" color={key && key === myKid ? 'primary.main' : 'text.secondary'} sx={{ display: 'block', lineHeight: 1.6 }}>{head}</Typography>
                {meta || str(k.rulerName) ? (
                  <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{[str(k.rulerName), meta].filter(Boolean).join(' · ')}</Typography>
                ) : null}
              </Box>
              {groups.get(key).map((c, i) => {
                const me = yes(c.isPlayer);
                return (
                  <Stack key={i} direction="row" alignItems="center" spacing={1.5}
                    sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', bgcolor: me ? 'tint.bg' : 'transparent' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: me ? 600 : 500, overflowWrap: 'anywhere', color: me ? 'tint.on' : 'text.primary' }}>
                        {c.name}{me ? ` (${T.rel.you})` : ''}
                      </Typography>
                      <Typography variant="caption" color={me ? 'tint.on' : 'text.secondary'} component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
                        {[str(c.leader), isNum(c.tier) ? T.rel.tier(n(c.tier)) : null, isNum(c.fiefs) ? T.rel.fiefsN(n(c.fiefs)) : null,
                          isNum(c.strength) ? T.rel.strengthN(n(c.strength)) : null, yes(c.isMercenary) ? T.rel.mercenary : null].filter(Boolean).join(' · ')}
                      </Typography>
                    </Box>
                    {!me ? (
                      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(isNum(c.leaderRelation) ? (c.leaderRelation > 0 ? 'up' : c.leaderRelation < 0 ? 'down' : null) : null) }}>
                          {T.rel.leaderRel} {isNum(c.leaderRelation) ? signed(c.leaderRelation) : T.dash}
                        </Typography>
                        {isNum(c.leaderRelationWithRuler) ? (
                          <Typography variant="caption" component="div" sx={{ ...NUM, color: c.leaderRelationWithRuler < 0 ? 'warning.main' : 'text.secondary' }}>
                            {T.rel.leaderRuler} {signed(c.leaderRelationWithRuler)}
                          </Typography>
                        ) : null}
                      </Box>
                    ) : null}
                  </Stack>
                );
              })}
            </Box>
          );
        })}
      </Box>
    </SectionCard>
  );
}
