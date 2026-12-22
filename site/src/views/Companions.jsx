// Tab Companions: per leengoed de beste governor, en per rol wie in je clan en onder de wanderers
// het beste past. Het rangschikken staat in companions.js; hier alleen de weergave, als tekst.
// Op de telefoon staat alles onder elkaar: geen tabellen.
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { SectionCard, Metric, FocusBlocks, Empty, NUM, toneColor, displaySx } from '../components/bits.jsx';
import { NoGovernorIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed } from '../format.js';
import { fiefAnchor } from '../model.js';
import { governorView, roleView, hasWanderers, skillLabel } from '../companions.js';

const C = () => T.companions;

function Overline({ children, level = 'h3' }) {
  return <Typography variant="overline" color="text.secondary" component={level} sx={{ display: 'block', lineHeight: 2 }}>{children}</Typography>;
}

// Klein label naast een naam. `strong`: getint, voor wat opvalt (zelfde cultuur).
function Tag({ label, strong }) {
  return (
    <Chip size="small" variant={strong ? 'filled' : 'outlined'} label={label}
      sx={{ height: 20, fontSize: '0.6875rem', '& .MuiChip-label': { px: 0.75 }, ...(strong ? { bgcolor: 'tint.bg', color: 'tint.on' } : { color: 'text.secondary' }) }} />
  );
}

// Toelichting onder een kandidaat: wat een clanlid doet, of cultuur, plaats en prijs van een wanderer.
function subOf(c) {
  if (c.source === 'clan') return c.doing;
  const bits = [c.culture, c.settlement ? C().inSettlement(c.settlement) : null, c.price != null ? C().price(n(c.price)) : null];
  const text = bits.filter(Boolean).join(' · ');
  return text ? { text } : null;
}

function CandidateRow({ c, first, secondLabel, tags = [] }) {
  const sub = subOf(c);
  const all = [c.you ? { label: C().you } : null, ...tags].filter(Boolean);
  return (
    <Stack direction="row" alignItems="flex-start" spacing={1.5} sx={{ py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
          {all.map((t) => <Tag key={t.label} label={t.label} strong={t.strong} />)}
        </Stack>
        {sub ? (
          <Typography variant="caption" component="div" sx={{ color: toneColor(sub.tone, 'text.secondary'), overflowWrap: 'anywhere' }}>{sub.text}</Typography>
        ) : null}
      </Box>
      <Stack alignItems="flex-end" spacing={0.5} sx={{ flexShrink: 0, textAlign: 'right' }}>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 600 }}>{n(c.value)}</Typography>
        {secondLabel && c.second != null ? (
          <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{C().skillValue(secondLabel, n(c.second))}</Typography>
        ) : null}
        {c.focus != null ? <FocusBlocks value={Math.max(0, Math.min(5, Math.round(c.focus)))} /> : null}
      </Stack>
    </Stack>
  );
}

/* ---------------------------------------------------------------- governors */

function WhyList({ rows }) {
  return (
    <Box component="dl" sx={{ m: 0 }}>
      {rows.map((r, i) => (
        <Stack key={i} direction="row" justifyContent="space-between" alignItems="baseline" spacing={1.5} sx={{ py: 0.25 }}>
          <Typography component="dt" variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{r.name}</Typography>
          <Typography component="dd" variant="caption" sx={{ m: 0, ...NUM, fontWeight: 500, flexShrink: 0, color: r.value < 0 ? 'error.main' : r.value > 0 ? 'success.main' : 'text.secondary' }}>{signed(r.value, 1)}</Typography>
        </Stack>
      ))}
    </Box>
  );
}

