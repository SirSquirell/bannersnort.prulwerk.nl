// Vangnet: gaat er bij het tekenen toch iets mis (een upload met een onverwacht type), dan blijft
// de pagina niet wit. De melding is vaste tekst; de fout zelf komt nooit in beeld.
import { Component } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import { RetryIcon } from './icons.js';
import { displaySx } from './bits.jsx';
import { T } from '../text.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// De melding met de uitwegen. onSignOut en onDelete zijn null in de demo.
// full: schermvullend (de hele inhoud viel weg); anders past hij in het hoofdvlak naast de navigatie.
export function CrashPanel({ full, onRetry, onSignOut, onDelete }) {
  const panel = (
    <Paper elevation={0} role="alert" sx={{ p: { xs: 3, md: 4 }, maxWidth: 480, border: 1, borderColor: 'divider' }}>
      <Typography component={full ? 'h1' : 'h2'} sx={displaySx({ fontSize: '1.5rem', mb: 1 })}>{T.crash.title}</Typography>
      <Typography variant="body2" color="text.secondary">{T.crash.text}</Typography>
      <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 3, flexWrap: 'wrap' }}>
        <Button variant="contained" disableElevation onClick={onRetry} startIcon={<RetryIcon />}>{T.tryAgain}</Button>
        {onSignOut ? <Button variant="outlined" color="inherit" onClick={onSignOut} sx={{ borderColor: 'border.main' }}>{T.logOut}</Button> : null}
        {onDelete ? <Button color="inherit" onClick={onDelete} aria-haspopup="dialog" sx={{ color: 'text.secondary' }}>{T.deletePage.menu}</Button> : null}
      </Stack>
    </Paper>
  );
  if (!full) return panel;
  return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>{panel}</Box>;
}
