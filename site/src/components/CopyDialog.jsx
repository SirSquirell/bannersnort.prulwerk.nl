// Kopiëren naar het klembord, met een dialoog als terugval. Gebruikt door de briefing (Plans) en de
// relatietabel (Realm). Zonder https of zonder toestemming is er geen klembord; dan staat de tekst
// in een alleen-lezen veld klaar om zelf te selecteren en te kopiëren. De tekst is altijd platte
// tekst in een TextField, nooit HTML.
import { useId, useRef } from 'react';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { T } from '../text.js';

// Start het kopiëren en geeft de belofte terug, of null als er geen klembord is. Synchroon gestart,
// zodat het in dezelfde klik gebeurt (Plans opent daarna nog een tabblad).
export function copyText(text) {
  try {
    if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
  } catch { /* geen klembord */ }
  return null;
}

// text: de tekst, of '' als de dialoog dicht is. title, intro en label: spelerstekst uit text.js.
export default function CopyDialog({ text, onClose, title, intro, label }) {
  const theme = useTheme();
  const full = useMediaQuery(theme.breakpoints.down('sm'));
  const ref = useRef(null);
  const id = useId();
  const selectAll = () => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
    el.scrollTop = 0;
  };
  return (
    <Dialog
      open={Boolean(text)} onClose={onClose} fullScreen={full} fullWidth maxWidth="md" scroll="paper"
      aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`} TransitionProps={{ onEntered: selectAll }}
    >
      <DialogTitle id={`${id}-title`}>{title}</DialogTitle>
      <DialogContent dividers>
        <Typography id={`${id}-text`} variant="body2" color="text.secondary" sx={{ mb: 2 }}>{intro}</Typography>
        <TextField
          multiline fullWidth minRows={10} maxRows={18} value={text || ''} inputRef={ref}
          inputProps={{ readOnly: true, 'aria-label': label, spellCheck: false }}
          InputProps={{ sx: { fontFamily: 'monospace', fontSize: '0.8125rem' } }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={selectAll}>{T.plans.selectAll}</Button>
        <Button variant="contained" disableElevation onClick={onClose}>{T.plans.close}</Button>
      </DialogActions>
    </Dialog>
  );
}
