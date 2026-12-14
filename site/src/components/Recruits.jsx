// Rekruten van notabelen (relations.notables[] en relations.localNotables[]): het aantal dat de speler
// vandaag mag nemen, de troepen met tier, en de kaart "Here now". Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import { SectionCard, NUM } from './bits.jsx';
import { T } from '../text.js';
import { isNum, arr, str, n, signed, words } from '../format.js';
import { recruitInfo } from '../model.js';

const troopLabel = (r) => (r.tier === null ? r.name : `${r.name} · ${T.rel.recruitTier(n(r.tier))}`);

// Tooltip: eerst wat je kunt nemen, dan de rest gedimd met de reden. De tooltip heeft omgekeerde kleuren
// (zie MuiTooltip in theme/build.js), dus geen eigen tekstkleuren: alles erft.
function RecruitTip({ info }) {
  return (
    <Box>
      <Typography variant="caption" component="div" sx={{ fontWeight: 600 }}>
        {info.open === null ? T.rel.recruitsTotalOnly(n(info.total)) : T.rel.recruitsOpenOf(n(info.open), n(info.total))}
      </Typography>
      {info.rows.map((r, i) => (
        <Typography key={i} variant="caption" component="div" sx={{ opacity: r.open === false ? 0.65 : 1, overflowWrap: 'anywhere' }}>
          {troopLabel(r)}{r.open === false ? ` (${T.rel.recruitLocked})` : ''}
        </Typography>
      ))}
    </Box>
  );
}

// Cel in de notabelentabel: "2 / 3" (beschikbaar voor jou / totaal), met de troepen in een tooltip.
// Niets beschikbaar: grijs. Zonder canRecruit alleen het totaal.
export function RecruitCell({ x }) {
  const info = recruitInfo(x);
  if (!info.total) return <Typography variant="body2" color="text.secondary" component="span">{T.dash}</Typography>;
  const label = info.open === null ? n(info.total) : `${n(info.open)} / ${n(info.total)}`;
  return (
    <Tooltip title={<RecruitTip info={info} />} placement="top" enterDelay={300} describeChild>
      <Box component="span" tabIndex={0} sx={(t) => ({
        ...NUM, fontSize: t.typography.body2.fontSize, fontWeight: 500, cursor: 'help', borderRadius: '2px',
        color: info.open === 0 ? 'text.secondary' : 'text.primary', textDecoration: 'underline dotted', textUnderlineOffset: 3,
        '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}>{label}</Box>
    </Tooltip>
  );
}

// De troepen als chips: wat je kunt nemen normaal, de rest grijs en met streeprand.
export function RecruitChips({ x }) {
  const info = recruitInfo(x);
  if (!info.total) return <Typography variant="caption" color="text.secondary">{T.rel.recruitsNone}</Typography>;
  return (
    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5}>
      {info.rows.map((r, i) => (
        <Chip key={i} size="small" variant="outlined" label={troopLabel(r)}
          aria-label={r.open === false ? `${troopLabel(r)}, ${T.rel.recruitLocked}` : undefined}
          sx={r.open === false ? { color: 'text.secondary', borderStyle: 'dashed' } : undefined} />
      ))}
    </Stack>
  );
}

// "Here now": de notabelen van de nederzetting waar de speler nu is, met hun rekruten.
export function HereNowCard({ list }) {
  const items = arr(list).filter((x) => str(x.name));
  if (!items.length) return null;
  const place = str(items[0].settlement);
  return (
    <SectionCard title={T.here.heading} subheader={T.here.sub(place)} titleId="card-here">
      <Box>
        {items.map((x, i) => (
          <Box key={i} sx={{ py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{x.name}</Typography>
                {words(x.occupation) ? <Typography variant="caption" color="text.secondary" component="div">{words(x.occupation)}</Typography> : null}
              </Box>
              {isNum(x.relation) ? (
                <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, flexShrink: 0, color: x.relation > 0 ? 'success.main' : x.relation < 0 ? 'error.main' : 'text.secondary' }}>
                  {signed(x.relation)}
                </Typography>
              ) : null}
            </Stack>
            <Box sx={{ mt: 0.75 }}><RecruitChips x={x} /></Box>
          </Box>
        ))}
      </Box>
    </SectionCard>
  );
}
