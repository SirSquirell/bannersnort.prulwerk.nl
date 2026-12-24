// Loyaliteit in kleur, met een pijl voor de richting. Geen pijl als de tabel op een breed scherm 0 per dag toont.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { NUM, SR_ONLY, toneColor } from './bits.jsx';
import { UpIcon, DownIcon } from './icons.js';
import { T } from '../text.js';
import { n, plot } from '../format.js';
import { tone } from '../model.js';

export default function LoyaltyNow({ value, change }) {
  const c = plot(change) && Math.abs(change) >= 0.05 ? change : 0;
  const Icon = c > 0 ? UpIcon : DownIcon;
  return (
    <Stack direction="row" component="span" alignItems="center" sx={{ color: toneColor(tone(value, 25, 50)) }}>
      <Box component="span" sx={SR_ONLY}>{T.fief.loyalty}</Box>
      <Typography component="span" variant="body1" sx={{ ...NUM, fontWeight: 500 }}>{n(value)}</Typography>
      {/* Het vak blijft staan, zodat de getallen onder elkaar staan. */}
      <Box component="span" sx={{ width: 16, ml: 0.25, display: 'inline-flex' }}>{c ? <Icon sx={{ fontSize: 16 }} titleAccess={c > 0 ? T.fief.rising : T.fief.falling} /> : null}</Box>
    </Stack>
  );
}
