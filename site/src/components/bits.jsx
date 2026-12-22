// Kleine bouwstenen die op meerdere tabs terugkomen. Gamedata komt hier alleen als tekst binnen.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import LinearProgress from '@mui/material/LinearProgress';
import { useTheme } from '@mui/material/styles';
import Ornament from './Ornament.jsx';
import { UpIcon, DownIcon, FlatIcon } from './icons.js';
import { T } from '../text.js';
import { capsSpacing } from '../theme/index.js';
import { isNum, signed, n, plot, pct } from '../format.js';

export const NUM = { fontVariantNumeric: 'tabular-nums' };
// Alleen voor schermlezers.
export const SR_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };
// Bediening op een aanraakscherm minstens 44 pixels hoog; op de kaart om de filters heen.
export const TOUCH = {
  '@media (pointer: coarse)': {
    '& .MuiInputBase-root, & .MuiButton-root, & .MuiTableSortLabel-root': { minHeight: 44 },
    '& .MuiChip-clickable': { height: 44 },
    '& .MuiIconButton-root': { minWidth: 44, minHeight: 44 },
  },
};
// Compacte tabel in een kaart zonder marge: rijen van 40 pixels met alleen een lijn eronder (de laatste niet),
// en de buitenste kolommen op dezelfde lijn als de kaartkop.
export const DENSE = {
  '& th, & td': { px: 1.5, py: 1, height: 40 }, '& tbody tr:last-child > *': { borderBottom: 0 },
  '& tr > th:first-of-type, & td[colspan]': { pl: 2 }, '& tr > :last-child': { pr: 2 },
};
// Weergaveletter van de look. Bij hoofdletterkits volgt de letterafstand de grootte (zie capsSpacing).
export const displaySx = (extra = {}) => (t) => {
  const out = { ...t.typography.display, ...extra };
  if (t.kit && t.kit.caps && extra.fontSize && !extra.letterSpacing) {
    const fs = extra.fontSize;
    out.letterSpacing = typeof fs === 'object' ? Object.fromEntries(Object.entries(fs).map(([k, v]) => [k, capsSpacing(v)])) : capsSpacing(fs);
  }
  return out;
};

// Lange namen (clans uit mods) breken af na een paar regels in plaats van na een paar letters.
export const clampLines = (lines) => ({
  display: '-webkit-box', WebkitLineClamp: String(lines), WebkitBoxOrient: 'vertical',
  overflow: 'hidden', overflowWrap: 'anywhere',
});

// Kleur bij een toon: down = gevaar, warn = let op, up = goed.
export const TONE = { down: 'error.main', warn: 'warning.main', up: 'success.main' };
export const toneColor = (tone, fallback = 'text.primary') => (tone && Object.hasOwn(TONE, tone) ? TONE[tone] : fallback);

// Kop van een kolom met uitleg. Voor kolommen zonder sortering: een
// focusbaar stukje tekst, zodat de tooltip ook met het toetsenbord komt.
export function HeadTip({ label, tip }) {
  return (
    <Tooltip title={tip} placement="top" enterDelay={300} describeChild>
      <Box component="span" tabIndex={0} sx={(t) => ({
        cursor: 'help', borderRadius: '2px', textDecoration: 'underline dotted', textUnderlineOffset: 3,
        '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}>{label}</Box>
    </Tooltip>
  );
}

// Een kaart met kop in de vorm van de look. Nords krijgt onder de kop een smalle ornamentstrook.
export function SectionCard({ title, subheader, action, children, noPad, sx, titleId }) {
  const theme = useTheme();
  return (
    <Card sx={sx} component="section" aria-labelledby={titleId}>
      <CardHeader
        title={title}
        subheader={subheader}
        action={action}
        titleTypographyProps={{ component: 'h2', id: titleId }}
      />
      {theme.kit.card === 'plank' ? <Ornament height={8} opacity={0.45} sx={{ mt: -0.5, mb: 1 }} /> : null}
      {noPad ? children : <CardContent sx={{ pt: 1 }}>{children}</CardContent>}
    </Card>
  );
}

export function Empty({ children }) {
  return <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>{children || T.noData}</Typography>;
}

// Rij met label links en waarde rechts, eventueel met een toelichting eronder.
export function Row({ label, value, tone, note, last, children }) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ py: 1.25, borderBottom: last ? 0 : 1, borderColor: 'divider', gap: 2 }}>
      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>{label}</Typography>
      <Box sx={{ textAlign: 'right', minWidth: 0, ...NUM }}>
        {children || (
          <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(tone), overflowWrap: 'anywhere' }}>{value}</Typography>
        )}
        {note ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{note}</Typography> : null}
      </Box>
    </Stack>
  );
}

// Cijferpaneel: rijen [label, waarde, toon, toelichting]; null-rijen vallen weg.
export function KV({ title, rows }) {
  const list = rows.filter(Boolean);
  return (
    <Box>
      {title ? <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{title}</Typography> : null}
      {list.map((r, i) => <Row key={r[0]} label={r[0]} value={r[1]} tone={r[2]} note={r[3]} last={i === list.length - 1} />)}
    </Box>
  );
}

