// Startpagina: inloggen plus uitleg voor nieuwe spelers. Altijd in de algemene look.
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import { useTheme } from '@mui/material/styles';
import { Emblem } from '../components/Badge.jsx';
import { displaySx } from '../components/bits.jsx';
import { ErrorIcon, DoneIcon, InfoIcon } from '../components/icons.js';
import { rgba, imgUrl } from '../theme/index.js';
import { HAS_API, login, store, ApiError, errorText, messageOf } from '../api.js';
import { T } from '../text.js';

const H = T.home;

function pageFromHash() {
  const m = /c=([A-Za-z0-9]{16})/.exec(window.location.hash);
  return m ? m[1].toUpperCase() : store.get('bs.page') || '';
}

function Heading({ children, id }) {
  return <Typography component="h2" id={id} sx={displaySx({ fontSize: '1.125rem', lineHeight: 1.3, mb: 1 })}>{children}</Typography>;
}

export default function Login({ message, notice, onLoggedIn }) {
  const theme = useTheme();
  const [page, setPage] = useState(pageFromHash);
  const [pass, setPass] = useState('');
  const [error, setError] = useState(message || '');
  const [busy, setBusy] = useState(false);
  const home = imgUrl('home.jpg');
  // Het beeld komt zacht in beeld. Uit de cache is het soms al klaar voordat onLoad kan vuren.
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) setLoaded(true);
  }, []);
  const bgc = theme.palette.background.default;
  const p = theme.palette.primary.main;
  const fallback = `radial-gradient(120% 90% at 85% 30%, ${rgba(p, 0.28)} 0%, ${rgba(p, 0)} 60%), linear-gradient(160deg, ${theme.palette.badge.disc} 0%, ${bgc} 70%)`;

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    if (!HAS_API) { setError(H.serviceMissing); return; }
    const code = page.trim().toUpperCase();
    if (!code || !pass) { setError(H.fillBoth); return; }
    setBusy(true);
    try {
      const r = await login(code, pass);
      if (typeof r.token !== 'string' || !r.token) throw new ApiError(500, errorText(500));
      store.set('bs.token', r.token);
      store.set('bs.page', code);
      window.history.replaceState(null, '', window.location.pathname);
      onLoggedIn();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  const panel = { width: '100%', p: { xs: 3, md: 4 }, border: 1, borderColor: 'divider', bgcolor: 'background.paper' };

  return (
    <Box sx={{ position: 'relative', minHeight: '100vh', overflow: 'hidden', bgcolor: 'background.default', background: home ? undefined : fallback }}>
      {home ? (
        <Box component="img" ref={imgRef} src={home} alt="" onLoad={() => setLoaded(true)}
          sx={{
            position: 'fixed', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center right',
            opacity: loaded ? 1 : 0,
            transition: theme.transitions.create('opacity', { duration: theme.transitions.duration.standard, easing: theme.transitions.easing.easeOut }),
          }} />
      ) : null}
      <Box sx={{
        position: 'fixed', inset: 0,
        background: {
          xs: `linear-gradient(180deg, ${rgba(bgc, 0.55)} 0%, ${rgba(bgc, 0.92)} 55%)`,
          md: `linear-gradient(90deg, ${rgba(bgc, 0.94)} 0%, ${rgba(bgc, 0.85)} 36%, ${rgba(bgc, 0.25)} 70%, ${rgba(bgc, 0.1)} 100%)`,
        },
      }} />
      <Box component="main" sx={{
        position: 'relative', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center',
        px: { xs: 2, md: '6vw' }, py: { xs: 3, md: 6 },
      }}>
        <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 400px) minmax(0, 460px)' }, maxWidth: { xs: 480, lg: 'none' }, mx: { xs: 'auto', lg: 0 }, width: '100%' }}>
          <Paper component="form" onSubmit={submit} noValidate sx={panel} aria-labelledby="login-title">
            <Stack alignItems="center" spacing={1} sx={{ mb: 3, textAlign: 'center' }}>
              <Emblem size={96} />
              <Typography component="h1" id="login-title" sx={displaySx({ fontSize: '2rem', lineHeight: 1.1, mt: 1 })}>{H.title}</Typography>
              <Typography variant="body2" color="text.secondary">{H.tagline}</Typography>
              <Typography variant="body1" sx={{ pt: 1.5 }}>{H.what}</Typography>
              <Link href="?demo=1" variant="body2" sx={{ fontWeight: 500, '@media (pointer: coarse)': { minHeight: 44, display: 'inline-flex', alignItems: 'center' } }}>{H.viewExample}</Link>
            </Stack>
            {notice ? <Alert severity="success" icon={<DoneIcon fontSize="inherit" />} role="status" sx={{ mb: 2.5 }}>{notice}</Alert> : null}
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 500, mb: 0.5 }}>{H.loginHeading}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{H.loginHint}</Typography>
            <Stack spacing={2}>
              <TextField label={H.pageCode} name="page" value={page} onChange={(e) => setPage(e.target.value)} fullWidth
                inputProps={{ maxLength: 16, autoComplete: 'username', autoCapitalize: 'characters', spellCheck: 'false' }} />
              <TextField label={H.password} name="password" type="password" value={pass} onChange={(e) => setPass(e.target.value)} fullWidth autoFocus={Boolean(page)}
                inputProps={{ maxLength: 200, autoComplete: 'current-password' }} />
              {error ? <Alert severity="error" icon={<ErrorIcon fontSize="inherit" />} role="alert">{error}</Alert> : null}
              <Button type="submit" variant="contained" size="large" disableElevation fullWidth disabled={busy} sx={{ py: 1.25 }}>{H.logIn}</Button>
            </Stack>
          </Paper>

          <Paper component="section" sx={panel} aria-labelledby="start-title">
            <Heading id="start-title">{H.startHeading}</Heading>
            {H.notOpen ? <Alert severity="info" icon={<InfoIcon fontSize="inherit" />} sx={{ mb: 2 }}>{H.notOpen}</Alert> : null}
            <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, mb: 3, display: 'grid', gap: 1.5 }}>
              {H.steps.map(([step, more], i) => (
                <Stack component="li" key={i} direction="row" spacing={1.5} alignItems="flex-start">
                  <Avatar sx={{ width: 26, height: 26, fontSize: '0.8125rem', fontWeight: 500, bgcolor: 'tint.bg', color: 'tint.on', flexShrink: 0 }} aria-hidden="true">{i + 1}</Avatar>
                  <Box sx={{ pt: 0.25, minWidth: 0 }}>
                    <Typography variant="body2">{step}</Typography>
                    {more ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 0.25 }}>{more}</Typography> : null}
                    {i === H.steps.length - 1 ? (
                      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 0.5 }}>
                        {H.configPathLabel}{' '}
                        <Box component="code" sx={{ fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '0.75rem', overflowWrap: 'anywhere', color: 'text.primary' }}>{H.configPath}</Box>
                      </Typography>
                    ) : null}
                  </Box>
                </Stack>
              ))}
            </Box>
            <Heading id="privacy-title">{H.privacyHeading}</Heading>
            <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.75 }} aria-labelledby="privacy-title">
              {H.privacy.map((line, i) => <Typography component="li" variant="body2" color="text.secondary" key={i}>{line}</Typography>)}
            </Box>
            <Box component="footer" sx={{ mt: 3, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
                {H.readsAlong} <Link href="https://prulwerk.nl/" color="inherit">prulwerk.nl</Link>
              </Typography>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{H.notAffiliated}</Typography>
            </Box>
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}
