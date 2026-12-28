// Eén kandidaat voor een governorplek of een rol (companions.js), voor Clan > Governors en Clan > Roles. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import { FocusBlocks, NUM, toneColor } from './bits.jsx';
import { T } from '../text.js';
import { n } from '../format.js';

const C = () => T.companions;

export function Overline({ children, level = 'h3' }) {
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
export function subOf(c) {
  if (c.source === 'clan') return c.doing;
  const bits = [c.culture, c.settlement ? C().inSettlement(c.settlement) : null, c.price != null ? C().price(n(c.price)) : null];
  const text = bits.filter(Boolean).join(' · ');
  return text ? { text } : null;
}

export function CandidateRow({ c, first, secondLabel, tags = [] }) {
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
