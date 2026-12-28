// Schermvullend, zonder tabs: het laden, en een melding met uitwegen.
import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import { displaySx, TOUCH } from './bits.jsx';
import { T } from '../text.js';

// Laadscherm dat pas na 250 ms iets toont: een snelle lading geeft dan geen flits.
export function DelayedSpinner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 250);
    return () => clearTimeout(t);
  }, []);
  return (
    <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ minHeight: '100vh' }} role="status" aria-live="polite">
      {show ? (
        <>
          <CircularProgress size={32} />
          <Typography variant="body2" color="text.secondary">{T.loading}</Typography>
        </>
      ) : null}
    </Stack>
  );
}

// children: de knoppen; note: iets boven de titel (de demo).
export function MessagePage({ title, text, error, note, children }) {
  return (
    <Box component="main" sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
      <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, maxWidth: 480, border: 1, borderColor: 'divider' }}>
        {note}
        <Typography component="h1" sx={displaySx({ fontSize: '1.5rem', mb: 1 })}>{title}</Typography>
        <Typography variant="body2" color={error ? 'error.main' : 'text.secondary'} role={error ? 'alert' : undefined}>{text}</Typography>
        {children ? <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 3, flexWrap: 'wrap', ...TOUCH }}>{children}</Stack> : null}
      </Paper>
    </Box>
  );
}
