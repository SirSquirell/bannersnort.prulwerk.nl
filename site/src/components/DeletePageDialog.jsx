// Bevestiging voor het wissen van de pagina (DELETE /v1/page). Onomkeerbaar, dus Cancel heeft de focus.
// Hoe je uploaden uitzet komt uit de mod: Consent in config.json, gelezen bij het starten van het spel.
import { useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { ErrorIcon } from './icons.js';
import { displaySx } from './bits.jsx';
import { T } from '../text.js';
import { messageOf } from '../api.js';

const D = T.deletePage;

export default function DeletePageDialog({ open, demo, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => { if (busy) return; setError(''); onClose(); };
  const confirm = async () => {
    if (demo) { close(); return; }
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (e) {
      setError(D.failed(messageOf(e)));
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="xs" aria-labelledby="delete-title" aria-describedby="delete-text">
      <DialogTitle id="delete-title" component="h2" sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.25, pb: 1 })}>{D.title}</DialogTitle>
      <DialogContent>
        <Box id="delete-text" sx={{ display: 'grid', gap: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>{D.gone}</Typography>
          <Typography variant="body2">{D.again}</Typography>
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 500, mb: 0.5 }}>{D.stopHeading}</Typography>
            <Box component="ol" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.5 }}>
              {D.stopSteps.map((s, i) => (
                <Typography component="li" variant="body2" key={i}>
                  {s}
                  {i === 1 ? (
                    <Box component="code" sx={{ display: 'block', mt: 0.25, fontSize: '0.8125rem', overflowWrap: 'anywhere', color: 'text.secondary' }}>
                      {T.home.configPath}
                    </Box>
                  ) : null}
                </Typography>
              ))}
            </Box>
          </Box>
          {demo ? <Typography variant="body2" color="text.secondary">{D.demo}</Typography> : null}
          {error ? <Alert severity="error" icon={<ErrorIcon fontSize="inherit" />} role="alert">{error}</Alert> : null}
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1 }}>
        <Button onClick={close} autoFocus variant="outlined" color="inherit" sx={{ borderColor: 'border.main' }} disabled={busy}>{D.cancel}</Button>
        <Button onClick={confirm} variant="contained" color="error" disableElevation disabled={busy}>{busy ? D.busy : D.confirm}</Button>
      </DialogActions>
    </Dialog>
  );
}
