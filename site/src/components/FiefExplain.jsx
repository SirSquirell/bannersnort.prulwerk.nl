// Opbouw van een leengoed per onderdeel (loyaliteit, veiligheid, voedsel, welvaart, militie), zoals de
// tooltip in het spel: per regel + in groen of - in rood, en het totaal. Elk onderdeel klapt uit.
// Alleen tekst uit de data; zonder explain (oude upload) rendert dit niets.
import { useId, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import { ExpandIcon } from './icons.js';
import { NUM } from './bits.jsx';
import { T } from '../text.js';
import { signed } from '../format.js';
import { explainView } from '../model.js';

// Kleur op het teken van de waarde zoals hij getoond wordt (op één decimaal afgerond).
const colorOf = (v) => {
  const r = Math.round(v * 10) / 10;
  return r > 0 ? 'success.main' : r < 0 ? 'error.main' : 'text.secondary';
};

function Part({ part, first }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const kind = T.fief.explainKinds[part.key];
  return (
    <Box sx={{ borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <ButtonBase onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={id}
        sx={{ width: '100%', py: 1, gap: 1, justifyContent: 'space-between', textAlign: 'left', borderRadius: 0.5 }}>
        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ minWidth: 0 }}>
          <ExpandIcon aria-hidden="true" sx={(t) => ({
            fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none',
            transition: t.transitions.create('transform', { duration: t.transitions.duration.shortest }),
          })} />
          <Typography variant="body2" sx={{ fontWeight: 500 }}>{kind}</Typography>
        </Stack>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, color: colorOf(part.total), flexShrink: 0 }}>{T.fief.perDay(signed(part.total, 1))}</Typography>
      </ButtonBase>
      <Collapse in={open} id={id} unmountOnExit>
        <Box component="dl" sx={{ m: 0, pb: 1, pl: 3.5 }}>
          {part.lines.map((r, i) => (
            <Stack key={i} direction="row" justifyContent="space-between" spacing={2} sx={{ py: 0.25 }}>
              <Typography component="dt" variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{r.name}</Typography>
              <Typography component="dd" variant="caption" sx={{ m: 0, ...NUM, fontWeight: 500, flexShrink: 0, color: colorOf(r.value) }}>{signed(r.value, 1)}</Typography>
            </Stack>
          ))}
          <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ pt: 0.5, mt: 0.5, borderTop: 1, borderColor: 'divider' }}>
            <Typography component="dt" variant="caption" sx={{ fontWeight: 600 }}>{T.fief.explainTotal}</Typography>
            <Typography component="dd" variant="caption" sx={{ m: 0, ...NUM, fontWeight: 600, color: colorOf(part.total) }}>{signed(part.total, 1)}</Typography>
          </Stack>
        </Box>
      </Collapse>
    </Box>
  );
}

export default function FiefExplain({ f }) {
  const parts = explainView(f);
  if (!parts.length) return null;
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.fief.explainHeading}</Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mb: 0.5 }}>{T.fief.explainSub}</Typography>
      {parts.map((p, i) => <Part key={p.key} part={p} first={i === 0} />)}
    </Box>
  );
}
