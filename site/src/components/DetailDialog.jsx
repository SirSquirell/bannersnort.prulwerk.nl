import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { CloseIcon } from './icons.js';
import { displaySx } from './bits.jsx';
import { T } from '../text.js';

// Detail van een clanlid of leengoed. Op de telefoon schermvullend.
export default function DetailDialog({ open, onClose, title, sub, children }) {
  const theme = useTheme();
  const full = useMediaQuery(theme.breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={onClose} fullScreen={full} fullWidth maxWidth="sm" aria-labelledby="detail-title" scroll="paper">
      <DialogTitle id="detail-title" component="div" sx={{ pr: 7 }}>
        <Typography component="h2" sx={displaySx({ fontSize: '1.375rem', lineHeight: 1.2, overflowWrap: 'anywhere' })}>{title}</Typography>
        {sub ? <Typography variant="body2" color="text.secondary">{sub}</Typography> : null}
      </DialogTitle>
      <IconButton onClick={onClose} aria-label={T.closeLabel} sx={{ position: 'absolute', right: 12, top: 12, color: 'text.secondary' }}>
        <CloseIcon />
      </IconButton>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gap: 3 }}>{children}</Box>
      </DialogContent>
    </Dialog>
  );
}
