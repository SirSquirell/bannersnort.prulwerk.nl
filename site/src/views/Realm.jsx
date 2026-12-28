// Tab Realm in vijf onderdelen: Overview, War, Clans, People en Policies (zie Sections.jsx).
import { memo, useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Drawer from '@mui/material/Drawer';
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
import LinearProgress from '@mui/material/LinearProgress';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, KV, Line, Lines, Empty, NUM, DENSE, toneColor, SmallButton, TOUCH, HeadTip, SR_ONLY, WIDE_UP, COLUMNS, SIDE, displaySx } from '../components/bits.jsx';
import { AdviceCard } from '../components/Advice.jsx';
import CopyDialog, { copyText } from '../components/CopyDialog.jsx';
import { WarnIcon, ExpandIcon, CopyIcon, DoneIcon, ReverseIcon, FilterIcon, CloseIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, has, obj, arr, strs, txt, str, yes, n, signed, plural, words, pct } from '../format.js';
import { warInfo, warStatusView, playerRole, policyView, influenceInfo, relLimits, standing, advice } from '../model.js';
import { RecruitCell } from '../components/Recruits.jsx';
import CaptivesCard from '../components/Captives.jsx';
import MarriageCard from '../components/Marriage.jsx';
import IssuesCard from '../components/Issues.jsx';
import { lordsMarkdown } from '../tables.js';
import { kingdomPolitics } from '../politics.js';
import { recruitTargets, whereText, leaderOf } from '../recruit.js';
import { recruitTour } from '../tour.js';
import { where } from '../route.js';
import { warTargets } from '../wartargets.js';
import RecruitTour from '../components/RecruitTour.jsx';
import WarTargets from '../components/WarTargets.jsx';
import { WarMapCard } from '../components/PlaceMap.jsx';
import { warMap } from '../places.js';
import { traitText, traitList, traitsByName } from '../traits.js';
import { issuesView, captivesView } from '../extras.js';
import { REALM_PARTS } from '../parts.js';
import Sections from '../components/Sections.jsx';
import ShowAll from '../components/ShowAll.jsx';

const mark = (
  <WarnIcon sx={{ fontSize: 18, color: 'warning.main', flexShrink: 0 }} aria-label={T.realm.open} />
);
const ROLE_LABEL = { ruler: T.realm.ruler, vassal: T.realm.vassal, mercenary: T.realm.mercenary, none: null };

// Vijf onderdelen, steeds één in beeld (22 december: alles onder elkaar was bijna twintig schermen).
// Een onderdeel waar deze speler niets te zien heeft (geen rijk, oude mod) staat niet in de schakelaar.
export default function Realm({ mobile }) {
  const { snap } = useApp();
  const P = T.realm.parts;
  const part = (key, content) => (REALM_PARTS[key](snap) ? { key, label: P[key], content } : null);
  return (
    <Sections id="realm" label={P.label} sections={[
      part('overview', <OverviewPart snap={snap} mobile={mobile} />),
      part('war', <WarPart snap={snap} />),
      part('clans', <ClansPart snap={snap} />),
      part('people', <PeoplePart snap={snap} rel={obj(snap.relations)} />),
      part('policies', <PoliciesCard snap={snap} />),
    ]} />
  );
}

// Overview: links wat je moet lezen en vergelijken, in de zijkolom (COLUMNS) naam en waarde. De volgorde in de
// code is die op de telefoon; in de zijkolom staat het koninkrijk bovenaan (niets daarin is met het toetsenbord te kiezen).
function OverviewPart({ snap, mobile }) {
  const wi = warInfo(snap);
  const k = wi.kingdom;
  const kname = wi.kname; // tekst of null; een object als naam telt als geen koninkrijk
  const decisions = strs(snap.decisions);
  const role = playerRole(snap);
  const tips = advice(snap);
  return (
    <Box sx={COLUMNS}>
      <Stack spacing={2}>
        {tips.length ? <AdviceCard tips={tips} mobile={mobile} /> : null}
        <WarsCard snap={snap} />
      </Stack>
      <Box sx={SIDE}>
        {decisions.length ? (
          <SectionCard title={T.realm.decisions} titleId="card-decisions" sx={{ [WIDE_UP]: { order: 1 } }}>
            <Lines items={decisions.map((d, i) => ({ key: i, main: d, icon: mark }))} />
          </SectionCard>
        ) : null}
        <SectionCard title={kname || T.realm.noKingdom} titleId="card-kingdom"
          subheader={kname ? [ROLE_LABEL[role], str(k.ruler) ? T.realm.ruledBy(k.ruler) : null].filter(Boolean).join(' · ') : null}>
          {kname ? (
            <KV rows={[
              str(k.rulingClan) ? [T.realm.rulingClan, k.rulingClan] : null,
              [T.realm.clans, n(k.clans)],
              [T.realm.fiefs, n(k.fiefs)],
              [T.realm.strength, n(k.strength)],
              [T.realm.armies, n(k.armies)],
            ]} />
          ) : <Empty>{T.realm.noKingdomText}</Empty>}
        </SectionCard>
        <TributeCard snap={snap} />
      </Box>
    </Box>
  );
}

// Je rijk naast zijn vijanden, met een balk om de sterkte te vergelijken.
function WarsCard({ snap }) {
  const { kingdom: k, kname, mine } = warInfo(snap);
  const strong = (r) => isNum(r.strength) && isNum(k.strength) && r.strength > k.strength * 1.25;
  const rows = (kname ? [{ name: T.realm.you(kname), ruler: k.ruler, fiefs: k.fiefs, strength: k.strength, armies: k.armies, own: true }] : []).concat(mine);
  const top = Math.max(1, ...rows.map((r) => r.strength).filter(isNum));
  if (!mine.length) return <SectionCard title={T.realm.wars} titleId="card-wars"><Empty>{kname ? T.realm.atPeace(kname) : T.realm.noWars}</Empty></SectionCard>;
  return (
    <SectionCard title={T.realm.wars} noPad titleId="card-wars">
      <TableContainer>
        <Table size="small" aria-labelledby="card-wars" sx={DENSE}>
          <TableHead>
            <TableRow>
              <TableCell>{T.realm.faction}</TableCell>
              <TableCell sx={{ width: { xs: '30%', md: '45%' } }}>{T.realm.strength}</TableCell>
              <TableCell align="right">{T.realm.fiefs}</TableCell>
              <TableCell align="right">{T.realm.armies}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i} hover>
                <TableCell component="th" scope="row">
                  <Typography variant="body2" sx={{ fontWeight: r.own ? 600 : 400, overflowWrap: 'anywhere' }}>{txt(r.name)}</Typography>
                  {str(r.ruler) ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{r.ruler}</Typography> : null}
                </TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                    <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(strong(r) ? 'warn' : null) }}>{n(r.strength)}</Typography>
                    {strong(r) ? <WarnIcon sx={{ fontSize: 16, color: 'warning.main' }} titleAccess={T.realm.stronger} /> : null}
                  </Stack>
                  {isNum(r.strength) ? <LinearProgress variant="determinate" value={pct((r.strength / top) * 100)} color={strong(r) ? 'warning' : 'primary'} aria-hidden="true" /> : null}
                </TableCell>
                <TableCell align="right" sx={NUM}>{n(r.fiefs)}</TableCell>
                <TableCell align="right" sx={NUM}>{n(r.armies)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>
  );
}

// Lopende tribute per rijk, in oorlog of vrede: wat binnenkomt (plus) en wat je rijk betaalt (min).
function TributeCard({ snap }) {
  const v = warStatusView(snap);
  const rows = v ? [...v.wars, ...v.peaces].map((w) => ({ w, net: (w.theyPay || 0) - (w.wePay || 0) })).filter((r) => r.net) : [];
  if (!rows.length) return null;
  const total = rows.reduce((t, r) => t + r.net, 0);
  return (
    <SectionCard title={T.realm.tribute} subheader={T.realm.tributeTotal(signed(total))} titleId="card-tribute" sx={{ [WIDE_UP]: { order: 2 } }}>
      <Lines items={rows.map(({ w, net }, i) => ({
        key: i, main: w.name, sub: w.daysLeft === null ? null : T.war.daysLeft(plural(w.daysLeft, 'day')),
        right: signed(net), rightSub: T.realm.perDay, tone: net > 0 ? 'up' : 'down',
      }))} />
    </SectionCard>
  );
}

