// Tab Chronicle: de hele campagne als één tijdlijn. Boven een grafiek, eronder de gebeurtenissen per sessie, nieuwste eerst. De
// streepjes in de grafiek zijn de rijen in de lijst; het getinte stuk is wat er nu van de lijst in beeld is.
// Vanaf 1400 pixels staan de details ernaast; daaronder klapt een rij open en gaat een sessie in een dialoog.
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import LineChart from '../components/LineChart.jsx';
import DetailDialog from '../components/DetailDialog.jsx';
import FilterDrawer from '../components/FilterDrawer.jsx';
import SessionDetail, { gapsOf, periodText, playedText } from '../components/SessionDetail.jsx';
import ShowAll from '../components/ShowAll.jsx';
import { CatChips, countCats } from '../components/EventLog.jsx';
import { EVENTS, EventDetail, EventRow, whenOf } from '../components/EventRow.jsx';
import { SectionCard, SmallButton, Empty, NUM, TOUCH, WIDE_UP } from '../components/bits.jsx';
import { useHeaderHeight } from '../components/useHeaderHeight.js';
import { CloseIcon, FilterIcon, GoIcon, RetryIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { arriveAt, choosePart, scrollUnderBars, takeArrival, usePart } from '../navigate.js';
import { T } from '../text.js';
import { isNum, str, yes, sum, n, plural, realDate, about } from '../format.js';
import { battleStats, eventText } from '../model.js';
import { timeline, missesSession, momentsOf, rowsOf, restOf, gainsOf, between, chartPoints, metricsOf, lineOf, yearsOf, nearest, pointAt, around, okDay } from '../chronicle.js';

const FIRST = 12; // zoveel rijen per sessie; de rest achter een knop
const STEP = 50;
const NOTE = { m: 0, px: 2, py: 1, borderTop: 1, borderColor: 'divider' };
const rowId = (gi, ri) => (ri < 0 ? `chronicle-${gi}` : `chronicle-${gi}-${ri}`);
const joinDots = (list) => list.filter(Boolean).join(' · ');

/* ---------------------------------------------------------------- lijst */

// Eén sessie: kop, rijen, wat er verder gebeurde en wat er ontbreekt.
const Group = memo(function Group({ gi, s, rows, rest, quiet, picked, headPicked, open, wide, reach, near, loading, onHead, onRow }) {
  const gains = gainsOf(s);
  const played = playedText(s);
  const notes = gapsOf(s);
  return (
    <Card component="section" aria-labelledby={rowId(gi, -1)} sx={{ height: 'auto' }}>
      <Box component="h3" sx={{ m: 0 }}>
        <ButtonBase id={rowId(gi, -1)} onClick={() => onHead(s.id)} data-day={okDay(s.end.day) ? s.end.day : undefined} aria-haspopup={wide ? undefined : 'dialog'} aria-pressed={wide ? headPicked : undefined}
          sx={(t) => ({
            width: '100%', minHeight: 56, px: 2, py: 1.25, gap: 1, textAlign: 'left', fontFamily: 'inherit',
            '&:hover': { bgcolor: 'action.hover' }, '&[aria-pressed=true]': { bgcolor: 'action.selected' },
            '&.Mui-focusVisible, &[data-arrived]:focus': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 },
          })}>
          <Box component="span" sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography component="span" sx={{ display: 'block', fontSize: '0.9375rem', fontWeight: 600, lineHeight: 1.35 }}>{periodText(s)}</Typography>
            <Typography component="span" variant="caption" sx={{ ...NUM, display: 'block', color: headPicked && wide ? 'text.primary' : 'text.secondary' }}>{joinDots([realDate(s.startedAt), played])}</Typography>
            {gains ? <Typography component="span" variant="body2" sx={{ ...NUM, display: 'block', mt: 0.25 }}>{gains}</Typography> : null}
          </Box>
          <GoIcon sx={{ fontSize: 20, color: 'text.secondary' }} aria-hidden="true" />
        </ButtonBase>
      </Box>
      {rows.length ? (
        <Box component="ul" sx={EVENTS}>
          <ShowAll items={rows} first={Math.max(FIRST, reach + 1)} step={STEP} label={periodText(s)}>
            {({ key, e }, i) => <EventRow key={key} id={rowId(gi, i)} rowKey={key} e={e} open={wide ? undefined : open.has(key)} picked={key === picked} onToggle={onRow} near={near} />}
          </ShowAll>
        </Box>
      ) : null}
      {s.omitted ? (
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2} sx={{ ...NOTE, ...TOUCH }}>
          <Typography variant="caption" color="text.secondary">{loading ? T.chronicle.loading : T.chronicle.omitted}</Typography>
          {loading ? null : <SmallButton onClick={() => onHead(s.id)} sx={{ borderColor: 'border.main', whiteSpace: 'nowrap', flexShrink: 0 }}>{T.chronicle.load}</SmallButton>}
        </Stack>
      ) : quiet || rest ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ ...NOTE, ...NUM }}>{[quiet, rest].filter(Boolean).join(' ')}</Typography>
      ) : null}
      {notes.map((x) => <Typography key={x} variant="caption" color="text.secondary" component="p" sx={NOTE}>{x}</Typography>)}
    </Card>
  );
});

