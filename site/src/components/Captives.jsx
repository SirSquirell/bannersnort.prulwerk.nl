// Kaart "Captive lords" (snapshot.captives): eigen clanleden in gevangenschap bovenaan, gemarkeerd en met
// losgeld; daaronder de rest gegroepeerd op wie ze vasthoudt. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { SectionCard, Empty, NUM } from './bits.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n } from '../format.js';
import { captivesView, heldText } from '../extras.js';

// Eén regel: naam, clan en rijk eronder, rechts het losgeld als dat bekend is.
function CaptiveLine({ r, first, own }) {
  const sub = own ? heldText(r) : T.captives.clanOf(r.clan, r.kingdom);
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} sx={{ py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
          <Typography variant="body2" sx={{ fontWeight: own ? 600 : 400, overflowWrap: 'anywhere' }}>{r.name}</Typography>
          {own ? <Chip size="small" color="warning" variant="outlined" label={T.captives.yourClan} /> : null}
        </Stack>
        {sub ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{sub}</Typography> : null}
        {own && r.faction ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{r.faction}</Typography> : null}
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
  if (!v) return null;
  const sub = v.total ? T.captives.sub(v.total, n(v.total)) : null;
  return (
    <SectionCard title={T.captives.heading} subheader={sub} titleId="card-captives">
      {!v.total ? <Empty>{T.captives.none}</Empty> : (
        <>
          {v.own.length ? (
            <Box>
              <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.captives.ownHeading}</Typography>
              {v.own.map((r, i) => <CaptiveLine key={i} r={r} first={i === 0} own />)}
            </Box>
          ) : null}
          {v.groups.map((g, gi) => (
            <Box key={gi} sx={{ mt: v.own.length || gi ? 2 : 0 }}>
              <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block', overflowWrap: 'anywhere' }}>
                {[g.heldBy ? (g.inSettlement ? T.captives.heldIn(g.heldBy) : T.captives.heldBy(g.heldBy)) : null, g.faction, g.byYou ? T.captives.byYou : null].filter(Boolean).join(' · ') || T.dash}
              </Typography>
              {g.rows.map((r, i) => <CaptiveLine key={i} r={r} first={i === 0} />)}
            </Box>
          ))}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 1.5 }}>{T.captives.note}</Typography>
        </>
      )}
    </SectionCard>
  );
}
