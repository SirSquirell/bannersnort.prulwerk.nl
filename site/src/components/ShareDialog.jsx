// "Share my clan": de deellink maken, kopiëren, vervangen en uitzetten. Wat een kijker ziet staat er vóór het aanzetten. Wat een
// bestaande link stopt, vraagt in hetzelfde venster eerst om een bevestiging.
import { useCallback, useEffect, useRef, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import { ErrorIcon, CopyIcon, ShareIcon, OpenInNewIcon, RetryIcon } from './icons.js';
import { displaySx, TOUCH, SR_ONLY } from './bits.jsx';
import { copyText } from './CopyDialog.jsx';
import { ApiError, AuthError, createShare, endShare, errorText, getShare, messageOf } from '../api.js';
import { forgetShare, isToken, knownShare, rememberShare, shareLink } from '../share.js';
import { T } from '../text.js';
import { isNum, shortDate } from '../format.js';

const S = T.share;

function Points({ title, items }) {
  return (
    <Box>
      <Typography variant="body2" component="h3" sx={{ fontWeight: 500, mb: 0.5 }}>{title}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 0.5 }}>
        {items.map((x) => <Typography component="li" variant="body2" color="text.secondary" key={x}>{x}</Typography>)}
      </Box>
    </Box>
  );
}

