// Tab Companions: wie waar governor moet worden, en per rol wie in je clan en onder de wanderers het beste past. Het
// rangschikken staat in companions.js; hier alleen de weergave, als tekst. Leengoederen: vanaf md een tabel om te
// vergelijken, daaronder één regel per leengoed die uitklapt. Rollen: vanaf md naast elkaar, daaronder één tegelijk.
import { useId, useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import ButtonBase from '@mui/material/ButtonBase';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, Metric, FocusBlocks, Empty, NUM, DENSE, TOUCH, toneColor, displaySx } from '../components/bits.jsx';
import ShowAll from '../components/ShowAll.jsx';
import LoyaltyNow from '../components/LoyaltyNow.jsx';
import FiefDoctor from '../components/FiefDoctor.jsx';
import { NoGovernorIcon, ExpandIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { arr, n, signed, perDay } from '../format.js';
import { fiefAnchor, tone } from '../model.js';
import { governorPlan, governorView, roleView, hasWanderers, skillLabel } from '../companions.js';
import { fiefDoctor } from '../doctor.js';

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

// Waarom deze kandidaat. Bij een wanderer alleen de cultuur: "best free Steward" gaat over je eigen mensen.
const reasonOf = (c) => (c.source === 'clan' || c.why === 'culture' ? C().reason[c.why] : null);
const reasonTag = (c) => (reasonOf(c) ? { label: reasonOf(c), strong: c.why === 'culture' } : null);
const drainText = (d) => `${d.name} ${signed(d.value, 1)}`;

// De grootste minpost, of de honger als die eerst moet (doctor.js): dan staat erbij wat het zonder zou zijn.
function DrainCell({ f }) {
  const [first] = f.doctor ? f.doctor.steps : [];
  const hunger = first && first.key === 'food' && first.post ? first : null;
  const post = hunger ? hunger.post : f.drain;
  return (
    <>
      <Typography variant="body2" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{post ? drainText(post) : T.dash}</Typography>
      {hunger && hunger.without !== null ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{C().withoutIt(perDay(hunger.without))}</Typography> : null}
    </>
  );
}

// Voorstel in een tabelcel: naam, Steward met de reden, en wat hij nu doet of waar hij te werven is.
function Suggestion({ c, steward, none }) {
  if (!c) return <Typography variant="body2" color="text.secondary">{none || T.dash}</Typography>;
  const sub = subOf(c);
  return (
    <>
      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
      <Typography variant="caption" component="div" sx={NUM}>{[c.value === null ? null : C().skillValue(steward, n(c.value)), reasonOf(c)].filter(Boolean).join(' · ')}</Typography>
      {sub ? <Typography variant="caption" component="div" sx={{ color: toneColor(sub.tone, 'text.secondary'), overflowWrap: 'anywhere' }}>{sub.text}</Typography> : null}
    </>
  );
}

function GovernorCell({ f, steward, wide }) {
  if (f.noGovernor) return <Chip size="small" variant="outlined" label={T.fief.noGovernor} icon={wide ? <NoGovernorIcon sx={{ fontSize: 16 }} /> : undefined} sx={{ color: 'text.secondary' }} />;
  return (
    <>
      <Typography variant="body2" color={f.governor ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>{f.governor || T.dash}</Typography>
      {f.governorSteward !== null ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{C().skillValue(steward, n(f.governorSteward))}</Typography> : null}
    </>
  );
}

const noneText = (f) => (f.noGovernor ? C().noClanCandidate : null);

// Een klik ergens op de rij opent de opbouw van de loyaliteit. De knop met de naam is er voor het toetsenbord en
// schermlezers, en is het doel van een melding (fiefAnchor); zijn klik borrelt op naar de rij.
function FiefRow({ f, open, onToggle, steward, wanderers, wide, cols }) {
  const id = useId();
  const can = f.why.length > 0 || Boolean(f.doctor) || (wanderers && !wide);
  const name = <Typography variant="body2" component="span" sx={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{f.name}</Typography>;
  const sub = [f.type, f.culture].filter(Boolean).join(' · ');
  return (
    <>
      <TableRow hover onClick={can ? onToggle : undefined} sx={{ ...(can ? { cursor: 'pointer' } : {}), ...(open && can ? { '& > *': { borderBottom: 0 } } : {}), '&& > *': { verticalAlign: 'top' } }}>
        <TableCell component="th" scope="row">
          {can ? (
            <ButtonBase id={fiefAnchor(f.index)} disableRipple aria-expanded={open} aria-controls={open ? id : undefined}
              sx={(t) => ({ gap: 1, textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44 }, '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 } })}>
              <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
              {name}
            </ButtonBase>
          ) : <Box id={fiefAnchor(f.index)} sx={{ pl: 3.5 }}>{name}</Box>}
          {sub ? <Typography variant="caption" color="text.secondary" component="div" sx={{ pl: 3.5 }}>{sub}</Typography> : null}
        </TableCell>
        <TableCell><Metric value={f.loyalty} label={n(f.loyalty)} change={f.loyaltyChange} danger={tone(f.loyalty, 25, 50) === 'down'} warn={tone(f.loyalty, 25, 50) === 'warn'} /></TableCell>
        <TableCell><DrainCell f={f} /></TableCell>
        <TableCell><GovernorCell f={f} steward={steward} wide={wide} /></TableCell>
        <TableCell><Suggestion c={f.clan} steward={steward} none={noneText(f)} /></TableCell>
        {wanderers && wide ? <TableCell><Suggestion c={f.wanderer} steward={steward} /></TableCell> : null}
      </TableRow>
      {open && can ? (
        <TableRow>
          <TableCell id={id} colSpan={cols} sx={{ '&&&': { pl: 5.5, pb: 2, pt: 0 } }}>
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: f.doctor ? 'minmax(0, 3fr) minmax(200px, 2fr)' : 'repeat(auto-fit, minmax(240px, 340px))' }}>
              <FiefDoctor d={f.doctor} skip="governor" />
              {f.why.length ? <Box><Overline>{C().why}</Overline><WhyList rows={f.why} /></Box> : null}
              {wanderers && !wide ? <Box><Overline>{C().bestWanderer}</Overline><Suggestion c={f.wanderer} steward={steward} /></Box> : null}
            </Box>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

// Telefoon: één regel per leengoed, met de governor of het voorstel.
function FiefLine({ f, open, onToggle, wanderers, first }) {
  const id = useId();
  const who = f.noGovernor ? [T.fief.noGovernor, f.clan ? C().tryThis(f.clan.name) : null].filter(Boolean).join(' · ') : f.governor || T.dash;
  const about = [f.type, f.culture, f.loyaltyChange === null ? null : T.fief.perDay(signed(f.loyaltyChange, 1))].filter(Boolean).join(' · ');
  return (
    <Box sx={{ borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Box component="h3" sx={{ m: 0 }}>
        <ButtonBase id={fiefAnchor(f.index)} onClick={onToggle} aria-expanded={open} aria-controls={open ? id : undefined}
          sx={(t) => ({ width: '100%', minHeight: 56, px: 2, py: 1, gap: 1, textAlign: 'left', '&.Mui-focusVisible, &[data-arrived]:focus': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 } })}>
          <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
            <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{f.name}</Typography>
            <Typography component="span" variant="caption" sx={{ display: 'block', color: f.noGovernor ? 'warning.main' : 'text.secondary', overflowWrap: 'anywhere' }}>{who}</Typography>
          </Box>
          <LoyaltyNow value={f.loyalty} change={f.loyaltyChange} />
          <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
        </ButtonBase>
      </Box>
      {open ? (
        <Box id={id} sx={{ px: 2, pb: 2 }}>
          {about ? <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, mb: 1 }}>{about}</Typography> : null}
          {f.doctor ? <Box sx={{ mb: 1 }}><FiefDoctor d={f.doctor} level="h4" skip="governor" /></Box> : null}
          {f.clan || f.noGovernor ? (
            <>
              <Overline level="h4">{C().bestClan}</Overline>
              {f.clan ? <CandidateRow c={f.clan} first tags={[reasonTag(f.clan)]} /> : <Empty>{noneText(f)}</Empty>}
            </>
          ) : null}
          {wanderers && f.wanderer ? (
            <>
              <Overline level="h4">{C().bestWanderer}</Overline>
              <CandidateRow c={f.wanderer} first tags={[reasonTag(f.wanderer)]} />
            </>
          ) : null}
          {f.why.length ? <><Overline level="h4">{C().why}</Overline><WhyList rows={f.why} /></> : null}
        </Box>
      ) : null}
    </Box>
  );
}

function GovernorsCard({ snap, wanderers, mobile }) {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const plan = governorPlan(snap);
  const raw = arr(snap.fiefs);
  const fiefs = governorView(snap, plan).map((f) => ({ ...f, doctor: fiefDoctor(snap, raw[f.index], plan) }));
  const steward = skillLabel(snap, 'Steward');
  // Wat open staat, op de vaste sleutel van een leengoed: een verversing verandert er niets aan. Op de telefoon begint
  // alleen het ergste probleem open; de tabel begint dicht.
  const [open, setOpen] = useState(() => (mobile && fiefs.length && fiefs[0].rank < 2 ? { [fiefs[0].key]: true } : {}));
  const toggle = (key) => setOpen((o) => ({ ...o, [key]: !o[key] }));
  // Alles met een probleem staat in beeld, dus het doel van een melding ook.
  const first = Math.max(8, fiefs.filter((f) => f.rank < 2).length);
  const cols = wanderers && wide ? 6 : 5;
  let body;
  if (!fiefs.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{C().noFiefs}</Empty></Box>;
  else if (mobile) {
    body = (
      <ShowAll items={fiefs} first={first} label={C().governors}>
        {(f, i) => <FiefLine key={f.key} f={f} open={Boolean(open[f.key])} onToggle={() => toggle(f.key)} wanderers={wanderers} first={i === 0} />}
      </ShowAll>
    );
  } else {
    body = (
      <Table size="small" aria-labelledby="card-governors" sx={{ ...DENSE, tableLayout: 'fixed' }}>
        <TableHead>
          <TableRow>
            <TableCell>{C().fief}</TableCell>
            <TableCell sx={{ width: '15%' }}>{C().loyalty}</TableCell>
            <TableCell sx={{ width: '14%' }}>{C().drain}</TableCell>
            <TableCell sx={{ width: '17%' }}>{C().governor}</TableCell>
            <TableCell sx={{ width: wide ? '20%' : '26%' }}>{C().bestClan}</TableCell>
            {wanderers && wide ? <TableCell sx={{ width: '17%' }}>{C().bestWanderer}</TableCell> : null}
          </TableRow>
        </TableHead>
        <TableBody>
          <ShowAll items={fiefs} first={first} label={C().governors} colSpan={cols}>
            {(f) => <FiefRow key={f.key} f={f} open={Boolean(open[f.key])} onToggle={() => toggle(f.key)} steward={steward} wanderers={wanderers} wide={wide} cols={cols} />}
          </ShowAll>
        </TableBody>
      </Table>
    );
  }
  return (
    <SectionCard title={C().governors} subheader={C().governorsSub} noPad titleId="card-governors">
      {body}
      {fiefs.length ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          <Box component="span" sx={{ display: 'block', maxWidth: '110ch' }}>{C().rule}</Box>
        </Typography>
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

export default function Companions({ mobile }) {
  const { snap } = useApp();
  const wanderers = hasWanderers(snap);
  const roles = roleView(snap);
  const [role, setRole] = useState(roles[0].key);
  return (
    <Stack spacing={2} useFlexGap>
      <GovernorsCard key={mobile ? 'phone' : 'wide'} snap={snap} wanderers={wanderers} mobile={mobile} />
      <Box component="section" aria-labelledby="roles-title">
        <Box sx={{ mt: 1, mb: 1.5 }}>
          <Typography component="h2" id="roles-title" sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.3 })}>{C().roles}</Typography>
          <Typography variant="body2" color="text.secondary">{wanderers ? C().rolesSub : C().rolesSubClan}</Typography>
          {wanderers ? null : <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{C().noWanderersData}</Typography>}
        </Box>
        {mobile ? (
          <Stack spacing={1.5} sx={TOUCH}>
            <TextField select size="small" fullWidth label={C().chooseRole} value={role} onChange={(e) => setRole(e.target.value)}>
              {roles.map((r) => <MenuItem key={r.key} value={r.key} sx={{ minHeight: 44 }}>{C().role[r.key]}</MenuItem>)}
            </TextField>
            <RoleCard r={roles.find((r) => r.key === role)} wanderers={wanderers} />
          </Stack>
        ) : (
          <Grid container spacing={2} alignItems="stretch">
            {roles.map((r) => (
              <Grid item xs={12} md={6} lg={4} key={r.key}>
                <RoleCard r={r} wanderers={wanderers} />
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    </Stack>
  );
}
