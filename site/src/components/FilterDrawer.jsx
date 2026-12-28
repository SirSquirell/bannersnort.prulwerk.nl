// Telefoon: filters in een lade van onderen. Alles werkt meteen; de knop onderaan telt mee en sluit de lade.
import { useId } from 'react';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { NUM, TOUCH, displaySx } from './bits.jsx';
import { CloseIcon } from './icons.js';
import { T } from '../text.js';

// done: de tekst op de sluitknop.
export default function FilterDrawer({ open, onClose, done, onClear, canClear, children }) {
  const { transitions } = useTheme();
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const id = useId();
  return (
    <Drawer anchor="bottom" open={open} onClose={onClose}
      transitionDuration={calm ? 0 : { enter: transitions.duration.standard, exit: transitions.duration.leavingScreen }}
      SlideProps={{ easing: transitions.easing.easeOut }}
      PaperProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': id, sx: { ...TOUCH, bgcolor: 'background.paper', maxHeight: '85vh', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ pl: 2, pr: 1, pt: 1 }}>
        <Typography component="h2" id={id} sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.3 })}>{T.rel.filters}</Typography>
        <IconButton onClick={onClose} aria-label={T.closeLabel} sx={{ color: 'text.secondary' }}><CloseIcon /></IconButton>
      </Stack>
      <Stack spacing={2} sx={{ px: 2, pt: 1.5, pb: 2, overflowY: 'auto' }}>{children}</Stack>
      <Stack direction="row" spacing={1} sx={{ p: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', borderTop: 1, borderColor: 'divider' }}>
        <Button variant="outlined" color="inherit" onClick={onClear} disabled={!canClear} sx={{ borderColor: 'border.main' }}>{T.rel.clear}</Button>
        <Button variant="contained" disableElevation onClick={onClose} sx={{ flex: 1, ...NUM }}>{done}</Button>
      </Stack>
    </Drawer>
  );
}