/* ---------------------------------------------------------------- grafiek */

// De grafiek plakt boven de lijst en luistert zelf naar het scrollen: alleen hij tekent dan opnieuw, niet de lijst.
// spots: alle rijen en koppen op dag; chosen: de gekozen dag; onSpot(plek, focus).
function ChartPanel({ mobile, title, pts, range, spots, chosen, listRef, onSpot, version }) {
  const top = useHeaderHeight();
  const box = useRef(null);
  const [hover, setHover] = useState(null);
  const [band, setBand] = useState(null);
  const marks = useMemo(() => spots.filter((x) => x.ri >= 0).map((x) => x.day), [spots]);

  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const rows = listRef.current ? listRef.current.querySelectorAll('[data-day]') : [];
      const from = Math.max(0, box.current.getBoundingClientRect().bottom);
      // De rijen staan van boven naar onder: zoek de eerste onder de grafiek en de laatste in beeld.
      const first = (test) => {
        let low = 0;
        let high = rows.length;
        while (low < high) { const mid = (low + high) >> 1; if (test(rows[mid].getBoundingClientRect())) high = mid; else low = mid + 1; }
        return low;
      };
      const a = first((r) => r.bottom > from + 8);
      const b = first((r) => r.top > window.innerHeight - (mobile ? 64 : 0) - 8) - 1;
      const days = b >= a ? [Number(rows[a].dataset.day), Number(rows[b].dataset.day)].sort((x, y) => x - y) : null;
      setBand((was) => (was && days && was[0] === days[0] && was[1] === days[1] ? was : days));
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(look); };
    look();
    window.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', later); window.removeEventListener('resize', later); };
  }, [version, mobile, listRef]);

  const aim = hover === null ? null : nearest(spots, hover);
  const at = aim ? aim.day : chosen ? chosen.day : null;
  const point = at === null ? pts[pts.length - 1] : pointAt(pts, at);
  const spot = aim || chosen;
  const value = joinDots([(at === null ? null : spot.date) || (point && point.date), point && n(point.v), at !== null && spot.e ? eventText(spot.e) : null]);
  // Van oud naar nieuw, want naar rechts is later.
  const step = (key) => {
    if (!spots.length) return;
    setHover(null); // de muis kan nog op de grafiek staan
    const i = chosen ? spots.findIndex((x) => x.key === chosen.key) : -1;
    const to = { Home: spots.length - 1, End: 0, ArrowLeft: i + 1, ArrowDown: i + 1 }[key] ?? i - 1;
    onSpot(spots[Math.max(0, Math.min(spots.length - 1, to))], false);
  };
  return (
    <Box ref={box} data-sticky sx={{
      position: 'sticky', top, zIndex: 5, bgcolor: 'background.default', pb: 1, mb: -1,
      '@media (max-height: 560px)': { position: 'relative', top: 'auto' },
    }}>
      <Card sx={{ height: 'auto', px: { xs: 1, sm: 1.5 }, pt: 1, pb: 0.5 }}>
        <Typography variant="body2" noWrap sx={{ ...NUM, px: 0.5, fontWeight: 500 }}>{value}</Typography>
        <LineChart pts={pts} range={range} marks={marks} band={band} at={at} height={mobile ? 112 : 180}
          label={T.chronicle.aria(title, range.fromLabel, range.toLabel)} valueText={value}
          onHover={setHover} onPick={(day) => { const to = nearest(spots, day); if (to) onSpot(to, true); }} onStep={step} onEnter={() => onSpot(chosen || spots[0], true)} />
      </Card>
    </Box>
  );
}

