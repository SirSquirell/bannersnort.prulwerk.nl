// Welcome back boven Now (welcome.js): wat er in de laatste sessie gebeurde. Op de telefoon ingeklapt tot twee regels, zodat de
// meldingen in beeld blijven. Weg te tikken tot de volgende sessie.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { NUM, displaySx } from './bits.jsx';
import { CloseIcon, ExpandIcon } from './icons.js';
import { useApp } from '../context.js';
import { store } from '../api.js';
import { arriveAt } from '../navigate.js';
import { T } from '../text.js';
import { ago } from '../format.js';
import { welcomeBack } from '../welcome.js';

// Weggetikte sessies. Ook hier in het geheugen: in een privévenster onthoudt localStorage niets.
const KEY = 'bs.welcome';
const KEEP = 10;
let hiddenSet = null; // pas lezen als de kaart er staat: een kijker (Visitor.jsx) laadt dit bestand ook
const hidden = () => { hiddenSet ??= new Set((store.get(KEY) || '').split('\n').filter(Boolean)); return hiddenSet; };
function hide(id) {
  hidden().add(id);
  store.set(KEY, [...hidden()].slice(-KEEP).join('\n'));
}

const focusRing = (t) => ({ '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 } });

function PlanLink({ text }) {
  const { open } = useApp();
  return <Link component="button" variant="body2" onClick={() => open({ page: 'plans', focus: 'card-plan' })} sx={{ ...NUM, textAlign: 'left', '@media (pointer: coarse)': { minHeight: 44 } }}>{text}</Link>;
}

const Item = ({ l }) => (
  <Box component="li" sx={{ minWidth: 0 }}>
    {l.key === 'plan' ? <PlanLink text={l.text} /> : <Typography variant="body2" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{l.text}</Typography>}
  </Box>
);

export default function WelcomeBack({ mobile }) {
  const { data, lastUploadAt, plans } = useApp();
  const [, redraw] = useState(0);
  const [open, setOpen] = useState(false);
  const w = welcomeBack(data, lastUploadAt, plans.open);
  if (!w || hidden().has(w.id)) return null;
  const W = T.welcome;
  const sub = W.sub(ago(lastUploadAt), w.dates);
  const close = () => { hide(w.id); redraw((x) => x + 1); arriveAt(); };
  const dismiss = (
    <Tooltip title={W.dismiss}>
      <IconButton onClick={close} aria-label={`${W.title}: ${W.dismiss}`} sx={{ color: 'text.secondary', width: 44, height: 44, flexShrink: 0 }}><CloseIcon sx={{ fontSize: 20 }} /></IconButton>
    </Tooltip>
  );
  const list = (sx) => <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', ...sx }}>{w.lines.map((l) => <Item key={l.key} l={l} />)}</Box>;

  if (mobile) {
    return (
      <Card component="section" aria-labelledby="card-welcome">
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <ButtonBase onClick={() => setOpen((o) => !o)} aria-expanded={open} sx={(t) => ({ flex: 1, minWidth: 0, minHeight: 52, pl: 1.5, py: 0.75, gap: 1, textAlign: 'left', ...focusRing(t) })}>
            <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
              <Typography id="card-welcome" component="span" variant="body2" sx={{ display: 'block', fontWeight: 600 }}>
                {W.title}<Typography component="span" variant="caption" color="text.secondary">{` · ${ago(lastUploadAt)}`}</Typography>
              </Typography>
              <Typography component="span" variant="body2" color="text.secondary" noWrap={!open} sx={{ ...NUM, display: 'block' }}>{open ? w.dates : w.lines[0].text}</Typography>
            </Box>
            <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
          </ButtonBase>
          {dismiss}
        </Box>
        {open ? list({ px: 1.5, pb: 1.5, display: 'grid', gap: 0.75 }) : null}
      </Card>
    );
  }
  return (
    <Card component="section" aria-labelledby="card-welcome">
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, pl: 2, pr: 0.5, py: 0.5 }}>
        <Box sx={{ flex: 1, minWidth: 0, py: 1 }}>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 1.5 }}>
            <Typography id="card-welcome" component="h2" sx={displaySx({ fontSize: '1.0625rem', lineHeight: 1.3 })}>{W.title}</Typography>
            <Typography variant="body2" color="text.secondary" sx={NUM}>{sub}</Typography>
          </Box>
          {list({ mt: 0.75, display: 'grid', columnGap: 3, rowGap: 0.5, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))' })}
        </Box>
        {dismiss}
      </Box>
    </Card>
  );
}
