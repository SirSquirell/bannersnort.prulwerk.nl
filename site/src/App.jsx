// De app: inloggen, laden, campagnes, look en de acht tabs.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Fade from '@mui/material/Fade';
import useMediaQuery from '@mui/material/useMediaQuery';
import { AppCtx } from './context.js';
import {
  DEMO, store, setOnExpired, AuthError, messageOf, getState, getCampaignState, getSession, getSessions, getNotes, deletePage, portraitUrl,
} from './api.js';
import { KITS, kitFromColors, pickLook, buildTheme, safeHex } from './theme/index.js';
import { loadDisplayFont } from './theme/fonts.js';
import { T } from './text.js';
import { obj, arr, txt, n, shortDate } from './format.js';
import { groupCampaigns, campaignKey, EARLIER, tierInfo } from './model.js';
import { useRefresh } from './refresh.js';
import { useNotes } from './useNotes.js';
import { planItems, onPlan, addPlan, tickPlan, clearPlans, saveText, mergeText, planText, gameDate } from './plan.js';
import { openPart, arriveAt } from './navigate.js';
import { NavDrawer, TopBar, PhoneNav, CampaignMenu, DemoNote, Footer, Notice } from './components/Shell.jsx';
import DeletePageDialog from './components/DeletePageDialog.jsx';
import { displaySx } from './components/bits.jsx';
import ErrorBoundary, { CrashPanel } from './components/ErrorBoundary.jsx';
import { RetryIcon } from './components/icons.js';
import Login from './views/Login.jsx';
import Now from './views/Now.jsx';
import Sessions from './views/Sessions.jsx';
import Realm from './views/Realm.jsx';
import Family from './views/Family.jsx';
import Companions from './views/Companions.jsx';
import Trade from './views/Trade.jsx';
import Plans from './views/Plans.jsx';
import History from './views/History.jsx';

const params = new URLSearchParams(window.location.search);
const GENERIC = { kit: KITS.generic, key: 'generic', via: 'generic' };