// Lijstregel: hoofdtekst, toelichting, rechts een getal of status.
export function Line({ main, sub, right, rightSub, tone, icon, first }) {
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      {icon || null}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{main}</Typography>
        {sub ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{sub}</Typography> : null}
      </Box>
      {right != null && right !== '' ? (
        <Box sx={{ textAlign: 'right', flexShrink: 0, maxWidth: '45%' }}>
          <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: toneColor(tone), overflowWrap: 'anywhere' }}>{right}</Typography>
          {rightSub ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{rightSub}</Typography> : null}
        </Box>
      ) : null}
    </Stack>
  );
}

export function Lines({ items, empty }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return <Box>{items.map(({ key, ...it }, i) => <Line key={key ?? i} first={i === 0} {...it} />)}</Box>;
}

// Verandering met pijl. Omhoog in de succeskleur, omlaag rustig: minder goud is niet altijd slecht.
export function Delta({ value, digits = 0, label }) {
  if (!plot(value)) return null;
  const up = value > 0;
  const Icon = up ? UpIcon : value < 0 ? DownIcon : FlatIcon;
  const shown = signed(value, digits);
  return (
    <Stack direction="row" alignItems="center" spacing={0.25} sx={{ color: up ? 'success.main' : 'text.secondary', ...NUM }} aria-label={label ? label(shown) : undefined}>
      <Icon sx={{ fontSize: 16 }} aria-hidden="true" />
      <Typography variant="caption" sx={{ fontWeight: 500, ...NUM }} aria-hidden={label ? true : undefined}>{shown}</Typography>
    </Stack>
  );
}

// Kleine lijngrafiek zonder assen, alleen als versiering naast een getal.
export function Sparkline({ data, height = 36 }) {
  const theme = useTheme();
  const pts0 = data.filter(plot);
  if (pts0.length < 2) return <Box sx={{ height }} />;
  const w = 120;
  const min = Math.min(...pts0);
  const max = Math.max(...pts0);
  const span = max - min || 1;
  const pts = pts0.map((v, i) => [(i / (pts0.length - 1)) * w, height - 4 - ((v - min) / span) * (height - 8)]);
  const line = pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ');
  const area = `0,${height} ${line} ${w},${height}`;
  const last = pts[pts.length - 1];
  const ch = theme.palette.chart;
  return (
    <Box component="svg" viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" aria-hidden="true" sx={{ display: 'block', width: '100%', height, overflow: 'visible' }}>
      <polygon points={area} fill={ch.area} />
      <polyline points={line} fill="none" stroke={ch.line} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={last[0]} cy={last[1]} r="3" fill={ch.line} vectorEffect="non-scaling-stroke" />
    </Box>
  );
}

// Waarde met balk, voor loyaliteit, veiligheid en welvaart.
export function Metric({ value, max = 100, danger, warn, change, label }) {
  const color = danger ? 'error.main' : warn ? 'warning.main' : 'text.primary';
  return (
    <Box sx={{ minWidth: 96 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.5, gap: 1 }}>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color }}>{label}</Typography>
        {plot(change) ? (
          <Typography variant="caption" sx={{ ...NUM, color: change < 0 && danger ? 'error.main' : 'text.secondary' }}>{T.fief.perDay(signed(change, 1))}</Typography>
        ) : null}
      </Stack>
      {isNum(value) ? (
        <LinearProgress variant="determinate" value={pct((value / max) * 100)} color={danger ? 'error' : 'primary'} aria-hidden="true" />
      ) : null}
    </Box>
  );
}

// Voortgang naar het volgende clantier.
export function TierProgress({ tier, width = 180, dense }) {
  if (!tier) return null;
  return (
    <Box sx={{ minWidth: width }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" sx={{ mb: 0.75, gap: 1 }}>
        <Typography variant="body2" sx={{ fontWeight: 500 }} noWrap>{T.clanTier(n(tier.tier))}</Typography>
        <Typography variant="caption" color="text.secondary" sx={NUM} noWrap>
          {tier.next ? (dense ? T.renownShort(n(tier.renown), n(tier.next)) : T.renownOf(n(tier.renown), n(tier.next))) : isNum(tier.renown) ? T.renownOnly(n(tier.renown)) : ''}
        </Typography>
      </Stack>
      {tier.frac != null ? (
        <LinearProgress variant="determinate" value={pct(tier.frac * 100)} aria-label={T.renownTowards(n(tier.tier + 1))} />
      ) : null}
    </Box>
  );
}

// Blokjes voor focuspunten.
export function FocusBlocks({ value, max = 5 }) {
  return (
    <Stack direction="row" spacing={0.375} role="img" aria-label={T.member.focusAria(value, max)} sx={{ flexShrink: 0 }}>
      {Array.from({ length: max }, (_, i) => (
        <Box key={i} sx={{ width: 8, height: 12, borderRadius: '1px', bgcolor: i < value ? 'primary.main' : 'transparent', border: 1, borderColor: i < value ? 'primary.main' : 'border.main' }} />
      ))}
    </Stack>
  );
}

export function SmallButton(props) {
  return <Button size="small" variant="outlined" color="inherit" sx={{ borderColor: 'border.main' }} {...props} />;
}
