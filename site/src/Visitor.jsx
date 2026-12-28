// De site zoals iemand met een deellink hem ziet: de stand van een andere clan, alleen lezen. Eén verzoek bij het openen, en niets
// van de kijker zelf doet mee: het inlogtoken gaat niet mee, en zijn opslag wordt niet gelezen of beschreven, behalve om te
// zien of hij een eigen pagina heeft om naar terug te gaan.
import { useCallback, useEffect, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { AppCtx } from './context.js';
import { ApiError, DEMO, errorText, getShared, messageOf, portraitUrl, store } from './api.js';
import { pickLook } from './theme/index.js';
import { GENERIC, OVERRIDE, useSiteTheme } from './useSiteTheme.js';
import { T } from './text.js';
import { obj, str, txt, wholeDay } from './format.js';
import { kingdomLine, tierInfo } from './model.js';
import { openPart } from './navigate.js';
import { NavDrawer, TopBar, PhoneNav, DemoNote, Footer } from './components/Shell.jsx';
import { DelayedSpinner, MessagePage } from './components/FullPage.jsx';
import ErrorBoundary, { CrashPanel } from './components/ErrorBoundary.jsx';
import { RetryIcon } from './components/icons.js';
import Now from './views/Now.jsx';
import Realm from './views/Realm.jsx';
import Clan from './views/Clan.jsx';
import Trade from './views/Trade.jsx';

const S = T.shared;
const TABS = { now: Now, realm: Realm, clan: Clan, trade: Trade };

// Zonder fragment laadt de browser de pagina opnieuw: de eigen pagina van wie is ingelogd, anders de startpagina.
const HOME = DEMO ? '?demo=1' : './';
const homeLabel = () => (DEMO ? S.toExample : store.get('bs.token') ? S.toOwn : S.getIt);

// Boven elke tab: wiens clan dit is, van welke dag, en over wie "you" gaat. Zo hoeft geen enkele andere tekst dubbel.
function VisitorBar({ clan, hero, day }) {
  return (
    <Paper component="aside" aria-label={S.label} elevation={0}
      sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 2, px: 2, py: 1, mb: { xs: 1.5, md: 2 }, border: 1, borderColor: 'divider' }}>
      <Typography variant="body2" sx={{ flex: '1 1 260px', minWidth: 0, overflowWrap: 'anywhere' }}>
        {/* bdi: een naam in een schrift van rechts naar links verschuift de vaste tekst eromheen niet. */}
        <Box component="bdi" sx={{ fontWeight: 700 }}>{clan || S.someClan}</Box>{`. ${S.readOnly(day)} ${S.you[0]}`}<bdi>{hero}</bdi>{S.you[1]}
      </Typography>
      <Link href={HOME} variant="body2" sx={{ fontWeight: 500, '@media (pointer: coarse)': { minHeight: 44, my: -1, display: 'inline-flex', alignItems: 'center' } }}>{homeLabel()}</Link>
    </Paper>
  );
}

export default function Visitor({ token }) {
  // phase: loading, gone (de link bestaat niet of niet meer), empty, error of ready.
  const [state, setState] = useState({ phase: token ? 'loading' : 'gone' });
  const [page, setPage] = useState('now');
  const { phase, snap, look } = state;

  const load = useCallback(async () => {
    if (!token) return;
    setState({ phase: 'loading' });
    try {
      const r = await getShared(token);
      if (r.empty === true) { setState({ phase: 'empty' }); return; }
      const s = obj(obj(r.data).snapshot);
      if (!Object.keys(s).length) throw new ApiError(500, errorText(500));
      setState({ phase: 'ready', snap: s, look: OVERRIDE || pickLook(obj(s.clan), obj(s.hero)), day: wholeDay(r.lastUploadAt), portrait: portraitUrl(r.portrait) });
    } catch (e) {
      setState(e.status === 404 ? { phase: 'gone' } : { phase: 'error', message: messageOf(e) });
    }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const ready = phase === 'ready';
  const { theme, mode, setMode, mobile } = useSiteTheme((ready ? look : GENERIC).kit, { ready, keep: false });
  const clan = str(obj(obj(snap).clan).name);
  useEffect(() => { document.title = clan ? `${clan} · ${T.home.title}` : T.home.title; }, [clan]);

  const home = <Button variant="outlined" color="inherit" href={HOME} sx={{ borderColor: 'border.main' }}>{homeLabel()}</Button>;
  const again = <Button variant="contained" disableElevation startIcon={<RetryIcon />} onClick={load}>{T.tryAgain}</Button>;

  let content;
  if (phase === 'loading') content = <DelayedSpinner />;
  else if (phase === 'gone') content = <MessagePage title={S.goneTitle} text={S.goneText}>{home}</MessagePage>;
  else if (phase === 'empty') content = <MessagePage title={T.empty.title} text={S.emptyText}>{home}</MessagePage>;
  else if (phase === 'error') content = <MessagePage title={S.failedTitle} text={state.message} error>{again}{home}</MessagePage>;
  else {
    const go = (p) => { setPage(p); window.scrollTo(0, 0); };
    const open = (to) => { setPage(to.page); openPart(to.page, to.part, to.focus, to.pick); };
    const Tab = TABS[page];
    const nav = { visitor: true, page, go, snap, day: state.day };
    content = (
      <AppCtx.Provider value={{ visitor: true, snap, data: { snapshot: snap }, portrait: state.portrait, open }}>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
          {mobile ? null : <NavDrawer {...nav} />}
          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <TopBar mobile={mobile} page={page} mode={mode} setMode={setMode} tier={tierInfo(snap)} sub={[clan, kingdomLine(snap)].filter(Boolean).join(' · ')} />
            <Box component="main" sx={{ p: { xs: 2, md: 3 }, pb: { xs: 'calc(88px + env(safe-area-inset-bottom))', md: 4 }, maxWidth: 1640, width: '100%', mx: 'auto', outline: 0 }}>
              {DEMO ? <DemoNote visitor /> : null}
              <VisitorBar clan={clan} hero={txt(obj(snap.hero).name, S.owner)} day={state.day} />
              <ErrorBoundary key={page} fallback={<CrashPanel onRetry={load} />}><Tab mobile={mobile} /></ErrorBoundary>
              <Footer visitor />
            </Box>
          </Box>
        </Box>
        {mobile ? <PhoneNav {...nav} /> : null}
      </AppCtx.Provider>
    );
  }
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <ErrorBoundary key={phase} fallback={<MessagePage title={T.crash.title} text={T.crash.text}>{home}</MessagePage>}>{content}</ErrorBoundary>
    </ThemeProvider>
  );
}