// Eén keuzelijst; 'fief' hoort alleen bij een reeks per leengoed.
function Pick({ label, value, onChange, items, sx }) {
  return (
    <TextField select size="small" label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={sx}>
      {items.map(([id, name]) => <MenuItem key={id} value={id} sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere', '@media (pointer: coarse)': { minHeight: 44 } }}>{name}</MenuItem>)}
    </TextField>
  );
}

/* ---------------------------------------------------------------- tab */

function Totals({ list }) {
  const days = list.flatMap((s) => [s.start.day, s.end.day]).filter(okDay);
  const range = days.length ? Math.round(Math.max(...days) - Math.min(...days)) : null;
  const bs = battleStats(list.flatMap((s) => s.events));
  const played = about(sum(list, (s) => (isNum(s.updatedAt) && isNum(s.startedAt) ? s.updatedAt - s.startedAt : null)));
  const C = T.chronicle;
  return (
    <Typography variant="body2" color="text.secondary" sx={NUM}>
      {C.totals(plural(list.length, 'session'), range ? plural(range, 'campaignDay') : null, played)}
      {bs.count && !list.some((s) => s.omitted) ? ` · ${C.battles(plural(bs.count, 'battle'), n(bs.won), n(bs.lost))}` : null}
    </Typography>
  );
}

export default function Chronicle({ mobile }) {
  const C = T.chronicle;
  const { sessions, sessionData, chronicle: { answer, error, busy, asked }, loadChronicle } = useApp();
  const wide = useMediaQuery(WIDE_UP, { noSsr: true });

  // Pas ophalen als de tab open is, en daarna alleen als er een sessie bij kwam die we nog niet hebben. Na een fout niet
  // vanzelf nog eens: daar is de knop voor.
  const newest = sessions.length ? sessions[0].id : null;
  const missing = missesSession(sessions, answer, sessionData);
  useEffect(() => {
    if (busy || asked === newest || (answer && !missing)) return;
    loadChronicle(newest);
  }, [newest, answer, busy, asked, missing, loadChronicle]);

  /* ------------------------------ data */
  const list = useMemo(() => timeline(sessions, answer, sessionData), [sessions, answer, sessionData]);
  const moments = useMemo(() => momentsOf(list), [list]);
  const points = useMemo(() => chartPoints(list), [list]);
  const { metrics, fiefs } = useMemo(() => metricsOf(points), [points]);
  const counts = useMemo(() => ({ ...countCats(list.flatMap((s) => s.events)), moments: moments.size }), [list, moments]);

  const [metricId, setMetric] = useState(null);
  const [fiefName, setFief] = useState(null);
  const metric = metrics.find((m) => m.id === metricId) || metrics[0] || null;
  const fief = metric && metric.byFief ? (fiefs.includes(fiefName) ? fiefName : fiefs[0]) : null;
  const pts = useMemo(() => (metric ? lineOf(points, (p) => metric.get(p, fief)) : []), [points, metric, fief]);
  const title = metric ? (fief ? `${metric.label}: ${fief}` : metric.label) : '';
  const near = useCallback((e) => { const a = around(pts, e.day); return a && { ...a, label: title }; }, [pts, title]);
  const range = useMemo(() => {
    if (points.length < 2) return null;
    const [a, z] = [points[0], points[points.length - 1]];
    return z.day - a.day > 0 ? { from: a.day, to: z.day, years: yearsOf(points), fromLabel: a.date || C.axisStart, toLabel: z.date || C.axisDays(n(z.day - a.day)) } : null;
  }, [points, C]);

  /* ------------------------------ filter; de keuze blijft staan als je terugkomt op de tab (navigate.js) */
  const part = usePart('chronicle');
  const wanted = part && counts[part] ? part : 'moments';
  const filter = useDeferredValue(wanted);
  const [query, setQuery] = useState('');
  const needle = useDeferredValue(query.trim().toLowerCase());
  const [drawer, setDrawer] = useState(false);
  const plain = filter === 'moments' && !needle;
  const groups = useMemo(() => list.map((s, i) => ({ s, rows: rowsOf(s, filter, needle, moments), rest: plain ? restOf(s, moments) : null, note: between(s, list[i + 1]) }))
    .filter((g) => plain || g.rows.length), [list, filter, needle, moments, plain]);
  const found = useMemo(() => groups.reduce((c, g) => c + g.rows.length, 0), [groups]);
  // Alles waar de grafiek heen kan springen, nieuwste eerst: de rijen, en de kop van een sessie zonder rijen.
  const spots = useMemo(() => groups.flatMap(({ s, rows }, gi) => {
    const dated = rows.map(({ key, e }, ri) => ({ key, sid: s.id, gi, ri, day: e.day, date: whenOf(e), e })).filter((x) => okDay(x.day));
    return dated.length || !okDay(s.end.day) ? dated : [{ key: s.id, sid: s.id, gi, ri: -1, day: s.end.day, date: str(s.end.date) }];
  }), [groups]);

  /* ------------------------------ keuze */
  const [picked, setPicked] = useState(null); // sleutel van een rij, of de id van een sessie
  const [open, setOpen] = useState(() => new Set()); // uitgeklapte rijen (tot 1400 pixels)
  const [reach, setReach] = useState({}); // per sessie tot welke rij de lijst minstens open staat
  const [dialog, setDialog] = useState(null);
  const chosen = useMemo(() => {
    if (picked === null) return null;
    const spot = spots.find((x) => x.key === picked);
    if (spot) return spot;
    // Een event zonder bruikbare dag staat niet op de tijdas, maar is wel te openen.
    for (const { s, rows } of groups) {
      const row = rows.find((r) => r.key === picked);
      if (row) return { key: picked, sid: s.id, e: row.e, day: null, date: whenOf(row.e) };
    }
    return null;
  }, [picked, spots, groups]);
  const goTo = useRef(null);
  const listRef = useRef(null);

  const onRow = useCallback((key) => {
    setPicked(key);
    setOpen((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });
  }, []);
  const onHead = useCallback((id) => { setPicked(id); setDialog(id); }, []);
  const onSpot = (spot, focus) => {
    if (!spot) return;
    goTo.current = { id: rowId(spot.gi, spot.ri), focus };
    setPicked(spot.key);
    if (focus && spot.e) setOpen((was) => new Set(was).add(spot.key));
    if (spot.ri >= (reach[spot.sid] || 0)) setReach((r) => ({ ...r, [spot.sid]: spot.ri }));
  };
  useLayoutEffect(() => {
    const to = goTo.current;
    goTo.current = null;
    const el = to && document.getElementById(to.id);
    if (!el) return;
    if (to.focus) arriveAt(to.id); else scrollUnderBars(el);
  });
  useLayoutEffect(() => { if (takeArrival('chronicle', wanted)) arriveAt(); }, [wanted]);

  // Komt er bovenaan iets bij (events, of een melding), dan blijft wat je leest op zijn plek. Safari doet dat niet uit zichzelf, dus hier voor iedereen.
  const anchor = useRef(null);
  const was = useRef([list, error, busy]);
  if ([list, error, busy].some((x, i) => x !== was.current[i])) {
    was.current = [list, error, busy];
    const rows = listRef.current && listRef.current.getBoundingClientRect().top < 0 ? [...listRef.current.children] : [];
    const el = rows.find((x) => x.getBoundingClientRect().bottom > 0);
    anchor.current = el ? { el, bottom: el.getBoundingClientRect().bottom } : null;
  }
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (a && a.el.isConnected) window.scrollBy(0, a.el.getBoundingClientRect().bottom - a.bottom);
  }, [list, error, busy]);

  // Een ander filter of een andere zoekvraag: het begin van de lijst in beeld, als je daar voorbij gescrold was.
  const shownFor = useRef(filter + needle);
  useLayoutEffect(() => {
    if (shownFor.current === filter + needle) return;
    shownFor.current = filter + needle;
    setReach({});
    if (listRef.current && listRef.current.getBoundingClientRect().top < 0) scrollUnderBars(listRef.current);
  }, [filter, needle]);

  if (!list.length) return <Card sx={{ p: 2, height: 'auto' }}><Empty>{C.none}</Empty></Card>;

  /* ------------------------------ beeld */
  const chips = <CatChips counts={counts} extra={[['moments', C.moments]]} value={wanted} onChange={(c) => choosePart('chronicle', c)} />;
  const anyEvent = counts.all > 0;
  const search = anyEvent ? (
    <TextField size="small" type="search" placeholder={C.search} value={query} onChange={(e) => setQuery(e.target.value)} inputProps={{ 'aria-label': C.search, maxLength: 60 }}
      sx={{ flex: 1, minWidth: 0, maxWidth: { md: 320 }, '& input::-webkit-search-cancel-button': { display: 'none' } }}
      InputProps={query ? { endAdornment: <InputAdornment position="end"><IconButton size="small" edge="end" onClick={() => setQuery('')} aria-label={T.rel.clear}><CloseIcon sx={{ fontSize: 18 }} /></IconButton></InputAdornment> } : undefined} />
  ) : null;

  const main = (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ md: 'center' }} justifyContent="space-between" useFlexGap sx={{ gap: 2, ...TOUCH }}>
        <Box sx={{ minWidth: 0 }}><Totals list={list} /></Box>
        {metric && range ? (
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
            <Pick label={C.chart} value={metric.id} onChange={setMetric} items={metrics.map((m) => [m.id, m.label])} sx={{ flex: 1, minWidth: { xs: 0, md: 220 } }} />
            {fief ? <Pick label={C.fief} value={fief} onChange={setFief} items={fiefs.map((f) => [f, f])} sx={{ flex: 1, minWidth: { xs: 0, md: 160 }, maxWidth: 220 }} /> : null}
          </Stack>
        ) : null}
      </Stack>
      {range && pts.length > 1 ? (
        <ChartPanel mobile={mobile} title={title} pts={pts} range={range} spots={spots} chosen={chosen} listRef={listRef} onSpot={onSpot} version={groups} />
      ) : <Typography variant="body2" color="text.secondary">{metric && range ? C.noPoints : C.noChart}</Typography>}
      {error ? (
        <Alert severity="warning" role="alert" sx={TOUCH} action={<Button color="inherit" size="small" onClick={() => loadChronicle(newest)} disabled={busy} sx={{ whiteSpace: 'nowrap' }} startIcon={<RetryIcon sx={{ fontSize: 18 }} />}>{T.tryAgain}</Button>}>{error}</Alert>
      ) : null}
      {anyEvent ? (
        <Stack spacing={1} sx={TOUCH}>
          <Stack direction="row" spacing={1} alignItems="center">
            {search}
            {mobile ? (
              <Button variant="outlined" color="inherit" onClick={() => setDrawer(true)} aria-haspopup="dialog" startIcon={<FilterIcon />} sx={{ borderColor: 'border.main', flexShrink: 0 }}>
                {wanted === 'moments' ? C.moments : T.log.cats[wanted]}
              </Button>
            ) : null}
            <Typography variant="caption" color="text.secondary" role="status" sx={{ ...NUM, flexShrink: 0 }}>{plain ? '' : C.found(n(found))}</Typography>
          </Stack>
          {mobile ? null : chips}
          {plain && !mobile ? <Typography variant="caption" color="text.secondary">{C.momentsNote}</Typography> : null}
        </Stack>
      ) : null}
      {mobile ? (
        <FilterDrawer open={drawer} onClose={() => setDrawer(false)} done={C.show(plural(found, plain ? 'moment' : 'event'))} canClear={wanted !== 'moments'} onClear={() => choosePart('chronicle', 'moments')}>
          {chips}
          <Typography variant="caption" color="text.secondary">{C.momentsNote}</Typography>
        </FilterDrawer>
      ) : null}
      <Stack ref={listRef} spacing={1.5} sx={{ overflowAnchor: 'none' }}>
        {groups.map(({ s, rows, rest, note }, gi) => (
          <Box key={s.id}>
            <Group gi={gi} s={s} rows={rows} rest={rest} quiet={!plain || rows.length || s.unreadable ? null : s.events.length ? C.quiet : C.noEvents}
              picked={picked !== s.id && chosen && chosen.sid === s.id ? picked : null} headPicked={picked === s.id} open={open} wide={wide} reach={reach[s.id] || 0} near={near}
              loading={busy} onHead={onHead} onRow={onRow} />
            {note && plain ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, pt: 1.5, textAlign: 'center' }}>{note}</Typography> : null}
          </Box>
        ))}
        {groups.length ? null : <Card sx={{ p: 2, height: 'auto' }}><Empty>{C.noMatch}</Empty></Card>}
        {plain && answer && yes(answer.sessionLimit) ? <Typography variant="caption" color="text.secondary" component="p" sx={{ textAlign: 'center' }}>{C.sessionLimit}</Typography> : null}
      </Stack>
    </Stack>
  );

  const heading = (s) => ({ title: periodText(s), sub: joinDots([realDate(s.startedAt), okDay(s.start.day) && okDay(s.end.day) ? plural(Math.round(s.end.day - s.start.day), 'campaignDay') : null, playedText(s) && T.sessions.played(playedText(s))]) });
  if (!wide) {
    const s = list.find((x) => x.id === dialog);
    return (
      <>
        {main}
        <DetailDialog open={Boolean(s)} onClose={() => setDialog(null)} {...(s ? heading(s) : {})}>{s ? <SessionDetail s={s} near={near} /> : null}</DetailDialog>
      </>
    );
  }
  const s = list.find((x) => x.id === (chosen ? chosen.sid : picked)) || list[0];
  const h = heading(s);
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)' }}>
      {main}
      <Pane>
        {chosen && chosen.e ? (
          <SectionCard key={chosen.key} title={eventText(chosen.e)} subheader={whenOf(chosen.e)} titleId="chronicle-detail" sx={{ height: 'auto' }}>
            <Stack spacing={2} alignItems="flex-start">
              <Box sx={{ width: '100%' }}><EventDetail e={chosen.e} near={near} /></Box>
              <SmallButton onClick={() => setPicked(s.id)}>{C.openSession(h.title)}</SmallButton>
            </Stack>
          </SectionCard>
        ) : (
          <SectionCard key={s.id} title={h.title} subheader={h.sub} titleId="chronicle-detail" sx={{ height: 'auto' }}><SessionDetail s={s} near={near} /></SectionCard>
        )}
      </Pane>
    </Box>
  );
}

// Het paneel blijft staan terwijl je door de tijdlijn scrolt; is het hoger dan het scherm, dan scrolt het zelf.
function Pane({ children }) {
  const top = useHeaderHeight();
  return (
    <Box sx={{ position: 'sticky', overflowY: 'auto', '@media (max-height: 560px)': { position: 'static', maxHeight: 'none !important' } }} style={{ top: top + 16, maxHeight: `calc(100vh - ${top + 32}px)` }}>
      {children}
    </Box>
  );
}
