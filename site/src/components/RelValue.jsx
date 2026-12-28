// Een relatie als getal in kleur, met een balkje op een breed scherm. Voor de tabellen op Realm.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { NUM, toneColor } from './bits.jsx';
import { T } from '../text.js';
import { isNum, signed } from '../format.js';
import { standing } from '../model.js';

// Kleur van een relatie: met drempels vriend/vijand, zonder drempels alleen het teken voor de balk.
export const relTone = (v, limits) => {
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

export function RelValue({ value, limits, bar = true }) {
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