// id: het doel van een melding over dit leengoed; de kop krijgt dan de focus (navigate.js).
function FiefBlock({ f, id, steward, withWhy, wanderers, first }) {
  const tagsOf = (c) => [c.current ? { label: C().current } : null, c.sameCulture ? { label: C().sameCulture, strong: true } : null];
  const danger = f.loyalty != null && f.loyalty < 25;
  const warn = f.loyalty != null && f.loyalty < 50 && f.loyaltyChange != null && f.loyaltyChange < 0;
  return (
    <Box sx={{
      px: 2, py: 2, borderTop: first ? 0 : 1, borderColor: 'divider', display: 'grid', gap: { xs: 2, md: 3 },
      gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: withWhy ? 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.3fr)' : 'minmax(0, 1fr) minmax(0, 1.3fr)' },
    }}>
      <Box>
        <Typography variant="body1" component="h3" id={id} sx={(t) => ({ fontWeight: 600, overflowWrap: 'anywhere', borderRadius: '2px', '&:focus': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 4 } })}>{f.name}</Typography>
        {f.type || f.culture ? <Typography variant="caption" color="text.secondary" component="div">{[f.type, f.culture].filter(Boolean).join(' · ')}</Typography> : null}
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" color="text.secondary" component="div">{C().loyalty}</Typography>
          <Metric value={f.loyalty} danger={danger} warn={warn} change={f.loyaltyChange} label={n(f.loyalty)} />
        </Box>
        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" color="text.secondary" component="div">{C().governor}</Typography>
          {f.governor ? (
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {f.governor}
              {f.governorSteward != null ? <Box component="span" sx={{ color: 'text.secondary', ...NUM }}>{' · ' + C().skillValue(steward, n(f.governorSteward))}</Box> : null}
            </Typography>
          ) : (
            <Chip size="small" variant="outlined" label={T.fief.noGovernor} icon={<NoGovernorIcon sx={{ fontSize: 16 }} />} sx={{ color: 'text.secondary', mt: 0.25 }} />
          )}
        </Box>
      </Box>
      {withWhy ? (
        <Box>
          <Overline level="h4">{C().why}</Overline>
          {f.why.length ? <WhyList rows={f.why} /> : <Empty />}
        </Box>
      ) : null}
      <Box>
        <Overline level="h4">{C().bestClan}</Overline>
        {f.clanBest ? <CandidateRow c={f.clanBest} first tags={tagsOf(f.clanBest)} /> : <Empty>{C().noClanCandidate(steward)}</Empty>}
        {wanderers ? (
          <>
            <Overline level="h4">{C().bestWanderer}</Overline>
            {f.wandererBest ? <CandidateRow c={f.wandererBest} first tags={tagsOf(f.wandererBest)} /> : <Empty>{C().noWandererCandidate(steward)}</Empty>}
          </>
        ) : null}
      </Box>
    </Box>
  );
}

function GovernorsCard({ snap, wanderers }) {
  const fiefs = governorView(snap);
  const steward = skillLabel(snap, 'Steward');
  const withWhy = fiefs.some((f) => f.why.length);
  const anyCulture = fiefs.some((f) => f.cultureId);
  return (
    <SectionCard title={C().governors} subheader={C().governorsSub} noPad titleId="card-governors">
      {fiefs.length ? fiefs.map((f, i) => <FiefBlock key={i} f={f} id={fiefAnchor(i)} steward={steward} withWhy={withWhy} wanderers={wanderers} first={i === 0} />) : (
        <Box sx={{ px: 2, pb: 2 }}><Empty>{C().noFiefs}</Empty></Box>
      )}
      {fiefs.length && anyCulture ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{C().cultureNote}</Typography>
      ) : null}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- rollen */

function RoleCard({ r, wanderers }) {
  const secondLabel = r.skills[1] || null;
  const list = (items, empty) => (items.length
    ? items.map((c, i) => <CandidateRow key={i} c={c} first={i === 0} secondLabel={secondLabel} />)
    : <Empty>{empty}</Empty>);
  return (
    <SectionCard title={C().role[r.key]} subheader={C().rankedBy(r.skills.join(C().then))} titleId={`card-role-${r.key}`} sx={{ height: '100%' }}>
      <Overline>{C().inClan}</Overline>
      {list(r.clan, C().noOneClan)}
      {wanderers ? (
        <>
          <Box sx={{ mt: 1 }}><Overline>{C().toRecruit}</Overline></Box>
          {list(r.wanderers, C().noWanderer)}
        </>
      ) : null}
    </SectionCard>
  );
}

export default function Companions() {
  const { snap } = useApp();
  const wanderers = hasWanderers(snap);
  const roles = roleView(snap);
  return (
    <Stack spacing={2} useFlexGap>
      <GovernorsCard snap={snap} wanderers={wanderers} />
      <Box component="section" aria-labelledby="roles-title">
        <Box sx={{ mt: 1, mb: 1.5 }}>
          <Typography component="h2" id="roles-title" sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.3 })}>{C().roles}</Typography>
          <Typography variant="body2" color="text.secondary">{wanderers ? C().rolesSub : C().rolesSubClan}</Typography>
          {wanderers ? null : <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{C().noWanderersData}</Typography>}
        </Box>
        <Grid container spacing={2} alignItems="stretch">
          {roles.map((r) => (
            <Grid item xs={12} md={6} lg={4} key={r.key}>
              <RoleCard r={r} wanderers={wanderers} />
            </Grid>
          ))}
        </Grid>
      </Box>
    </Stack>
  );
}
