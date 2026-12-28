import { forwardRef, useRef, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Fade from '@mui/material/Fade';
import Slide from '@mui/material/Slide';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { CloseIcon } from './icons.js';
import { displaySx } from './bits.jsx';
import { T } from '../text.js';

// Op de telefoon schuift de dialoog van onderen in beeld en langs dezelfde weg weer weg; op een breder
// scherm, of als de bezoeker minder beweging wil, is het een fade. De keuze valt bij het openen en
// blijft staan tot de dialoog weg is: halverwege wisselen zou de inhoud opnieuw opbouwen.
const DetailTransition = forwardRef(function DetailTransition(props, ref) {
  const { breakpoints, transitions } = useTheme();
  const phone = useMediaQuery(breakpoints.down('sm'));
  const calm = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [slide] = useState(phone && !calm);
  if (!slide) return <Fade ref={ref} {...props} />;
  return (
    <Slide ref={ref} {...props} direction="up" easing={transitions.easing.easeOut}
      timeout={{ enter: transitions.duration.standard, exit: transitions.duration.leavingScreen }} />
  );
});

// Hetzelfde lid of leengoed in de nieuwste upload: na een verversing blijft een open dialoog staan, met de nieuwe stand.
export const latestOf = (list, x) => (list.includes(x) ? x : list.find((y) => y.name === x.name) || x);

// Detail van een clanlid of leengoed. Op de telefoon schermvullend.
export default function DetailDialog({ open, onClose, title, sub, children }) {
  const theme = useTheme();
  const full = useMediaQuery(theme.breakpoints.down('sm'));
  // Bij sluiten is het item al weg terwijl de dialoog nog verdwijnt: hou de laatste inhoud vast.
  const last = useRef(null);
  if (open) last.current = { title, sub, children };
  const shown = last.current || {};
  return (
    <Dialog open={open} onClose={onClose} TransitionComponent={DetailTransition} fullScreen={full} fullWidth maxWidth="sm" aria-labelledby="detail-title" scroll="paper">
      <DialogTitle id="detail-title" component="div" sx={{ pr: 7 }}>
        <Typography component="h2" sx={displaySx({ fontSize: '1.375rem', lineHeight: 1.2, overflowWrap: 'anywhere' })}>{shown.title}</Typography>
        {shown.sub ? <Typography variant="body2" color="text.secondary">{shown.sub}</Typography> : null}
      </DialogTitle>
      <IconButton onClick={onClose} aria-label={T.closeLabel} sx={{ position: 'absolute', right: 'calc(12px + env(safe-area-inset-right))', top: 'calc(12px + env(safe-area-inset-top))', color: 'text.secondary' }}>
        <CloseIcon />
      </IconButton>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gap: 3 }}>{shown.children}</Box>
      </DialogContent>
    </Dialog>
  );
}
