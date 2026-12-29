// Kaart "Captive lords" (snapshot.captives): eigen clanleden bovenaan, gemarkeerd en met losgeld; dan wie jouw clan vasthoudt en
// de rest, met de plek op de regel zelf. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { SectionCard, NUM } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n } from '../format.js';
import { captivesView, heldText } from '../extras.js';

const OTHERS = 3; // zoveel buiten je eigen clan, de rest achter "Show all"

// Eén regel: naam, eronder clan, rijk en waar, rechts het losgeld als dat bekend is.
function CaptiveLine({ r, first }) {
  const held = heldText(r);
  const sub = [r.own ? null : r.clan, r.own ? null : r.kingdom, held && r.byYou ? T.captives.byYou(held) : held, r.own ? r.faction : null].filter(Boolean).join(' · ');
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ py: 1, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
          <Typography variant="body2" sx={{ fontWeight: r.own ? 600 : 400, overflowWrap: 'anywhere' }}>{r.name}</Typography>
          {r.own ? <Chip size="small" color="warning" variant="outlined" label={T.captives.yourClan} /> : null}
        </Stack>
        {sub ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{sub}</Typography> : null}
      </Box>
      {r.ransom !== null ? (
        <Box sx={{ textAlign: 'right', flexShrink: 0, maxWidth: '45%' }}>
          <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(r.ransom)}</Typography>
          <Typography variant="caption" color="text.secondary" component="div">{T.captives.ransom}</Typography>
        </Box>
      ) : null}
    </Stack>
  );
}

export default function CaptivesCard() {
  const { snap } = useApp();
  const v = captivesView(snap);
  if (!v || !v.total) return null; // niemand gevangen: geen kaart
  const rows = [...v.own, ...v.groups.flatMap((g) => g.rows)];
  const first = v.own.length + OTHERS;
  return (
    <SectionCard title={T.captives.heading} subheader={T.captives.sub(v.total, n(v.total))} titleId="card-captives">
      <ShowAll items={rows} first={first} min={first} label={T.captives.heading} px={0}>
        {(r, i) => <CaptiveLine key={i} r={r} first={!i} />}
      </ShowAll>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 1 }}>{T.captives.note}</Typography>
    </SectionCard>
  );
}