// useFlexGap in elk onderdeel: zonder zet Stack de marge van elk kind op 0, ook de negatieve marge van
// Grid, en schuift het raster 16 pixels naar rechts. Twee kolommen pas vanaf lg (1200 breed): daaronder
// staat links de navigatie en blijft er maar 650-940 pixels over.
// Wat leeg is (niemand gevangen, geen andere oorlogen), staat er niet.
function WarPart({ snap }) {
  const v = warStatusView(snap) || { wars: [], peaces: [] };
  const { others } = warInfo(snap);
  const prisoners = arr(snap.prisonerHeroes);
  const captives = captivesView(snap);
  const map = useMemo(() => warMap(snap), [snap]);
  const main = v.wars.length > 0 || Boolean(map) || Boolean(warTargets(snap));
  const side = v.peaces.length > 0 || others.length > 0 || prisoners.length > 0 || Boolean(captives && captives.total);
  return (
    <Box sx={main && side ? COLUMNS : undefined}>
      {main ? (
        <Stack spacing={2}>
          {v.wars.length ? <WarStatusCard wars={v.wars} /> : null}
          {map ? <WarMapCard map={map} here={where(obj(snap.party))} /> : null}
          <WarTargets snap={snap} />
        </Stack>
      ) : null}
      {side ? (
        <Box sx={SIDE}>
          {v.peaces.length ? <PeacesCard peaces={v.peaces} /> : null}
          {others.length ? (
            <SectionCard title={T.realm.warsElsewhere} titleId="card-elsewhere">
              <ShowAll items={others} label={T.realm.warsElsewhere} px={0}>{(w, i) => <Line key={i} main={`${w.a} – ${w.b}`} first={i === 0} />}</ShowAll>
            </SectionCard>
          ) : null}
          {prisoners.length ? (
            <SectionCard title={T.realm.prisoners} titleId="card-prisoners">
              <Lines items={prisoners.map((p, i) => ({ key: i, main: txt(p.name), sub: str(p.faction), right: isNum(p.ransom) && p.ransom > 0 ? n(p.ransom) : null, rightSub: isNum(p.ransom) && p.ransom > 0 ? T.realm.ransomLabel : null }))} />
            </SectionCard>
          ) : null}
          <CaptivesCard />
        </Box>
      ) : null}
    </Box>
  );
}

// Voor een vorst begint dit met waar je heen moet (de tour), dan de clans; op een breed scherm staat de tour ernaast in
// de zijkolom. In de tour is niets met het toetsenbord te kiezen, dus de volgorde van de code klopt ook daar. Daaronder
// Kingdom politics naast de clans per rijk, vanaf lg.
function ClansPart({ snap }) {
  const tour = useMemo(() => recruitTour(snap), [snap]);
  const politics = useMemo(() => Boolean(kingdomPolitics(snap)), [snap]);
  return (
    <Stack spacing={2} useFlexGap>
      <Box sx={tour ? { ...COLUMNS, alignItems: 'start' } : undefined}>
        {tour ? <Box sx={{ [WIDE_UP]: { gridColumn: 2, gridRow: 1 } }}><RecruitTour t={tour} snap={snap} /></Box> : null}
        <Box sx={{ minWidth: 0 }}><RecruitCard snap={snap} /></Box>
      </Box>
      <Grid container spacing={2} alignItems="flex-start">
        {politics ? <Grid item xs={12} lg={7}><PoliticsCard snap={snap} /></Grid> : null}
        <Grid item xs={12} lg={politics ? 5 : 12}><ClansCard snap={snap} /></Grid>
      </Grid>
    </Stack>
  );
}