// Alleen in de demo: ?look=<sleutel>, ?seed=RRGGBB (&seed2=RRGGBB) en ?mode=light|dark.
function demoLook() {
  if (!DEMO) return null;
  const look = params.get('look');
  if (look && Object.hasOwn(KITS, look)) return { kit: KITS[look], key: look, via: 'param' };
  const hex = (v) => safeHex('#' + String(v || '').replace(/^#/, ''));
  const seed = hex(params.get('seed'));
  if (seed) return { kit: kitFromColors(seed, hex(params.get('seed2'))), key: 'unknown', via: 'param' };
  return null;
}
const OVERRIDE = demoLook();

function initialMode() {
  const q = params.get('mode');
  if (DEMO && (q === 'light' || q === 'dark')) return q;
  const saved = store.get('bs.mode');
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

const campaignStoreKey = () => 'bs.campaign.' + (DEMO ? 'demo' : store.get('bs.page') || 'page');

function campaignLabel(c) {
  const s = obj(c.latest);
  const who = [txt(s.clan, ''), txt(s.character, '')].filter(Boolean).join(' · ');
  const when = T.campaign.lastPlayed(shortDate(c.lastPlayed));
  if (c.key === EARLIER) return { primary: T.campaign.earlier, secondary: [who, when].filter(Boolean).join(' · ') };
  return { primary: who || T.campaign.label, secondary: when };
}

// Alleen sessies met een echte id: die id is een sleutel voor het laden en voor React.
const sessionList = (r) => arr(r.sessions).filter((s) => typeof s.id === 'string' && s.id);

const TABS = { now: Now, sessions: Sessions, realm: Realm, family: Family, companions: Companions, trade: Trade, plans: Plans, history: History };

// Laadscherm dat pas na 250 ms iets toont: een snelle lading geeft dan geen flits.
function DelayedSpinner() {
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

export default function App() {
  const [mode, setModeState] = useState(initialMode);
  const setMode = (m) => { setModeState(m); store.set('bs.mode', m); };
  const [phase, setPhase] = useState(() => (DEMO || store.get('bs.token') ? 'loading' : 'login'));
  const [loginMessage, setLoginMessage] = useState('');
  const [loginNotice, setLoginNotice] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Telt elke (her)start; de vangnetten beginnen dan opnieuw.
  const [attempt, setAttempt] = useState(0);
  const [look, setLook] = useState(OVERRIDE || GENERIC);
  const [page, setPage] = useState('now');
  const [sessions, setSessions] = useState([]);
  const [campKey, setCampKey] = useState(null);
  // portrait: de data:-URL van het portret, of null (zie portraitUrl in api.js).
  const [camp, setCamp] = useState({ data: null, lastUploadAt: 0, portrait: null });
  const [sessionData, setSessionData] = useState({});
  const { notes, saving, change: changeNotes, reset: resetNotes } = useNotes();
  // Getypte, nog niet bewaarde notities: { base, text, page }, met in base de tekst waar de speler vanaf typte. Ze blijven staan
  // op een andere tab en na een verlopen login, zolang het dezelfde pagina is.
  const draft = useRef(null);
  const [notice, setNotice] = useState(null); // { text, bad }: korte melding onder in beeld
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadError, setLoadError] = useState('');
  // Campagne wisselen: de shell blijft staan, alleen de inhoud wacht (switching) en komt daarna
  // zacht in beeld (de Fade om de tab).
  const [switching, setSwitching] = useState(false);
  const switchingRef = useRef(false);
  const latestRef = useRef(null); // antwoord van /v1/state zonder campagne
  const dataRef = useRef({});
  dataRef.current = sessionData;
  const campKeyRef = useRef(null);
  campKeyRef.current = campKey;
  // Telt elke start en elk uitloggen: een verversing die dan nog loopt, hoort bij de vorige stand en vervalt.
  const runRef = useRef(0);

  const campaigns = useMemo(() => groupCampaigns(sessions), [sessions]);
  const current = campaigns.find((c) => c.key === campKey) || null;
  const campSessions = current ? current.sessions : [];

  // Dezelfde look houdt hetzelfde object, anders bouwt elke upload het thema opnieuw.
  const applyLook = useCallback((l) => setLook((prev) => (OVERRIDE || (JSON.stringify(prev) === JSON.stringify(l) ? prev : l))), []);
  const remember = (id, data) => setSessionData((prev) => (prev[id] ? prev : { ...prev, [id]: data }));

  // Volledige upload van een campagne: uit de allerlaatste upload als die erbij hoort, anders apart.
  // Het portret komt mee uit /v1/state; de dienst laat het weg als het bij een andere campagne hoort.
  // Een losse sessie uit /v1/session heeft geen portret.
  const fetchCampaign = useCallback(async (c) => {
    const latest = latestRef.current;
    const latestData = latest && !latest.empty ? obj(latest.data) : null;
    const latestPortrait = latestData ? portraitUrl(latest.portrait) : null;
    if (!c) return { data: latestData, lastUploadAt: latest ? latest.lastUploadAt : 0, portrait: latestPortrait };
    if (latestData && campaignKey(obj(latestData.session).campaignId) === c.key) return { data: latestData, lastUploadAt: latest.lastUploadAt, portrait: latestPortrait };
    if (c.key === EARLIER) {
      const r = await getSession(c.latest.id);
      return { data: obj(r.data), lastUploadAt: c.lastPlayed, portrait: null };
    }
    const r = await getCampaignState(c.key);
    if (r.empty) return null;
    return { data: obj(r.data), lastUploadAt: c.lastPlayed || r.lastUploadAt, portrait: portraitUrl(r.portrait) };
  }, []);

  // De look wisselt pas als de data er is, samen met de inhoud. start() zet zelf vooraf al een look.
  const showCampaign = useCallback(async (c) => {
    let got = await fetchCampaign(c);
    let chosen = c;
    if (!got) {
      // Campagne bestaat niet (meer): terug naar de laatste upload.
      got = await fetchCampaign(null);
      chosen = null;
    }
    const data = got.data;
    if (!data || !data.snapshot) { setCamp({ data: null, lastUploadAt: 0, portrait: null }); setPhase('empty'); return; }
    const sid = obj(data.session).id;
    if (typeof sid === 'string') remember(sid, data);
    const snap = obj(data.snapshot);
    applyLook(pickLook(obj(snap.clan), obj(snap.hero)));
    setCampKey(chosen ? chosen.key : campaignKey(obj(data.session).campaignId));
    setCamp({ data, lastUploadAt: got.lastUploadAt, portrait: got.portrait });
    setPhase('ready');
  }, [fetchCampaign, applyLook]);

  const fail = (e) => {
    if (e instanceof AuthError) return; // onExpired zet het inlogscherm al neer
    setPhase('error');
  };

  const start = useCallback(async () => {
    runRef.current += 1;
    setPhase('loading');
    setAttempt((a) => a + 1);
    setSessionData({});
    setLoadError('');
    const pState = getState();
    const pSessions = getSessions();
    const pNotes = getNotes();
    [pState, pSessions, pNotes].forEach((p) => p.catch(() => {}));
    try {
      const list = sessionList(await pSessions);
      const groups = groupCampaigns(list);
      const saved = store.get(campaignStoreKey());
      const chosen = groups.find((g) => g.key === saved) || groups[0] || null;
      if (chosen) {
        const early = pickLook(chosen.latest, null);
        if (early.via === 'cultureId') applyLook(early);
      }
      setSessions(list);
      latestRef.current = obj(await pState);
      const nt = await pNotes;
      resetNotes(typeof nt.notes === 'string' ? nt.notes : '');
      if (draft.current && draft.current.page !== store.get('bs.page')) draft.current = null;
      await showCampaign(chosen);
    } catch (e) {
      fail(e);
    }
  }, [showCampaign, applyLook, resetNotes]);

  useEffect(() => {
    setOnExpired(() => {
      runRef.current += 1;
      resetNotes();
      setNotice(null);
      setLoginMessage(T.home.expired);
      setLoginNotice('');
      setDeleteOpen(false);
      setLook(GENERIC);
      setPhase('login');
    });
    if (phase === 'loading') start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Wat een ander scherm bij de notities bewaarde. Stil: lukt het niet, dan blijft staan wat er staat.
  const reloadNotes = useCallback(() => { changeNotes((t) => t, true).catch(() => {}); }, [changeNotes]);

  // Verversen (refresh.js): eerst alleen /v1/state. Pas bij een nieuwere upload ook de sessielijst, en dan alles in
  // één keer verwerken. Tab, onderdeel, scrollpositie, dialogen, filters en getypte notities staan in de tabs zelf en
  // blijven dus staan. Lukt een van de verzoeken niet, dan verandert er niets en komt de volgende ronde erop terug.
  const refresh = async () => {
    if (switchingRef.current) return;
    if (page === 'plans') reloadNotes();
    const run = runRef.current;
    const stale = () => run !== runRef.current || switchingRef.current;
    const latest = obj(await getState());
    const before = obj(latestRef.current);
    if (stale() || !obj(latest.data).snapshot || (!before.empty && !(latest.lastUploadAt > before.lastUploadAt))) return;
    if (phase === 'empty') { start(); return; } // de eerste upload is er: gewoon laden
    const list = sessionList(await getSessions());
    const data = obj(latest.data);
    const ses = obj(data.session);
    const loaded = typeof ses.id === 'string' ? { [ses.id]: data } : {};
    // Begon er net een nieuwe sessie, dan mist de vorige haar laatste upload nog.
    const old = obj(obj(before.data).session).id;
    const cached = obj(dataRef.current[old]);
    const ended = list.find((s) => s.id === old);
    if (old !== ses.id && ended && ended.updatedAt > cached.receivedAt) loaded[old] = obj((await getSession(old)).data);
    if (stale()) return;
    latestRef.current = latest;
    setSessions(list);
    setSessionData((prev) => ({ ...prev, ...loaded }));
    // Bekijkt de speler een andere campagne, dan blijft die staan.
    if (campaignKey(ses.campaignId) !== campKeyRef.current) return;
    applyLook(pickLook(obj(data.snapshot.clan), obj(data.snapshot.hero)));
    setCamp({ data, lastUploadAt: latest.lastUploadAt, portrait: portraitUrl(latest.portrait) });
  };
  useRefresh(!DEMO && (phase === 'ready' || phase === 'empty'), refresh);

  const pickCampaign = async (key) => {
    const c = campaigns.find((x) => x.key === key);
    if (!c || key === campKey) return;
    if (switchingRef.current) return;
    switchingRef.current = true;
    store.set(campaignStoreKey(), key);
    setLoadError('');
    setSwitching(true);
    try {
      await showCampaign(c);
    } catch (e) {
      fail(e);
    } finally {
      switchingRef.current = false;
      setSwitching(false);
    }
  };

  const loadSession = useCallback(async (id) => {
    if (dataRef.current[id]) return dataRef.current[id];
    const r = await getSession(id);
    const data = obj(r.data);
    remember(id, data);
    return data;
  }, []);

  // Haalt de sessies op die nog niet geladen zijn, één voor één (zuinig met de dienst).
  const loadAll = useCallback(async () => {
    if (loadingAll) return;
    setLoadingAll(true);
    setLoadError('');
    try {
      for (const s of campSessions) {
        if (!dataRef.current[s.id]) {
          // eslint-disable-next-line no-await-in-loop
          const data = await loadSession(s.id);
          dataRef.current = { ...dataRef.current, [s.id]: data };
        }
      }
    } catch (e) {
      if (!(e instanceof AuthError)) setLoadError(messageOf(e));
    }
    setLoadingAll(false);
  }, [campSessions, loadSession, loadingAll]);


  const signOut = (message = '') => {
    runRef.current += 1;
    resetNotes();
    draft.current = null;
    setNotice(null);
    store.del('bs.token');
    setLoginMessage('');
    setLoginNotice(message);
    setDeleteOpen(false);
    setLook(GENERIC);
    setSessions([]);
    setCamp({ data: null, lastUploadAt: 0, portrait: null });
    setPhase('login');
  };

  // Na het wissen: token en campagnekeuze weg, terug naar inloggen met een korte melding.
  const removePage = async () => {
    await deletePage();
    store.del(campaignStoreKey());
    store.del('bs.welcome');
    signOut(T.deletePage.done);
  };

  const go = (p) => { setPage(p); window.scrollTo(0, 0); };
  // Naar de plek van een melding of advies: { page, part, focus }. Met een onderdeel regelt Sections de focus.
  const [arrival, setArrival] = useState(null);
  const open = (to) => {
    setPage(to.page);
    if (to.part) openPart(to.page, to.part, to.focus);
    else setArrival({ focus: to.focus });
  };
  useLayoutEffect(() => { if (arrival) arriveAt(arrival.focus); }, [arrival]);
  const crashOut = DEMO ? null : () => signOut();
  const crashDelete = DEMO ? null : () => setDeleteOpen(true);

  // Inloggen en lege of mislukte stand: altijd de algemene look.
  const activeKit = phase === 'login' || phase === 'empty' || phase === 'error' ? KITS.generic : look.kit;
  // Vraagt het systeem om meer contrast, dan worden scheidingslijnen stevige lijnen (zie tokens.js).
  const moreContrast = useMediaQuery('(prefers-contrast: more)', { noSsr: true });
  const theme = useMemo(() => buildTheme(activeKit, mode, { moreContrast }), [activeKit, mode, moreContrast]);
  const mobile = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });

  useEffect(() => { loadDisplayFont(activeKit); }, [activeKit]);
  useEffect(() => {
    document.documentElement.lang = T.lang;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'theme-color'); document.head.appendChild(meta); }
    // Als app op het beginscherm kleurt dit de statusbalk: op de telefoon net als de kopbalk.
    const bar = mode === 'dark' || (mobile && phase === 'ready') ? 'paper' : 'default';
    meta.setAttribute('content', theme.palette.background[bar]);
  }, [theme, mode, mobile, phase]);

  const snap = obj(obj(camp.data).snapshot);
  const clanName = txt(obj(snap.clan).name, '');

  // De planlijst (plan.js). Met meer dan één campagne staat de clan bij elk plan: de notities gelden voor de hele pagina.
  const planClan = campaigns.length > 1 ? clanName : '';
  const items = useMemo(() => planItems(notes), [notes]);
  const planDone = (promise, text) => promise.then(
    () => { if (text) setNotice({ text }); },
    (e) => { if (!(e instanceof AuthError)) setNotice({ text: T.plans.notSaved(messageOf(e)), bad: true }); },
  );
  const plans = {
    items,
    saving,
    shared: Boolean(planClan),
    open: items.filter((x) => !x.done).length,
    has: (plan) => onPlan(items, plan, planClan),
    add: (plan) => planDone(changeNotes((t) => addPlan(t, plan, planClan, gameDate(snap))), T.plans.added),
    tick: (text, done) => planDone(changeNotes((t) => tickPlan(t, text, done))),
    clear: (texts) => planDone(changeNotes((t) => clearPlans(t, texts))),
    reload: reloadNotes,
  };
  // Bewaart het tekstvak. Wat er tijdens het bewaren bij getypt werd, gaat door op de bewaarde tekst.
  const saveNotes = async (sent) => {
    let result;
    const saved = planText(await changeNotes((t) => {
      result = saveText(t, sent.base, sent.text);
      return result.notes;
    }));
    const now = draft.current;
    if (now) draft.current = now.text === sent.text ? null : { ...now, base: saved, text: mergeText(sent.text, now.text, saved).text };
    return result;
  };
  useEffect(() => {
    document.title = phase === 'ready' && clanName ? `${clanName} · ${T.home.title}` : T.home.title;
  }, [phase, clanName]);

  let content;
  if (phase === 'login') {
    content = <Login message={loginMessage} notice={loginNotice} onLoggedIn={() => { setLoginMessage(''); setLoginNotice(''); start(); }} />;
  } else if (phase === 'loading') {
    content = <DelayedSpinner />;
  } else if (phase === 'empty' || phase === 'error') {
    content = (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2 }}>
        <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, maxWidth: 480, border: 1, borderColor: 'divider' }}>
          {DEMO ? <DemoNote /> : null}
          <Typography component="h1" sx={displaySx({ fontSize: '1.5rem', mb: 1 })}>{phase === 'empty' ? T.empty.title : T.home.title}</Typography>
          <Typography variant="body2" color={phase === 'error' ? 'error.main' : 'text.secondary'} role={phase === 'error' ? 'alert' : undefined}>
            {phase === 'empty' ? T.empty.text : T.loadingFailed}
          </Typography>
          {phase === 'error' || !DEMO ? (
            <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 3, flexWrap: 'wrap' }}>
              {phase === 'error' ? (
                <Button variant="contained" onClick={() => start()} startIcon={<RetryIcon />} disableElevation>{T.tryAgain}</Button>
              ) : null}
              {!DEMO ? <Button variant="outlined" color="inherit" onClick={() => signOut()} sx={{ borderColor: 'border.main' }}>{T.logOut}</Button> : null}
              {!DEMO ? <Button color="inherit" onClick={() => setDeleteOpen(true)} aria-haspopup="dialog" sx={{ color: 'text.secondary' }}>{T.deletePage.menu}</Button> : null}
            </Stack>
          ) : null}
        </Paper>
      </Box>
    );
  } else {
    const c = obj(snap.clan);
    const key = obj(snap.key);
    const tier = tierInfo(snap);
    const dayBit = Number.isFinite(key.day) ? T.dayUpper(n(Math.floor(key.day))) + (typeof key.date === 'string' && key.date ? ', ' + key.date : '') : null;
    const sub = [clanName || null, txt(c.kingdom, '') || null, dayBit].filter(Boolean).join(' · ');
    const Tab = TABS[page];
    const ctx = {
      snap, data: camp.data, look, sessions: campSessions, sessionData, loadSession, loadAll, loadingAll, loadError,
      notes, draft, saveNotes, plans, lastUploadAt: camp.lastUploadAt, currentSessionId: obj(obj(camp.data).session).id, portrait: camp.portrait, open,
    };
    const menu = <CampaignMenu campaigns={campaigns} current={campKey} onPick={pickCampaign} labelOf={campaignLabel} />;
    content = (
      <AppCtx.Provider value={ctx}>
        <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
          {mobile ? null : <NavDrawer page={page} go={go} snap={snap} lastUploadAt={camp.lastUploadAt} onSignOut={DEMO ? null : () => signOut()} onDelete={() => setDeleteOpen(true)} />}
          <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <TopBar mobile={mobile} page={page} mode={mode} setMode={setMode} lastUploadAt={camp.lastUploadAt} tier={tier} sub={sub} campaignMenu={menu} />
            <Box
              component="main"
              aria-busy={switching || undefined}
              sx={{
                p: { xs: 2, md: 3 }, pb: { xs: 'calc(88px + env(safe-area-inset-bottom))', md: 4 }, maxWidth: 1640, width: '100%', mx: 'auto', outline: 0,
                opacity: switching ? 0.4 : 1,
                pointerEvents: switching ? 'none' : undefined,
                transition: (t) => t.transitions.create('opacity', { duration: t.transitions.duration.leavingScreen, easing: t.transitions.easing.easeOut }),
              }}
            >
              {DEMO ? <DemoNote /> : null}
              {/* Na het laden en na een campagnewissel komt de inhoud zacht in beeld; tabs wisselen direct. */}
              <Fade key={campKey} in timeout={theme.transitions.duration.enteringScreen} easing={theme.transitions.easing.easeOut}>
                <div>
                  {/* Vangnet per tab: valt een tab om, dan blijven navigatie, Log out en Delete my page werken. */}
                  <ErrorBoundary key={`${page}|${attempt}`} fallback={<CrashPanel onRetry={() => start()} onSignOut={crashOut} onDelete={crashDelete} />}>
                    <Tab mobile={mobile} />
                  </ErrorBoundary>
                </div>
              </Fade>
              <Footer />
            </Box>
          </Box>
        </Box>
        {mobile ? <PhoneNav page={page} go={go} snap={snap} lastUploadAt={camp.lastUploadAt} onSignOut={DEMO ? null : () => signOut()} onDelete={() => setDeleteOpen(true)} campaigns={campaigns} current={campKey} onPick={pickCampaign} labelOf={campaignLabel} /> : null}
        <Notice notice={notice} onClose={() => setNotice(null)} mobile={mobile} />
      </AppCtx.Provider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* Vangnet om alle inhoud. Uitloggen en de wisdialoog staan erbuiten en werken dus altijd. */}
      <ErrorBoundary key={`${phase}|${attempt}`} fallback={<CrashPanel full onRetry={() => start()} onSignOut={crashOut} onDelete={crashDelete} />}>
        {content}
      </ErrorBoundary>
      {phase !== 'login' ? <DeletePageDialog open={deleteOpen} demo={DEMO} onClose={() => setDeleteOpen(false)} onConfirm={removePage} /> : null}
    </ThemeProvider>
  );
}