export default function ShareDialog({ open, mobile, clan, onClose }) {
  // phase: loading, failed, off of on. token is null als delen aan staat maar deze browser de link niet kent.
  const [state, setState] = useState({ phase: 'loading' });
  const [ask, setAsk] = useState(null); // 'renew' of 'end': de vraag die nu openstaat
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const field = useRef(null);

  const check = useCallback(async () => {
    try {
      const r = await getShare();
      if (typeof r.enabled !== 'boolean') throw new ApiError(500, errorText(500));
      if (!r.enabled) forgetShare();
      setState(r.enabled ? { phase: 'on', createdAt: r.createdAt, token: knownShare(r.createdAt) } : { phase: 'off' });
    } catch (e) {
      if (!(e instanceof AuthError)) setState({ phase: 'failed', message: messageOf(e) });
    }
  }, []);
  useEffect(() => {
    if (!open) return;
    setState({ phase: 'loading' });
    setAsk(null);
    setError('');
    setNote('');
    check();
  }, [open, check]);

  const run = async (job) => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      await job();
    } catch (e) {
      if (e instanceof AuthError) return;
      setError(messageOf(e));
      await check(); // zonder antwoord is niet zeker of de oude link nog werkt
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };
  const create = () => run(async () => {
    const { token } = await createShare();
    if (!isToken(token)) throw new ApiError(500, errorText(500));
    // Het tijdstip van de dienst hoort bij de link (zie share.js). Lukt dat niet, dan staat de link er wel maar onthouden we hem niet.
    const { createdAt } = await getShare().catch(() => ({}));
    if (isNum(createdAt)) rememberShare(token, createdAt);
    setState({ phase: 'on', token, createdAt });
    setNote(S.made);
  });
  const end = () => run(async () => {
    await endShare();
    forgetShare();
    setState({ phase: 'off' });
    setNote(S.ended);
  });

  const link = state.token ? shareLink(state.token) : '';
  const copy = async () => {
    const copying = copyText(link);
    try {
      if (!copying) throw new Error('no clipboard');
      await copying;
      setNote(S.copied);
    } catch {
      setNote(S.copyYourself);
      if (field.current) { field.current.focus(); field.current.select(); }
    }
  };
  const canSend = mobile && typeof navigator.share === 'function';
  // Sluit de speler het deelmenu, dan is dat geen fout.
  const send = () => navigator.share({ title: S.sendTitle(clan), url: link }).catch((e) => { if (e.name !== 'AbortError') copy(); });

  const close = () => { if (!busy) onClose(); };
  const plain = { variant: 'outlined', color: 'inherit', sx: { borderColor: 'border.main' }, disabled: busy };
  const main = { variant: 'contained', disableElevation: true, disabled: busy };

  let title = S.title;
  let body;
  let actions = <Button {...plain} onClick={close}>{T.closeLabel}</Button>;
  if (ask) {
    title = ask === 'renew' ? S.renewTitle : S.endTitle;
    body = <Typography variant="body2">{ask === 'renew' ? S.renewText : S.endText}</Typography>;
    actions = (
      <>
        <Button {...plain} key="cancel" autoFocus onClick={() => setAsk(null)}>{S.cancel}</Button>
        <Button {...main} key="go" onClick={ask === 'renew' ? create : end}>{busy ? S.busy : ask === 'renew' ? S.renew : S.end}</Button>
      </>
    );
  } else if (state.phase === 'loading') {
    body = <Typography variant="body2" color="text.secondary">{T.loading}</Typography>;
  } else if (state.phase === 'failed') {
    body = <Alert severity="error" icon={<ErrorIcon fontSize="inherit" />} role="alert">{state.message}</Alert>;
    actions = <>{actions}<Button {...main} startIcon={<RetryIcon />} onClick={() => { setState({ phase: 'loading' }); setError(''); check(); }}>{T.tryAgain}</Button></>;
  } else if (state.phase === 'off') {
    body = (
      <>
        <Typography variant="body2">{S.intro}</Typography>
        <Points title={S.seesHeading} items={S.sees} />
        <Points title={S.hiddenHeading} items={S.hidden} />
        <Typography variant="body2">{S.stops}</Typography>
      </>
    );
    actions = <>{actions}<Button {...main} key="create" onClick={create}>{busy ? S.busy : S.create}</Button></>;
  } else {
    body = (
      <>
        <Typography variant="body2">{link ? S.on : S.unknown}</Typography>
        {link ? (
          <>
            <TextField fullWidth size="small" label={S.linkLabel} value={link} inputRef={field} onFocus={(e) => e.target.select()}
              inputProps={{ readOnly: true, spellCheck: false }} InputProps={{ sx: { fontFamily: 'monospace', fontSize: '0.8125rem' } }} />
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {canSend ? <Button {...main} startIcon={<ShareIcon />} onClick={send}>{S.send}</Button> : null}
              <Button {...(canSend ? plain : main)} startIcon={<CopyIcon />} onClick={copy}>{S.copy}</Button>
              <Button color="inherit" startIcon={<OpenInNewIcon />} href={link} target="_blank" rel="noopener" sx={{ color: 'text.secondary' }}>
                {S.preview}<Box component="span" sx={SR_ONLY}>{` ${T.plans.newTab}`}</Box>
              </Button>
            </Stack>
          </>
        ) : null}
        {isNum(state.createdAt) ? <Typography variant="caption" color="text.secondary">{S.since(shortDate(state.createdAt))}</Typography> : null}
      </>
    );
    actions = (
      <>
        <Button color="inherit" disabled={busy} onClick={() => { setNote(''); setAsk('end'); }} sx={{ color: 'text.secondary', mr: 'auto' }}>{S.end}</Button>
        <Button {...plain} key="renew" onClick={() => { setNote(''); setAsk('renew'); }}>{S.renew}</Button>
        <Button {...plain} onClick={close}>{T.closeLabel}</Button>
      </>
    );
  }

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="sm" aria-labelledby="share-title" sx={TOUCH}>
      <DialogTitle id="share-title" component="h2" sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.25, pb: 1 })}>{title}</DialogTitle>
      <DialogContent>
        {/* De bovenruimte is voor het label van het veld, dat anders tegen de rand wegvalt. */}
        <Box sx={{ display: 'grid', gap: 2, pt: 0.5 }}>
          {error ? <Alert severity="error" icon={<ErrorIcon fontSize="inherit" />} role="alert">{error}</Alert> : null}
          {body}
          <Typography variant="body2" role="status" sx={{ fontWeight: 500, '&:empty': { display: 'none' } }}>{note}</Typography>
        </Box>
      </DialogContent>
      <DialogActions disableSpacing sx={{ px: 3, pb: 2.5, gap: 1, flexWrap: 'wrap' }}>{actions}</DialogActions>
    </Dialog>
  );
}