function PeoplePart({ snap, rel }) {
  const notables = Array.isArray(rel.notables);
  const issues = Boolean(issuesView(snap));
  return (
    <Stack spacing={2} useFlexGap>
      {Array.isArray(rel.lords) ? <RelationsTable snap={snap} /> : <OldRelations snap={snap} />}
      <MarriageCard />
      {notables || issues ? (
        <Grid container spacing={2} alignItems="flex-start">
          {notables ? <Grid item xs={12} lg={issues ? 5 : 12}><NotablesCard notables={arr(rel.notables)} /></Grid> : null}
          {issues ? <Grid item xs={12} lg={notables ? 7 : 12}><IssuesCard /></Grid> : null}
        </Grid>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------- oorlogsstand */

// Twee kanten als "jij / zij"; een streepje als beide onbekend zijn.
const sides = (p) => (p[0] === null && p[1] === null ? T.dash : `${n(p[0])} / ${n(p[1])}`);

// Tribute van één oorlog of vrede: wat zij betalen (groen) en wat jij betaalt (rood), met de resterende dagen.
function TributeCell({ w }) {
  if (!w.theyPay && !w.wePay) return <Typography variant="body2" color="text.secondary">{T.dash}</Typography>;
  return (
    <Box>
      {w.theyPay ? <Typography variant="body2" sx={{ ...NUM, color: 'success.main' }}>{T.war.theyPay(n(w.theyPay))}</Typography> : null}
      {w.wePay ? <Typography variant="body2" sx={{ ...NUM, color: 'error.main' }}>{T.war.wePay(n(w.wePay))}</Typography> : null}
      {w.daysLeft !== null ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{T.war.daysLeft(plural(w.daysLeft, 'day'))}</Typography> : null}
    </Box>
  );
}

// Telefoon: één regel van een oorlog, met jouw kant en hun kant.
function SidesRow({ label, p }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2} sx={{ py: 0.5 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, whiteSpace: 'nowrap' }}>{sides(p)}</Typography>
    </Stack>
  );
}

// Per oorlog de duur, de verliezen (jij / zij), belegeringen en tribute.
function WarStatusCard({ wars }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const W = T.war;
  const tribute = wars.some((w) => w.theyPay || w.wePay);
  const days = (w) => (w.days === null ? T.dash : plural(w.days, 'day'));
  if (phone) {
    return (
      <SectionCard title={W.heading} subheader={W.subSides} noPad titleId="card-war-status">
        <ShowAll items={wars} label={W.heading}>{(w, i) => (
          <Box key={i} sx={{ px: 2, py: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2} sx={{ mb: 0.5 }}>
              <Typography variant="body1" component="h3" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{w.name}</Typography>
              <Typography variant="body2" sx={{ ...NUM, flexShrink: 0 }}>{days(w)}</Typography>
            </Stack>
            <SidesRow label={W.losses} p={w.losses} />
            <SidesRow label={W.ships} p={w.ships} />
            <SidesRow label={W.sieges} p={w.sieges} />
            {w.townSieges[0] || w.townSieges[1] ? <SidesRow label={W.townSieges} p={w.townSieges} /> : null}
            {w.theyPay || w.wePay ? <Box sx={{ mt: 0.5 }}><TributeCell w={w} /></Box> : null}
          </Box>
        )}</ShowAll>
      </SectionCard>
    );
  }
  const cols = [['losses', W.losses], ['ships', W.ships], ['sieges', W.sieges], ['townSieges', W.townSieges]];
  return (
    <SectionCard title={W.heading} subheader={W.subSides} noPad titleId="card-war-status">
      <TableContainer>
        <Table size="small" aria-labelledby="card-war-status" sx={DENSE}>
          <TableHead>
            <TableRow>
              <TableCell>{W.enemy}</TableCell>
              <TableCell align="right">{W.days}</TableCell>
              {cols.map(([key, label]) => <TableCell key={key} align="right">{label}</TableCell>)}
              {tribute ? <TableCell>{W.tribute}</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>
            {wars.map((w, i) => (
              <TableRow key={i} hover>
                <TableCell component="th" scope="row"><Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{w.name}</Typography></TableCell>
                <TableCell align="right" sx={{ ...NUM, whiteSpace: 'nowrap' }}>{days(w)}</TableCell>
                {cols.map(([key]) => <TableCell key={key} align="right" sx={{ ...NUM, whiteSpace: 'nowrap' }}>{sides(w[key])}</TableCell>)}
                {tribute ? <TableCell><TributeCell w={w} /></TableCell> : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>
  );
}

// Vredes met lopende tribute: wat er per dag binnenkomt (plus) of weggaat (min), en hoe lang nog.
function PeacesCard({ peaces }) {
  return (
    <SectionCard title={T.war.peaceHeading} titleId="card-peaces">
      <Lines items={peaces.map((w, i) => {
        const net = (w.theyPay || 0) - (w.wePay || 0);
        return {
          key: i, main: w.name, right: signed(net), rightSub: T.realm.perDay, tone: net > 0 ? 'up' : net < 0 ? 'down' : null,
          sub: [w.daysLeft === null ? null : T.war.daysLeft(plural(w.daysLeft, 'day')), w.peaceDays === null ? null : T.war.peaceFor(plural(w.peaceDays, 'day'))].filter(Boolean).join(' · ') || null,
        };
      })} />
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
            endIcon={<ExpandIcon sx={{ transform: open ? 'rotate(180deg)' : 'none' }} />}
            sx={{ mt: 0.5, ml: -1, color: 'text.secondary', '@media (pointer: coarse)': { minHeight: 44 } }}>
            {open ? T.policy.hideText : T.policy.gameText}
          </Button>
          <Collapse in={open} id={id} timeout={0}>
            <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
              {p.effects.map((e, i) => <Typography component="li" variant="caption" key={i} sx={{ overflowWrap: 'anywhere' }}>{e}</Typography>)}
            </Box>
          </Collapse>
        </>
      ) : null}
    </Box>
  );
}

// Of er iets over beleid te tonen is: met oordeel (policyInfo), of van een oude mod alleen de namen.
// Wat geldt en wat de site aanraadt (policyView), vanaf lg naast elkaar en elk met de eerste acht.
function PoliciesCard({ snap }) {
  const pv = policyView(snap);
  const policies = strs(snap.policies);
  // Oude mod: alleen namen.
  if (!pv) {
    return (
      <SectionCard title={T.realm.policies} subheader={policies.length ? n(policies.length) : null} titleId="card-policies">
        <Lines items={policies.map((p, i) => ({ key: i, main: p }))} empty={T.realm.noPolicies} />
      </SectionCard>
    );
  }
  const rated = pv.role !== 'none';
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
      <Box sx={{ display: 'grid', columnGap: 4, rowGap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: rated ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' } }}>
        <Box>
          <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.policy.active}</Typography>
          {pv.active.length ? (
            <ShowAll items={pv.active} label={T.policy.active} px={0}>
              {(p, i) => <PolicyRow key={p.id || p.name} p={{ ...p, showChip: rated }} first={i === 0} />}
            </ShowAll>
          ) : <Empty>{T.policy.noActive}</Empty>}
        </Box>
        {rated ? (
          <Box>
            <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.policy.worth}</Typography>
            {!voter ? <Empty>{T.policy.mercNote}</Empty> : pv.worth.length ? (
              <ShowAll items={pv.worth} label={T.policy.worth} px={0}>
                {(p, i) => <PolicyRow key={p.id || p.name} p={{ ...p, showChip: true }} first={i === 0} right={costBox} />}
              </ShowAll>
            ) : <Empty>{T.policy.worthNone}</Empty>}
          </Box>
        ) : null}
      </Box>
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

// Balkje van -100 tot +100 met het midden als nul. Pas vanaf md: daaronder kost het te veel breedte.
function RelBar({ value, tone }) {
  if (!isNum(value)) return null;
  const v = Math.max(-100, Math.min(100, value));
  const color = tone === 'up' ? 'success.main' : tone === 'down' ? 'error.main' : 'text.secondary';
  return (
    <Box aria-hidden="true" sx={{ position: 'relative', width: 64, height: 6, borderRadius: 3, bgcolor: 'action.hover', flexShrink: 0, display: { xs: 'none', md: 'block' } }}>
      <Box sx={{ position: 'absolute', left: '50%', top: -2, bottom: -2, width: '1px', bgcolor: 'divider' }} />
      <Box sx={{ position: 'absolute', top: 0, bottom: 0, borderRadius: 3, bgcolor: color, left: v < 0 ? `${50 + v / 2}%` : '50%', width: `${Math.abs(v) / 2}%` }} />
    </Box>
  );
}

function RelValue({ value, limits, bar = true }) {
  const tone = relTone(value, limits);
  return (
    <Stack direction="row" alignItems="center" spacing={1} justifyContent="flex-end">
      {bar ? <RelBar value={value} tone={tone ?? (isNum(value) && value > 0 ? 'up' : isNum(value) && value < 0 ? 'down' : null)} /> : null}
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, minWidth: 32, textAlign: 'right', color: toneColor(tone) }} aria-label={isNum(value) ? T.rel.relationAria(signed(value)) : undefined}>
        {isNum(value) ? signed(value) : T.dash}
      </Typography>
    </Stack>
  );
}

// Sleutel voor het rijkfilter; '-' voor heren zonder rijk (een lege waarde toont MUI Select niet).
const kingdomKey = (x) => str(x.kingdomId) || str(x.kingdom) || '-';

// Kolommen: kop, uitleg (tooltip) en hoe ze sorteren. Ontbrekende waarden staan altijd onderaan.
// short is de kop in de tabel, label de volledige naam (sorteerkeuze op de telefoon).
const COLS = {
  name: { label: T.rel.name, tip: () => T.rel.tip.name, get: (x) => str(x.name) },
  // Leeftijd (sinds mod a0.5.0, optioneel): alleen een kolom als minstens één heer hem heeft.
  age: { label: T.rel.age, tip: () => T.rel.tip.age, get: (x) => (isNum(x.age) ? x.age : null), num: true },
  clan: { label: T.rel.clan, tip: () => T.rel.tip.clan, get: (x) => str(x.clan) },
  kingdom: { label: T.rel.kingdom, tip: () => T.rel.tip.kingdom, get: (x) => str(x.kingdom) },
  // Laatst gezien (settlement, mod 0.6.0, optioneel): alleen een kolom als minstens één heer een plek heeft.
  seen: { label: T.rel.seen, tip: () => T.rel.tip.seen, get: (x) => str(x.settlement) },
  relation: { label: T.rel.relation, tip: (limits) => T.rel.tip.relation(limits), get: (x) => (isNum(x.relation) ? x.relation : null), num: true },
  leader: { label: T.rel.leader, tip: () => T.rel.tip.leader, get: (x) => (yes(x.isRuler) ? 2 : yes(x.isClanLeader) ? 1 : 0), num: true },
  war: { label: T.rel.atWar, short: T.rel.atWarCol, tip: () => T.rel.tip.war, get: (x) => (yes(x.atWarWithYou) ? 1 : 0), num: true },
  opinion: { label: T.rel.opinion, short: T.rel.opinionCol, tip: () => T.rel.tip.opinion, get: (x) => (isNum(x.relationWithRuler) ? x.relationWithRuler : null), num: true },
  // Karaktertrekken: geen sortering (vijf getallen hebben geen vanzelfsprekende volgorde).
  traits: { label: T.rel.traits, tip: () => T.rel.tip.traits, nosort: true },
};
// Welke kolommen bij welke breedte (gekozen 5 december):
// - WIDE, vanaf lg (1200): alle zeven, met clan en rijk elk in een eigen kolom. Plus een smalle kolom
//   Traits met korte namen, alleen als de upload karaktertrekken heeft (12 december).
// - MID, sm tot lg (600-1199, inhoud 560-940 breed): clan en rijk samen in één kolom (rijk eronder),
//   en "clanleider" verhuist naar de regel onder de naam. Het filter "Clan leaders only" blijft.
//   Karaktertrekken alleen in de tooltip van de naam.
// - Telefoon (onder sm): geen tabel maar regels van twee, die uitklappen; sorteren staat bij de filters.
// - Age (a0.5.0) komt in WIDE en MID direct na de naam, alleen als een heer een leeftijd heeft.
// - Last seen (0.6.0) komt in WIDE na het rijk, alleen als een heer een plek heeft. In MID en op de
//   telefoon staat hij onder de naam; in de tooltip van de naam altijd.
const WIDE = ['name', 'clan', 'kingdom', 'relation', 'leader', 'war', 'opinion'];
const MID = ['name', 'clan', 'relation', 'war', 'opinion'];

function sortRows(rows, col, dir) {
  const c = COLS[col] || COLS.relation;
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

// Aan houdt zijn kleur bij hover: op een telefoon blijft hover na een tik hangen, en de donkere tint haalt daar geen 4,5:1.
function Toggle({ on, onClick, label }) {
  return <Chip label={label} onClick={onClick} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
    sx={{ height: 36, ...(on ? { '&&:hover': { bgcolor: 'primary.main' } } : null) }} />;
}

const flags = (x) => [isNum(x.clanTier) ? T.rel.tier(n(x.clanTier)) : null, yes(x.isMercenary) ? T.rel.mercenary : null, yes(x.isPrisoner) ? T.rel.prisoner : null].filter(Boolean).join(' · ');
const leaderText = (x) => (yes(x.isRuler) ? T.rel.ruler : yes(x.isClanLeader) ? T.rel.yes : null);

// Tekst die kan worden afgekapt: één regel met ellipsis, en alleen dan de volledige tekst als
// tooltip (gemeten bij hover). Met het toetsenbord staat dezelfde tekst in de tooltip van de naam.
function Clip({ text, caption }) {
  const [over, setOver] = useState(false);
  return (
    <Tooltip title={over ? text : ''} placement="top-start" enterDelay={300} describeChild>
      <Typography variant={caption ? 'caption' : 'body2'} component="div" noWrap color={caption ? 'text.secondary' : undefined}
        onMouseOver={(e) => setOver(e.currentTarget.scrollWidth > e.currentTarget.clientWidth)}>
        {text}
      </Typography>
    </Tooltip>
  );
}

// Samenvatting van één heer in de tooltip van zijn naam. Alleen tekst uit de data, geen HTML.
// De tooltip heeft omgekeerde kleuren (zie MuiTooltip in theme/build.js), dus hier geen eigen
// tekstkleuren: alles erft de kleur van de tooltip.
function LordSummary({ x, limits }) {
  const S = T.rel.sum;
  const st = standing(x.relation, limits);
  const rows = [
    [S.clan, [str(x.clan) || T.dash, isNum(x.clanTier) ? `(${T.rel.tier(n(x.clanTier))})` : null].filter(Boolean).join(' ')],
    [S.kingdom, [str(x.kingdom) || T.rel.noKingdom, yes(x.isMercenary) ? `(${T.rel.mercenary})` : null].filter(Boolean).join(' ')],
    [S.relation, isNum(x.relation) ? [signed(x.relation), st ? `(${S.standing[st]})` : null].filter(Boolean).join(' ') : T.dash],
    [S.leader, leaderText(x) || S.no],
    [S.war, yes(x.atWarWithYou) ? T.rel.yes : S.no],
    [S.opinion, isNum(x.relationWithRuler) ? signed(x.relationWithRuler) : T.dash],
    isNum(x.age) ? [S.age, n(x.age)] : null,
    str(x.settlement) ? [S.seen, x.settlement] : null,
    traitList(x.traits).length ? [S.traits, traitText(x.traits)] : null,
  ].filter(Boolean);
  return (
    <Box sx={{ py: 0.5, maxWidth: 280 }}>
      <Typography variant="body2" component="div" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
        {x.name}{yes(x.isPrisoner) ? ` (${T.rel.prisoner})` : ''}
      </Typography>
      <Box component="dl" sx={{ m: 0, mt: 0.5, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1.5, rowGap: 0.25 }}>
        {rows.map(([k, v]) => (
          <Box key={k} sx={{ display: 'contents' }}>
            <Box component="dt" sx={{ fontWeight: 500 }}>{k}</Box>
            <Box component="dd" sx={{ m: 0, overflowWrap: 'anywhere', ...NUM }}>{v}</Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

// De naam is focusbaar, zodat de samenvatting ook met het toetsenbord komt. Op een aanraakscherm
// komt de tooltip pas na lang drukken (standaard van MUI), dus tikken en scrollen hindert hij niet.
const nameSx = (t) => ({
  ...t.typography.body2, fontWeight: 500, overflowWrap: 'anywhere', borderRadius: '2px', cursor: 'default',
  '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
});

// Een kolom met Clip: een aandeel van de tabel, en hij geeft ruimte af als de andere kolommen die nodig hebben (maxWidth 0:
// de tekst telt niet mee in de breedte van de tabel). Zo past de tabel vanaf 600 px altijd in zijn kader.
const clipSx = (width) => ({ width, maxWidth: 0 });

// Eén rij, gememoriseerd: bij typen in het zoekveld of een ander filter worden alleen nieuwe rijen
// opgebouwd. Met 600 heren en drie tooltips per rij scheelt dat merkbaar.
const LordRow = memo(function LordRow({ x, wide, limits, traits, age, seen, bar }) {
  const sub = [wide ? null : (yes(x.isRuler) ? T.rel.rulerSub : yes(x.isClanLeader) ? T.rel.leaderSub : null), flags(x) || null,
    !wide && str(x.settlement) ? T.rel.seenShort(x.settlement) : null].filter(Boolean).join(' · ');
  return (
    <TableRow hover>
      <TableCell component="th" scope="row" sx={{ minWidth: seen ? 140 : 150, overflowWrap: 'anywhere' }}>
        <Tooltip title={<LordSummary x={x} limits={limits} />} placement="right-start" enterDelay={400} enterNextDelay={200} describeChild>
          <Box component="span" tabIndex={0} sx={nameSx}>{x.name}</Box>
        </Tooltip>
        {sub ? <Typography variant="caption" color="text.secondary" component="div">{sub}</Typography> : null}
      </TableCell>
      {age ? <TableCell align="right" sx={NUM}>{isNum(x.age) ? n(x.age) : T.dash}</TableCell> : null}
      {wide ? (
        <>
          <TableCell sx={clipSx(seen ? '11%' : '17%')}><Clip text={txt(x.clan)} /></TableCell>
          <TableCell sx={clipSx(seen ? '14%' : '17%')}><Clip text={txt(x.kingdom, T.rel.noKingdom)} /></TableCell>
          {seen ? <TableCell sx={clipSx('12%')}><Clip text={txt(x.settlement)} /></TableCell> : null}
        </>
      ) : (
        <TableCell sx={clipSx('25%')}>
          <Clip text={txt(x.clan)} />
          <Clip text={txt(x.kingdom, T.rel.noKingdom)} caption />
        </TableCell>
      )}
      <TableCell align="right"><RelValue value={x.relation} limits={limits} bar={bar} /></TableCell>
      {wide ? <TableCell align="right"><Typography variant="body2" color={leaderText(x) ? 'text.primary' : 'text.secondary'}>{leaderText(x) || T.dash}</Typography></TableCell> : null}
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
      {traits ? (
        <TableCell sx={{ minWidth: 124, maxWidth: 132 }}>
          <Typography variant="caption" component="div" color={traitList(x.traits).length ? 'text.primary' : 'text.secondary'} sx={NUM}>{traitText(x.traits, { short: true }) || T.dash}</Typography>
        </TableCell>
      ) : null}
    </TableRow>
  );
});

// Telefoon: naam met relatie, dan clan, rijk en plek; een tik klapt de rest uit. Welke regels open staan, weet de tabel:
// een heer die na een verversing buiten de eerste regels valt, staat zo weer open als hij terugkomt.
const LordLine = memo(function LordLine({ x, id: key, open, onToggle, limits, first }) {
  const id = useId();
  const more = [
    [yes(x.isRuler) ? T.rel.ruler : yes(x.isClanLeader) ? T.rel.sum.leader : null, isNum(x.age) ? T.rel.ageShort(n(x.age)) : null, flags(x) || null].filter(Boolean).join(' · '),
    isNum(x.relationWithRuler) ? `${T.rel.opinion}: ${signed(x.relationWithRuler)}` : null,
    traitText(x.traits) || null,
  ].filter(Boolean);
  return (
    <Box sx={{ borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <ButtonBase onClick={() => onToggle(key)} aria-expanded={open} aria-controls={open ? id : undefined}
        sx={(t) => ({ width: '100%', minHeight: 56, px: 2, py: 1, gap: 1, textAlign: 'left', '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 } })}>
        <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}</Typography>
          <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
            {[str(x.clan), str(x.kingdom) || T.rel.noKingdom, str(x.settlement)].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <RelValue value={x.relation} limits={limits} bar={false} />
        <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
      </ButtonBase>
      {open ? (
        <Box id={id} sx={{ px: 2, pb: 1.5 }}>
          {yes(x.atWarWithYou) ? <Typography variant="caption" component="div" sx={{ color: 'error.main', fontWeight: 500 }}>{T.rel.atWar}</Typography> : null}
          {more.map((m) => <Typography key={m} variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{m}</Typography>)}
          {!more.length && !yes(x.atWarWithYou) ? <Typography variant="caption" color="text.secondary">{T.rel.noMore}</Typography> : null}
        </Box>
      ) : null}
    </Box>
  );
});

// Telefoon: de filters in een lade van onderen. Alles werkt meteen; de knop onderaan telt mee en sluit de lade.
function FilterDrawer({ open, onClose, count, onClear, canClear, children }) {
  const { transitions } = useTheme();
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const id = useId();
  return (
    <Drawer anchor="bottom" open={open} onClose={onClose}
      transitionDuration={calm ? 0 : { enter: transitions.duration.standard, exit: transitions.duration.leavingScreen }}
      SlideProps={{ easing: transitions.easing.easeOut }}
      PaperProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, sx: { ...TOUCH, bgcolor: 'background.paper', maxHeight: '85vh', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ pl: 2, pr: 1, pt: 1 }}>
        <Typography component="h2" id={id} sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.3 })}>{T.rel.filters}</Typography>
        <IconButton onClick={onClose} aria-label={T.closeLabel} sx={{ color: 'text.secondary' }}><CloseIcon /></IconButton>
      </Stack>
      <Stack spacing={2} sx={{ px: 2, pt: 1.5, pb: 2, overflowY: 'auto' }}>{children}</Stack>
      <Stack direction="row" spacing={1} sx={{ p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', borderTop: 1, borderColor: 'divider' }}>
        <Button variant="outlined" color="inherit" onClick={onClear} disabled={!canClear} sx={{ borderColor: 'border.main' }}>{T.rel.clear}</Button>
        <Button variant="contained" disableElevation onClick={onClose} sx={{ flex: 1, ...NUM }}>{T.rel.showLords(count, n(count))}</Button>
      </Stack>
    </Drawer>
  );
}

// Vaste sleutel per heer, zodat een uitgeklapte regel na sorteren of verversen bij dezelfde heer blijft. Namen kunnen
// dubbel zijn (mods), dan telt de clan mee en anders een volgnummer.
function lordKeys(lords) {
  const seen = new Map();
  return new Map(lords.map((x) => {
    const base = `${x.name}|${str(x.clan) || ''}`;
    const nr = seen.get(base) || 0;
    seen.set(base, nr + 1);
    return [x, `${base}|${nr}`];
  }));
}

// Kopieerknop die na het kopiëren even "Copied" toont. Beide standen liggen over elkaar in één vak, dus
// de knop houdt zijn breedte. De naam voor schermlezers blijft gelijk; de status ernaast meldt het.
function CopyButton({ done, label, ...props }) {
  const layer = (on) => ({
    gridArea: '1 / 1', opacity: on ? 1 : 0,
    transition: (t) => t.transitions.create('opacity', { duration: t.transitions.duration.leavingScreen, easing: t.transitions.easing.easeOut }),
  });
  const icon = (on) => ({ ...layer(on), '&&': { fontSize: 18 } });
  return (
    <SmallButton {...props} startIcon={<Box component="span" sx={{ display: 'grid' }}><CopyIcon sx={icon(!done)} /><DoneIcon sx={icon(done)} /></Box>}>
      <Box component="span" sx={{ display: 'grid' }}>
        <Box component="span" sx={layer(!done)}>{label}</Box>
        <Box component="span" aria-hidden="true" sx={layer(done)}>{T.rel.copiedButton}</Box>
      </Box>
    </SmallButton>
  );
}

function RelationsTable({ snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const rel = obj(snap.relations);
  const limits = relLimits(snap);
  const lords = useMemo(() => arr(rel.lords).filter((x) => str(x.name)), [rel.lords]);
  const anyTraits = useMemo(() => lords.some((x) => traitList(x.traits).length), [lords]);
  const anyAge = useMemo(() => lords.some((x) => isNum(x.age)), [lords]);
  const anySeen = useMemo(() => lords.some((x) => str(x.settlement)), [lords]);
  const few = lords.length <= 5; // dan geen filters of sortering: alles staat al in beeld
  const [ageFrom, setAgeFrom] = useState('');
  const [ageTo, setAgeTo] = useState('');
  const [q, setQ] = useState('');
  const needle = useDeferredValue(q.trim().toLowerCase()); // typen blijft vlot, de tabel volgt
  const [picked, setKingdom] = useState('*'); // '*' = alle rijken; ids zijn kleine letters, cijfers en _
  const [stand, setStand] = useState('all');
  const [leaders, setLeaders] = useState(false);
  const [war, setWar] = useState(false);
  const [sort, setSort] = useState({ col: 'relation', dir: 'desc' });
  const [copied, setCopied] = useState('');
  // Welke kopieerknop net gelukt is: { which }, twee seconden lang. Elke keer een nieuw object, zodat
  // de tijd bij opnieuw klikken opnieuw begint.
  const [done, setDone] = useState(null);
  useEffect(() => {
    if (!done) return undefined;
    const t = setTimeout(() => setDone(null), 2000);
    return () => clearTimeout(t);
  }, [done]);
  const [fallback, setFallback] = useState('');

  const kingdoms = useMemo(() => {
    const m = new Map();
    lords.forEach((x) => { const key = kingdomKey(x); if (!m.has(key)) m.set(key, str(x.kingdom) || T.rel.noKingdom); });
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [lords]);

  const keys = useMemo(() => lordKeys(lords), [lords]);
  const [openLords, setOpenLords] = useState(() => new Set()); // sleutels van de uitgeklapte regels op de telefoon
  const toggleLord = useCallback((key) => setOpenLords((old) => {
    const next = new Set(old);
    if (!next.delete(key)) next.add(key);
    return next;
  }), []);
  // Een rijk dat na een verversing geen heren meer heeft, filtert niet meer.
  const kingdom = kingdoms.some(([key]) => key === picked) ? picked : '*';
  const [drawer, setDrawer] = useState(false);
  const filterButton = useRef(null);

  // Leeftijdsfilter: alleen hele getallen tellen; iets anders is geen grens. Zonder leeftijd valt een heer af.
  const lo = /^\d{1,3}$/.test(ageFrom.trim()) ? Number(ageFrom) : null;
  const hi = /^\d{1,3}$/.test(ageTo.trim()) ? Number(ageTo) : null;
  const ageFilter = anyAge && (lo !== null || hi !== null);
  const filtering = Boolean(needle) || kingdom !== '*' || (limits && stand !== 'all') || leaders || war || ageFilter;
  const shown = useMemo(() => sortRows(lords.filter((x) => {
    // Zoeken op naam, clan en (mod 0.6.0) de plek waar de heer laatst gezien is.
    if (needle && !`${x.name} ${str(x.clan) || ''} ${str(x.settlement) || ''}`.toLowerCase().includes(needle)) return false;
    if (kingdom !== '*' && kingdomKey(x) !== kingdom) return false;
    if (limits && stand !== 'all' && standing(x.relation, limits) !== stand) return false;
    if (leaders && !yes(x.isClanLeader)) return false;
    if (war && !yes(x.atWarWithYou)) return false;
    if (ageFilter && (!isNum(x.age) || (lo !== null && x.age < lo) || (hi !== null && x.age > hi))) return false;
    return true;
  }), sort.col, sort.dir), [lords, needle, kingdom, stand, leaders, war, limits, sort, ageFilter, lo, hi]);

  const cnt = obj(rel.counts);
  const counts = isNum(cnt.friends) && isNum(cnt.neutral) && isNum(cnt.enemies) ? T.rel.counts(n(cnt.friends), n(cnt.neutral), n(cnt.enemies)) : null;
  const defaultDir = (col) => (COLS[col].num ? 'desc' : 'asc');
  const clickSort = (col) => setSort((s) => ({ col, dir: s.col === col ? (s.dir === 'asc' ? 'desc' : 'asc') : defaultDir(col) }));

  // Kopieert de tabel als Markdown, in de huidige sortering: alle heren, of alleen de gefilterde.
  const copy = (rows, which) => {
    const md = `${T.rel.mdTitle(rows.length, lords.length)}\n\n${lordsMarkdown(rows)}\n`;
    setCopied('');
    setDone(null);
    const p = copyText(md);
    if (!p) { setFallback(md); return; }
    p.then(() => { setCopied(T.rel.copied(n(rows.length))); setDone({ which }); }, () => setFallback(md));
  };

  const wideCols = anySeen ? [...WIDE.slice(0, 3), 'seen', ...WIDE.slice(3)] : WIDE;
  const base = wide ? (anyTraits ? [...wideCols, 'traits'] : wideCols) : MID;
  const roomy = useMediaQuery(WIDE_UP, { noSsr: true }); // het balkje bij de relatie past pas naast alle kolommen vanaf 1400
  const cols = anyAge ? [base[0], 'age', ...base.slice(1)] : base;
  const headLabel = (id) => (!wide && id === 'clan' ? T.rel.clanKingdom : COLS[id].short || COLS[id].label);
  const headTip = (id) => (!wide && id === 'clan' ? T.rel.tip.clanKingdom : COLS[id].tip(limits));
  const field = { flex: '0 1 auto' };

  // De filters: op een breder scherm in een rij, op de telefoon in de lade en als chips onder het zoekveld.
  const clearAge = () => { setAgeFrom(''); setAgeTo(''); };
  const active = [
    kingdom !== '*' ? { label: (kingdoms.find(([key]) => key === kingdom) || [])[1], clear: () => setKingdom('*') } : null,
    limits && stand !== 'all' ? { label: T.rel[stand], clear: () => setStand('all') } : null,
    ageFilter ? { label: T.rel.ageChip(lo, hi), clear: clearAge } : null,
    leaders ? { label: T.rel.leadersOnly, clear: () => setLeaders(false) } : null,
    war ? { label: T.rel.atWarOnly, clear: () => setWar(false) } : null,
  ].filter(Boolean);
  const kingdomField = (sx) => (
    <TextField select size="small" label={T.rel.kingdom} value={kingdom} onChange={(e) => setKingdom(e.target.value)} sx={sx}>
      <MenuItem value="*">{T.rel.allKingdoms}</MenuItem>
      {kingdoms.map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
    </TextField>
  );
  const standField = (sx) => (limits ? (
    <TextField select size="small" label={T.rel.standing} value={stand} onChange={(e) => setStand(e.target.value)} sx={sx}>
      <MenuItem value="all">{T.rel.all}</MenuItem>
      <MenuItem value="friend">{T.rel.friend}</MenuItem>
      <MenuItem value="neutral">{T.rel.neutral}</MenuItem>
      <MenuItem value="enemy">{T.rel.enemy}</MenuItem>
    </TextField>
  ) : null);
  const ageFields = (sx) => (anyAge ? [[T.rel.ageFrom, ageFrom, setAgeFrom], [T.rel.ageTo, ageTo, setAgeTo]].map(([label, value, set]) => (
    <TextField key={label} size="small" label={label} value={value} onChange={(e) => set(e.target.value)} inputProps={{ inputMode: 'numeric', maxLength: 3 }} sx={sx} />
  )) : null);
  const toggles = (
    <>
      <Toggle on={leaders} onClick={() => setLeaders((v) => !v)} label={T.rel.leadersOnly} />
      <Toggle on={war} onClick={() => setWar((v) => !v)} label={T.rel.atWarOnly} />
    </>
  );
  const search = (sx) => (
    <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder={anySeen ? T.rel.searchSeen : T.rel.search}
      inputProps={{ 'aria-label': anySeen ? T.rel.searchSeen : T.rel.search, maxLength: 60 }} sx={sx} />
  );

  return (
    <SectionCard title={T.realm.relations} subheader={counts} noPad titleId="card-relations" sx={TOUCH}>
      {few ? null : phone ? (
        <Box sx={{ px: 2, pt: 1, pb: 0.5 }}>
          <Stack direction="row" spacing={1}>
            {search({ flex: 1, minWidth: 0 })}
            <Button ref={filterButton} variant="outlined" color="inherit" onClick={() => setDrawer(true)} aria-haspopup="dialog" startIcon={<FilterIcon />}
              sx={{ borderColor: 'border.main', flexShrink: 0, ...NUM }}>{active.length ? T.rel.filtersOn(n(active.length)) : T.rel.filters}</Button>
          </Stack>
          {active.length ? (
            <Stack direction="row" useFlexGap role="group" aria-label={T.rel.activeFilters} sx={{ mt: 1, columnGap: 1, flexWrap: 'wrap' }}>
              {/* De hele chip haalt het filter weg; zijn kruisje alleen is te klein voor een duim. */}
              {active.map((f) => (
                <ButtonBase key={f.label} aria-label={T.rel.removeFilter(f.label)} onClick={() => { f.clear(); filterButton.current?.focus(); }}
                  sx={(t) => ({ minHeight: 44, maxWidth: '100%', '&.Mui-focusVisible .MuiChip-root': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 } })}>
                  <Chip component="span" label={f.label} onDelete={() => {}} deleteIcon={<CloseIcon />} color="primary" variant="outlined" tabIndex={-1} sx={{ pointerEvents: 'none' }} />
                </ButtonBase>
              ))}
            </Stack>
          ) : null}
          <FilterDrawer open={drawer} onClose={() => setDrawer(false)} count={shown.length} canClear={active.length > 0}
            onClear={() => { setKingdom('*'); setStand('all'); clearAge(); setLeaders(false); setWar(false); }}>
            {kingdomField({ mt: 0.75 })}
            {standField()}
            {anyAge ? <Stack direction="row" spacing={1.5}>{ageFields({ flex: 1 })}</Stack> : null}
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField select size="small" label={T.rel.sortLabel} value={sort.col} onChange={(e) => setSort({ col: e.target.value, dir: defaultDir(e.target.value) })} sx={{ flex: 1 }}>
                {Object.keys(COLS).filter((id) => !COLS[id].nosort && (id !== 'age' || anyAge) && (id !== 'seen' || anySeen)).map((id) => <MenuItem key={id} value={id}>{COLS[id].label}</MenuItem>)}
              </TextField>
              <IconButton onClick={() => setSort((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' }))} aria-label={T.rel.reverse}>
                <ReverseIcon />
              </IconButton>
            </Stack>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>{toggles}</Stack>
          </FilterDrawer>
        </Box>
      ) : (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pb: 1, pt: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {search({ flex: '0 1 240px', minWidth: 200 })}
          {kingdomField({ ...field, minWidth: 150 })}
          {standField({ ...field, minWidth: 120 })}
          {ageFields({ ...field, minWidth: 90, maxWidth: 110 })}
          {toggles}
        </Stack>
      )}
      {/* Kopiëren alleen op een breder scherm: op de telefoon plak je geen tabel. */}
      <Stack direction="row" spacing={1} useFlexGap sx={{ px: 2, pb: phone ? 1 : 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <Typography variant="caption" color="text.secondary" role="status" sx={{ ...NUM, mr: 'auto' }}>{T.rel.sub(n(shown.length), n(lords.length))}</Typography>
        {phone ? null : (
          <>
            <Box role="status" sx={SR_ONLY}>{copied}</Box>
            {filtering && shown.length ? <CopyButton onClick={() => copy(shown, 'filtered')} done={done?.which === 'filtered'} label={T.rel.copyFiltered} /> : null}
            <CopyButton onClick={() => copy(sortRows(lords, sort.col, sort.dir), 'all')} done={done?.which === 'all'} label={T.rel.copyAll} disabled={!lords.length} />
          </>
        )}
      </Stack>

      {!shown.length ? <Box sx={{ px: 2, pb: 2 }}><Empty>{T.rel.noMatch}</Empty></Box> : phone ? (
        // Telefoon: geen eigen scrollgebied (dat vangt de duim), maar de eerste acht en een knop. Per 50:
        // 600 regels tegelijk zijn traag.
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          <ShowAll items={shown} step={50} label={T.realm.relations}>
            {(x, i) => <LordLine key={keys.get(x)} id={keys.get(x)} x={x} open={openLords.has(keys.get(x))} onToggle={toggleLord} limits={limits} first={i === 0} />}
          </ShowAll>
        </Box>
      ) : (
        // Tablet en breder: een echte tabel met vaste kop in een eigen scrollgebied, hooguit 70% van
        // het scherm en nooit hoger dan 760 pixels, zodat de kaarten eronder bereikbaar blijven.
        // Focusbaar, zodat het gebied ook met het toetsenbord scrollt. Per 50 rijen: 600 rijen met
        // tooltips tegelijk tekenen duurt ruim een seconde.
        <TableContainer tabIndex={0} role="region" aria-label={T.rel.scrollLabel}
          sx={(t) => ({ maxHeight: 'min(70vh, 760px)', borderTop: 1, borderColor: 'divider', '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 } })}>
          <Table stickyHeader size="small" aria-labelledby="card-relations"
            sx={{ '& th, & td': { px: 1, py: 1 }, '& thead th': { bgcolor: 'background.paper', whiteSpace: 'normal' }, '& tbody tr:last-child > *': { borderBottom: 0 } }}>
            <TableHead>
              <TableRow>
                {cols.map((id) => (COLS[id].nosort || few ? (
                  <TableCell key={id} align={COLS[id].num ? 'right' : 'left'}><HeadTip label={headLabel(id)} tip={headTip(id)} /></TableCell>
                ) : (
                  <TableCell key={id} align={COLS[id].num ? 'right' : 'left'} sortDirection={sort.col === id ? sort.dir : false}>
                    <Tooltip title={headTip(id)} placement="top" enterDelay={300} describeChild>
                      <TableSortLabel active={sort.col === id} direction={sort.col === id ? sort.dir : defaultDir(id)} onClick={() => clickSort(id)}>
                        {headLabel(id)}
                      </TableSortLabel>
                    </Tooltip>
                  </TableCell>
                )))}
              </TableRow>
            </TableHead>
            <TableBody>
              <ShowAll items={shown} first={50} step={50} label={T.realm.relations} colSpan={cols.length}>
                {(x, i) => <LordRow bar={roomy} key={i} x={x} wide={wide} limits={limits} traits={wide && anyTraits} age={anyAge} seen={wide && anySeen} />}
              </ShowAll>
            </TableBody>
          </Table>
        </TableContainer>
      )}
      <CopyDialog text={fallback} onClose={() => setFallback('')} title={T.rel.dialogTitle} intro={T.rel.dialogText} label={T.rel.dialogLabel} />
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- rijkspolitiek */

// Kleur van de kop per groep: jouw kant groen, de andere kant rood, de rest gewoon.
const GROUP_TONE = { backYou: 'up', loyal: 'up', rulerSide: 'down', against: 'down' };

// Relatie met de vorst zoals in de relatietabel: alleen onder 0 een waarschuwingskleur. Groen zou
// hier lezen als "goed voor jou", en een vriend van de vorst is dat juist niet.
const rulerTone = (v, fallback) => (isNum(v) && v < 0 ? 'warning.main' : fallback);

const POLITICS_FIRST = 4; // per groep: vier groepen onder elkaar worden anders te hoog
const RECRUIT_FIRST = 5; // per groep: met drie groepen en de tour eronder bleef acht te hoog

const clanSub = (c, ruling) => [str(c.leader), c.name === ruling ? T.politics.rulingClan : null, yes(c.isMercenary) ? T.politics.mercenary : null].filter(Boolean).join(' · ');
// Karaktertrekken van de leider, kort; gevonden op naam in relations.lords (world.clans heeft alleen de naam).
const leaderTraits = (c, byName) => (str(c.leader) && byName.has(c.leader) ? traitText(byName.get(c.leader), { short: true }) : '');

// Uitleg onder een lijst; de ene zin die je vooraf nodig hebt staat erboven.
const FOOT = { px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' };
const Note = ({ children }) => <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, '& + &': { mt: 0.5 } }}>{children}</Typography>;

function GroupHead({ g }) {
  return (
    <>
      <Typography variant="overline" component="h3" sx={{ display: 'block', lineHeight: 1.6, color: toneColor(GROUP_TONE[g.key], 'text.secondary') }}>
        {T.politics.groups[g.key]}
      </Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>
        {T.politics.groupLine(plural(g.count, 'clan'), n(g.strength))}
      </Typography>
      {g.key === 'mercs' ? <Typography variant="caption" color="text.secondary" component="div">{T.politics.mercNote}</Typography> : null}
    </>
  );
}

// Alleen voor een speler in een rijk (zie politics.js). Zonder rijk, oude mod of zonder andere clans: niets.
function PoliticsCard({ snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const p = useMemo(() => kingdomPolitics(snap), [snap]);
  const byName = useMemo(() => traitsByName(obj(snap.relations).lords), [snap]);
  if (!p) return null;
  const P = T.politics;
  const ruler = p.mode === 'ruler';
  const limits = p.limits;
  const groups = [...p.groups, p.mercs].filter((g) => g.clans.length);
  const empty = p.groups.filter((g) => !g.clans.length).map((g) => P.groups[g.key]);
  const f = limits ? limits.friendAbove : 0;
  const cols = ruler ? ['clan', 'tier', 'strength', 'you'] : ['clan', 'tier', 'strength', 'you', 'ruler'];
  const tip = (id) => (id === 'you' ? P.tip.you(limits) : P.tip[id]);

  return (
    <SectionCard title={P.heading} subheader={ruler ? P.subRuler(p.kingdom) : P.sub(p.kingdom)} noPad titleId="card-politics">
      <Box sx={{ px: 2, pb: 1.5 }}>
        <Box sx={{ px: 1.5, py: 1, mb: 1.5, borderRadius: 1, bgcolor: 'tint.bg', color: 'tint.on' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{txt(p.me.name)} ({P.you})</Typography>
          <Typography variant="caption" component="div" sx={NUM}>{P.youLine(n(p.me.tier), n(p.me.strength))}</Typography>
          {p.rulerRel ? (
            <Typography variant="caption" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
              {P.rulerLine(p.rulerRel.name, signed(p.rulerRel.relation), p.rulerRel.standing ? P.standing[p.rulerRel.standing] : null)}
            </Typography>
          ) : null}
        </Box>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>
          {ruler ? P.compareRuler(n(p.yours), n(p.theirs)) : P.compare(n(p.yours), n(p.theirs))}
        </Typography>
      </Box>

      {phone ? (
        // Telefoon: per groep een kop en daaronder kaarten, zoals de clans per rijk.
        <Box sx={{ pb: 1 }}>
          {groups.map((g) => (
            <Box key={g.key} component="section" aria-label={P.groups[g.key]}>
              <Box sx={{ px: 2, pt: 1.5, pb: 0.75, borderTop: 1, borderColor: 'divider' }}><GroupHead g={g} /></Box>
              <ShowAll items={g.clans} first={POLITICS_FIRST} label={P.groups[g.key]}>{(c, i) => (
                <Stack key={i} direction="row" alignItems="flex-start" spacing={1.5} sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
                      {[clanSub(c, p.rulingClan) || null, isNum(c.tier) ? T.rel.tier(n(c.tier)) : null, isNum(c.strength) ? T.rel.strengthN(n(c.strength)) : null].filter(Boolean).join(' · ')}
                    </Typography>
                    {leaderTraits(c, byName) ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{leaderTraits(c, byName)}</Typography> : null}
                  </Box>
                  <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                    <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(relTone(c.leaderRelation, limits)) }}>
                      {T.rel.leaderRel} {isNum(c.leaderRelation) ? signed(c.leaderRelation) : T.dash}
                    </Typography>
                    {!ruler ? (
                      <Typography variant="caption" component="div" sx={{ ...NUM, color: rulerTone(c.leaderRelationWithRuler, 'text.secondary') }}>
                        {T.rel.leaderRuler} {isNum(c.leaderRelationWithRuler) ? signed(c.leaderRelationWithRuler) : T.dash}
                      </Typography>
                    ) : null}
                  </Box>
                </Stack>
              )}</ShowAll>
            </Box>
          ))}
        </Box>
      ) : (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table size="small" aria-labelledby="card-politics"
            sx={{ '& th, & td': { px: 1.5, py: 1 }, '& tbody:last-of-type tr:last-child > *': { borderBottom: 0 } }}>
            <TableHead>
              <TableRow>
                {cols.map((id) => (
                  <TableCell key={id} align={id === 'clan' ? 'left' : 'right'} sx={{ whiteSpace: 'nowrap' }}>
                    <HeadTip label={P.cols[id]} tip={tip(id)} />
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            {groups.map((g) => (
              <TableBody key={g.key}>
                <TableRow>
                  <TableCell component="th" scope="colgroup" colSpan={cols.length} sx={{ pt: 2 }}><GroupHead g={g} /></TableCell>
                </TableRow>
                <ShowAll items={g.clans} first={POLITICS_FIRST} label={P.groups[g.key]} colSpan={cols.length}>{(c, i) => (
                  <TableRow key={i} hover>
                    <TableCell component="th" scope="row" sx={{ minWidth: 160 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
                      <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
                        {[clanSub(c, p.rulingClan), leaderTraits(c, byName)].filter(Boolean).join(' · ')}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={NUM}>{n(c.tier)}</TableCell>
                    <TableCell align="right" sx={NUM}>{n(c.strength)}</TableCell>
                    <TableCell align="right"><RelValue value={c.leaderRelation} limits={limits} /></TableCell>
                    {!ruler ? (
                      <TableCell align="right">
                        <Typography variant="body2" sx={{ ...NUM, color: rulerTone(c.leaderRelationWithRuler, 'text.primary') }}>
                          {isNum(c.leaderRelationWithRuler) ? signed(c.leaderRelationWithRuler) : T.dash}
                        </Typography>
                      </TableCell>
                    ) : null}
                  </TableRow>
                )}</ShowAll>
              </TableBody>
            ))}
          </Table>
        </TableContainer>
      )}
      <Box sx={FOOT}>
        {empty.length ? <Typography variant="body2" component="p" sx={{ m: 0, mb: 0.75 }}>{P.emptyGroups(empty)}</Typography> : null}
        <Note>{ruler ? P.ruleRuler(f, limits ? limits.enemyBelow : 0) : P.rule(f)}</Note>
        <Note>{P.noForecast}</Note>
      </Box>
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- clans werven */

// Waar de leider is: whereText in recruit.js, of een streepje. Een oude mod stuurt de plek niet; dan
// ook een streepje en een regel boven de lijst.
const recruitSub = (c) => [c.kingdom, ...clanFacts(c, true)].filter(Boolean).join(' · ');
// Tier, fiefs en sterkte; binnen een feit breekt de regel niet af. zero: ook "0 fiefs" noemen.
const clanFacts = (c, zero) => [isNum(c.tier) ? T.rel.tier(n(c.tier)) : null, isNum(c.fiefs) && (c.fiefs || zero) ? plural(c.fiefs, 'fief') : null, isNum(c.strength) ? T.rel.strengthN(n(c.strength)) : null]
  .map((x) => x && x.replace(/ /g, '\u00a0'));

function RecruitGroupHead({ g }) {
  return (
    <>
      <Typography variant="overline" component="h3" sx={{ display: 'block', lineHeight: 1.6, color: 'text.secondary' }}>{T.recruit.groups[g.key]}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{plural(g.clans.length, 'clan')}</Typography>
      {g.key === 'mercs' ? <Typography variant="caption" color="text.secondary" component="div">{T.recruit.mercNote}</Typography> : null}
    </>
  );
}

// De eigen controle van het spel (leaderCanDefect, mod 0.6.0). Gewone tekstkleur: het is geen belofte.
function DefectLine({ v }) {
  if (v === null) return null;
  return <Typography variant="caption" color="text.secondary" component="div">{v ? T.recruit.defectYes : T.recruit.defectNo}</Typography>;
}

// Telefoon: met wie je spreekt en waar die is voorop, de relatie rechts, de rest gedempt. De controle van het spel staat
// er alleen als de leider niet kan overstappen; wie het wel kan staat al vooraan.
function RecruitLine({ c, vassal, limits, traits }) {
  const R = T.recruit;
  const rest = [c.kingdom, ...clanFacts(c), traits || null].filter(Boolean).join(' · ');
  return (
    <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{leaderOf(c.leader, c.name)}</Typography>
        <Typography variant="body2" color={c.prisoner ? 'warning.main' : 'text.primary'} sx={{ overflowWrap: 'anywhere' }}>{whereText(c) || T.dash}</Typography>
        {rest ? <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{rest}</Typography> : null}
        {c.atWar ? <AtWar /> : null}
        {c.canDefect === false ? <Typography variant="caption" color="text.secondary" component="div">{R.checkNo}</Typography> : null}
      </Box>
      <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(relTone(c.leaderRelation, limits)) }}>
          {T.rel.leaderRel} {isNum(c.leaderRelation) ? signed(c.leaderRelation) : T.dash}
        </Typography>
        {vassal && isNum(c.withRuler) ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{T.rel.leaderRuler} {signed(c.withRuler)}</Typography> : null}
      </Box>
    </Stack>
  );
}

function AtWar() {
  return <Typography variant="caption" component="div" sx={{ color: toneColor('down'), fontWeight: 500 }}>{T.recruit.atWar}</Typography>;
}

// Alleen voor de vorst (zie recruit.js): clans buiten je rijk, met wie je spreekt en waar die is.
function RecruitCard({ snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const r = useMemo(() => recruitTargets(snap), [snap]);
  const byName = useMemo(() => traitsByName(obj(snap.relations).lords), [snap]);
  if (!r) return null;
  const R = T.recruit;
  const limits = r.limits;
  // De controle van het spel krijgt vanaf lg een eigen kolom; smaller staat hij onder de leider.
  const check = r.hasDefect && wide;
  const cols = ['clan', 'talk', check ? 'check' : null, 'you', 'ruler', 'where'].filter(Boolean);
  const tip = (id) => (id === 'you' ? R.tip.you(limits) : id === 'clan' ? R.tip.clan(r.hasDefect) : id === 'talk' ? R.tip.talk(r.hasDefect && !check) : id === 'where' ? R.tip.where(r.hasSeats) : R.tip[id]);
  const traits = (c) => leaderTraits(c, byName);

  return (
    <SectionCard title={R.heading} subheader={R.sub(r.kingdom, r.count)} noPad titleId="card-recruit">
      {r.count ? <Box sx={{ px: 2, pb: 1.5 }}><Note>{r.hasDefect ? R.orderDefect : R.order}</Note></Box> : null}

      {!r.count ? <Box sx={{ px: 2, pb: 2 }}><Empty>{R.none}</Empty></Box> : phone ? (
        <Box sx={{ pb: 1 }}>
          {r.groups.map((g) => (
            <Box key={g.key} component="section" aria-label={R.groups[g.key]}>
              <Box sx={{ px: 2, pt: 1.5, pb: 0.75, borderTop: 1, borderColor: 'divider' }}><RecruitGroupHead g={g} /></Box>
              <ShowAll items={g.clans} first={RECRUIT_FIRST} label={R.groups[g.key]}>
                {(c, i) => <RecruitLine key={i} c={c} vassal={g.key === 'vassals'} limits={limits} traits={traits(c)} />}
              </ShowAll>
            </Box>
          ))}
        </Box>
      ) : (
        <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
          <Table size="small" aria-labelledby="card-recruit"
            sx={{ '& th, & td': { px: { xs: 1, lg: 1.5 }, py: 1 }, '& tbody:last-of-type tr:last-child > *': { borderBottom: 0 } }}>
            <TableHead>
              <TableRow>
                {cols.map((id) => (
                  <TableCell key={id} align={id === 'you' || id === 'ruler' ? 'right' : 'left'} sx={{ whiteSpace: 'nowrap' }}>
                    <HeadTip label={R.cols[id]} tip={tip(id)} />
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            {r.groups.map((g) => (
              <TableBody key={g.key}>
                <TableRow>
                  <TableCell component="th" scope="colgroup" colSpan={cols.length} sx={{ pt: 2 }}><RecruitGroupHead g={g} /></TableCell>
                </TableRow>
                <ShowAll items={g.clans} first={RECRUIT_FIRST} label={R.groups[g.key]} colSpan={cols.length}>{(c, i) => (
                  <TableRow key={i} hover>
                    <TableCell component="th" scope="row" sx={{ minWidth: 160 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                        {c.name}{c.atWar ? <Typography variant="caption" component="span" sx={{ color: toneColor('down'), fontWeight: 500 }}> · {R.atWar}</Typography> : null}
                      </Typography>
                      {recruitSub(c) ? <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{recruitSub(c)}</Typography> : null}
                    </TableCell>
                    <TableCell sx={{ minWidth: 120 }}>
                      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(c.leader)}</Typography>
                      {traits(c) ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{traits(c)}</Typography> : null}
                      {check ? null : <DefectLine v={c.canDefect} />}
                    </TableCell>
                    {check ? (
                      <TableCell>
                        <Typography variant="body2" color={c.canDefect ? 'text.primary' : 'text.secondary'}>{c.canDefect === null ? T.dash : c.canDefect ? R.checkYes : R.checkNo}</Typography>
                      </TableCell>
                    ) : null}
                    <TableCell align="right"><RelValue value={c.leaderRelation} limits={limits} bar={false} /></TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" sx={NUM} color={g.key === 'vassals' ? 'text.primary' : 'text.secondary'}>
                        {g.key === 'vassals' && isNum(c.withRuler) ? signed(c.withRuler) : T.dash}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ minWidth: 140 }}>
                      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }} color={c.prisoner ? 'warning.main' : c.place ? 'text.primary' : 'text.secondary'}>{whereText(c) || T.dash}</Typography>
                    </TableCell>
                  </TableRow>
                )}</ShowAll>
              </TableBody>
            ))}
          </Table>
        </TableContainer>
      )}
      {r.count ? (
        <Box sx={FOOT}>
          {r.hasDefect ? <Note>{R.defectNote}</Note> : null}
          <Note>{R.noPromise}</Note>
          {r.hasPlaces ? null : <Note>{R.oldMod}</Note>}
        </Box>
      ) : null}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- notabelen */

function NotablesCard({ notables }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const list = notables.filter((x) => str(x.name)).slice().sort((a, b) =>
    String(a.settlement || '').localeCompare(String(b.settlement || '')) || (isNum(b.power) ? b.power : 0) - (isNum(a.power) ? a.power : 0));
  // De kolom Recruits alleen als de mod rekruten meestuurt (oudere uploads hebben ze niet).
  const anyRecruits = list.some((x) => Array.isArray(x.recruits));
  return (
    <SectionCard title={T.rel.notables} subheader={T.rel.notablesSub} noPad titleId="card-notables">
      {list.length ? (
        // Op de telefoon geen eigen scrollgebied, maar de eerste acht en een knop.
        <TableContainer sx={{ maxHeight: phone ? undefined : '70vh' }}>
          <Table stickyHeader={!phone} size="small" aria-labelledby="card-notables" sx={{ '& th, & td': { px: 1.5, py: 1 }, '& thead th': { bgcolor: 'background.paper' } }}>
            <TableHead>
              <TableRow>
                <TableCell>{T.rel.notable}</TableCell>
                <TableCell align="right">{T.rel.relation}</TableCell>
                {anyRecruits ? <TableCell align="right">{T.rel.recruits}</TableCell> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              <ShowAll items={list} first={phone ? 8 : Infinity} label={T.rel.notables} colSpan={anyRecruits ? 3 : 2}>{(x, i) => (
                <TableRow key={i} hover sx={{ '&:last-child > *': { borderBottom: 0 } }}>
                  <TableCell component="th" scope="row">
                    <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}</Typography>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
                      {[str(x.settlement), words(x.occupation), isNum(x.power) ? `${T.rel.power} ${n(x.power)}` : null].filter(Boolean).join(' · ')}
                    </Typography>
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(isNum(x.relation) ? (x.relation > 0 ? 'up' : x.relation < 0 ? 'down' : null) : null) }}>
                      {isNum(x.relation) ? signed(x.relation) : T.dash}
                    </Typography>
                  </TableCell>
                  {anyRecruits ? <TableCell align="right"><RecruitCell x={x} /></TableCell> : null}
                </TableRow>
              )}</ShowAll>
            </TableBody>
          </Table>
        </TableContainer>
      ) : <Box sx={{ px: 2, pb: 2 }}><Empty>{T.rel.noNotables}</Empty></Box>}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- clans per rijk */

function ClansCard({ snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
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

  // Eén lijst, met de kop van het rijk bij de eerste clan. Zo telt "Show all" over de rijken heen.
  const list = order.flatMap((key) => groups.get(key).map((c, i) => ({ c, key, head: i === 0 })));

  return (
    <SectionCard title={T.rel.clansByKingdom} subheader={T.rel.clansSub} noPad titleId="card-clans">
      {/* Op de telefoon geen eigen scrollgebied, maar de eerste acht en een knop. */}
      <Box sx={phone ? undefined : { maxHeight: '70vh', overflowY: 'auto', pb: 1 }}>
        <ShowAll items={list} first={phone ? 8 : Infinity} label={T.rel.clansByKingdom}>
          {({ c, key, head }, i) => (
            <Box key={i}>
              {head ? <KingdomHead id={key} k={kOf(key)} mine={Boolean(key) && key === myKid} /> : null}
              <ClanLine c={c} />
            </Box>
          )}
        </ShowAll>
      </Box>
    </SectionCard>
  );
}

function KingdomHead({ id, k, mine }) {
  const meta = id !== '' && (isNum(k.clans) || isNum(k.fiefs)) ? T.rel.kingdomLine(plural(k.clans, 'clan'), plural(k.fiefs, 'fief'), n(k.strength)) : null;
  return (
    <Box sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
      <Typography variant="overline" component="h3" color={mine ? 'primary.main' : 'text.secondary'} sx={{ display: 'block', lineHeight: 1.6 }}>{id === '' ? T.rel.withoutKingdom : txt(k.name, id)}</Typography>
      {meta || str(k.rulerName) ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{[str(k.rulerName), meta].filter(Boolean).join(' · ')}</Typography>
      ) : null}
    </Box>
  );
}

function ClanLine({ c }) {
  const me = yes(c.isPlayer);
  return (
    <Stack direction="row" alignItems="center" spacing={1.5}
      sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', bgcolor: me ? 'tint.bg' : 'transparent' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: me ? 600 : 500, overflowWrap: 'anywhere', color: me ? 'tint.on' : 'text.primary' }}>
          {c.name}{me ? ` (${T.rel.you})` : ''}
        </Typography>
        <Typography variant="caption" color={me ? 'tint.on' : 'text.secondary'} component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
          {[str(c.leader), isNum(c.tier) ? T.rel.tier(n(c.tier)) : null, isNum(c.fiefs) ? plural(c.fiefs, 'fief') : null,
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
}
