// Advies (advice in model.js): de volle lijst op Realm, genummerd en met de reden, en "Next steps" op Now. Een
// advies waar de site ergens meer over laat zien is een knop daarheen.
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import ShowAll from './ShowAll.jsx';
import AddToPlan from './AddToPlan.jsx';
import { SectionCard, NUM } from './bits.jsx';
import { GoIcon } from './icons.js';
import { useApp } from '../context.js';
import { canOpen } from '../parts.js';
import { T } from '../text.js';

function AdviceRow({ t, nr, first }) {
  const { snap, open } = useApp();
  const go = canOpen(snap, t.go) ? t.go : null;
  const row = { pl: 2, pr: t.plan ? 0.5 : 2, py: nr ? 1.25 : 1, flex: 1, minWidth: 0, display: 'flex', alignItems: nr ? 'flex-start' : 'center', gap: 1.5, textAlign: 'left' };
  const body = (
    <>
      {nr ? <Typography variant="body2" component="span" sx={{ ...NUM, fontWeight: 500, color: 'primary.main', minWidth: 20 }}>{nr}.</Typography> : null}
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" component="span" sx={{ display: 'block', fontWeight: nr ? 500 : 400, maxWidth: '90ch', overflowWrap: 'anywhere' }}>{t.text}</Typography>
        {nr ? <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block', maxWidth: '90ch', overflowWrap: 'anywhere' }}>{T.advice.basis(t.basis)}</Typography> : null}
      </Box>
      {go ? <GoIcon sx={{ fontSize: 20, color: 'text.secondary', alignSelf: 'center' }} aria-hidden="true" /> : null}
    </>
  );
  return (
    <Box sx={{ display: 'flex', borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      {go ? <GoButton go={go} open={open} sx={row}>{body}</GoButton> : <Box sx={row}>{body}</Box>}
      {t.plan ? <AddToPlan plan={{ text: t.plan }} sx={{ mr: 0.5, alignSelf: 'center' }} /> : null}
    </Box>
  );
}

function GoButton({ go, open, sx, children }) {
  return (
    <ButtonBase onClick={() => open(go)} sx={(th) => ({
      ...sx, minHeight: 44, '&:hover': { bgcolor: 'action.hover' },
      '&.Mui-focusVisible': { outline: `2px solid ${th.palette.primary.main}`, outlineOffset: -3 },
    })}>{children}</ButtonBase>
  );
}

export function AdviceCard({ tips, mobile }) {
  return (
    <SectionCard title={T.advice.heading} subheader={T.advice.sub} noPad titleId="card-advice">
      <Box sx={{ pb: 1 }}>
        <ShowAll items={tips} first={mobile ? 3 : Infinity} min={3} label={T.advice.heading}>
          {(t, i) => <AdviceRow key={i} t={t} nr={i + 1} first={i === 0} />}
        </ShowAll>
      </Box>
    </SectionCard>
  );
}

// De kop en de link in één smalle regel, zodat de leengoederen eronder in beeld blijven.
export function NextSteps({ tips }) {
  const { open } = useApp();
  if (!tips.length) return null;
  return (
    <SectionCard
      title={T.advice.next} noPad titleId="card-next" sx={{ '& .MuiCardHeader-action': { alignSelf: 'center', m: 0 } }}
      action={(
        <Button size="small" color="inherit" endIcon={<GoIcon />} onClick={() => open({ page: 'realm', part: 'overview' })}
          sx={{ py: 0, '@media (pointer: coarse)': { minHeight: 44, my: -1.25 } }}>{T.advice.all}</Button>
      )}
    >
      <Stack sx={{ pb: 0.5 }}>{tips.map((t, i) => <AdviceRow key={i} t={t} first={i === 0} />)}</Stack>
    </SectionCard>
  );
}
