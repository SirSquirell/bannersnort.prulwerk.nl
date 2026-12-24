// Twee kaarten, zelf getekend in SVG: RouteMap (Recruiting tour en Your route) en WarMapCard (Realm, onderdeel War). Alles
// wordt op echte pixels getekend, zodat tekst en markers op elk scherm even groot blijven. Kleuren uit het thema; namen
// uit de data alleen als tekst. Zonder zoomen, slepen of animatie.
import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { SectionCard, NUM } from './bits.jsx';
import { T } from '../text.js';
import { n } from '../format.js';
import { dist } from '../route.js';
import { knownPlaces, KINDS } from '../places.js';
import { box, overlap, extent, fit, textWidth, shorten, cluster, placeLabels, nearest, isArrow, step } from '../mapview.js';

const inside = (p, { w, h }) => p.x >= 0 && p.y >= 0 && p.x <= w && p.y <= h;
const joinDots = (list) => list.filter(Boolean).join(' · ');

// Het vlak van een kaart. De hoogte volgt in CSS uit de vorm van de kaart en staat dus vast vóór het tekenen; children
// krijgt de gemeten maat in pixels.
function Frame({ ext, minHeight, maxHeight, children }) {
  const ref = useRef(null);
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const measure = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <Box ref={ref} sx={{ position: 'relative', overflow: 'hidden', bgcolor: 'background.default', maxHeight, minHeight, '& svg': { display: 'block', position: 'absolute' } }}
      style={{ width: '100%', aspectRatio: String(ext.dx / ext.dy) }}>
      {size && size.w > 60 && size.h > 60 ? children(size) : null}
    </Box>
  );
}

const Caption = ({ children }) => <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 0.75 }}>{children}</Typography>;

// Namen, met een rand in de kleur van het vlak zodat een lijn eronder de letters niet raakt.
function Labels({ list }) {
  const { palette, typography } = useTheme();
  return (
    <g data-layer="labels" fontFamily={typography.fontFamily} stroke={palette.background.default} strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" aria-hidden="true">
      {list.map((l, i) => (
        <text key={i} x={l.x} y={l.y} textAnchor={l.anchor} fontSize={l.size} fontWeight={l.strong ? 600 : 400} fill={l.strong ? palette.text.primary : palette.text.secondary}>{l.text}</text>
      ))}
    </g>
  );
}

// Waar je bent: een open ruit, zodat een plek eronder zichtbaar blijft.
const YOU = 9;
function You({ at }) {
  const { palette } = useTheme();
  const d = `M${at.x} ${at.y - YOU}l${YOU} ${YOU}l${-YOU} ${YOU}l${-YOU} ${-YOU}z`;
  return (
    <g data-layer="you" fill="none">
      <path d={d} stroke={palette.background.default} strokeWidth="5" />
      <path d={d} stroke={palette.text.primary} strokeWidth="2" />
    </g>
  );
}

/* ---------------------------------------------------------------- route */

const STOP = 22; // hoogte van een genummerde marker
const nrsOf = (g) => g.map((s) => s.nr).sort((a, b) => a - b).map((nr) => n(nr)).join(', ');
const mean = (list) => list.reduce((t, v) => t + v, 0) / list.length;

function drawRoute({ w, h }, ext, places, here, stops) {
  const at = fit(ext, w, h, 28);
  const boxOf = (g) => {
    const bw = g.length > 1 ? Math.max(STOP, textWidth(nrsOf(g), 12) + 12) : STOP;
    const x = mean(g.map((s) => s.px.x));
    return box({ x: Math.min(Math.max(x, bw / 2 + 4), w - bw / 2 - 4), y: mean(g.map((s) => s.px.y)) }, bw, STOP);
  };
  const groups = cluster(stops.map((s, i) => ({ ...s, nr: i + 1, px: at(s.at) })), boxOf).map((g) => {
    const b = boxOf(g);
    return { nrs: nrsOf(g), own: g, box: b, mid: { x: b.x + b.w / 2, y: b.y + b.h / 2 }, name: [...new Set(g.map((s) => s.name))].join(', ') };
  });
  const you = here ? at(here) : null;
  const youBox = you ? box(you, 2 * YOU + 2) : null;
  const youIn = you ? groups.find((g) => overlap(g.box, youBox)) || null : null;

  // Van jou naar stop 1, 2, ... Heen en terug over hetzelfde stuk is één lijn.
  const path = [you && !youIn ? you : null, ...stops.map((s, i) => groups.find((g) => g.own.some((x) => x.nr === i + 1)).mid)].filter(Boolean);
  const lines = path.slice(1).map((p, i) => [path[i], p])
    .filter(([a, b], i, all) => a !== b && !all.slice(0, i).some(([c, d]) => (c === a && d === b) || (c === b && d === a)));

  const marks = [...groups.map((g) => (g === youIn ? box(g.mid, g.box.w + 8, g.box.h + 8) : g.box)), ...(you && !youIn ? [youBox] : [])];
  const dots = places.map((p) => ({ ...p, px: at(p.at) })).map((p) => ({ ...p, mark: box(p.px, 6) }))
    .filter((p) => inside(p.px, { w, h }) && !marks.some((m) => overlap(m, p.mark, 1)));
  const labels = placeLabels([
    ...(you && !youIn ? [{ text: T.map.you, size: 12, strong: true, must: true, mark: youBox }] : []),
    ...groups.map((g) => ({ text: g === youIn ? T.map.youAt(shorten(g.name)) : shorten(g.name), size: 12, strong: true, must: true, mark: g === youIn ? box(g.mid, g.box.w + 8, g.box.h + 8) : g.box })),
    ...dots.slice().sort((a, b) => (b.type === 'town') - (a.type === 'town')).map((p) => ({ text: shorten(p.name), size: 11, gap: 5, mark: p.mark })),
  ], { w, h, taken: [...marks, ...dots.map((p) => p.mark)], lines });
  return { groups, you, youIn, lines, dots, labels };
}

function RouteSvg({ size, ext, places, here, stops, label }) {
  const { palette, typography } = useTheme();
  const v = useMemo(() => drawRoute(size, ext, places, here, stops), [size, ext, places, here, stops]);
  return (
    <svg width={size.w} height={size.h} role="img" aria-label={label}>
      <g data-layer="dots" fill={palette.border.main}>{v.dots.map((p, i) => <circle key={i} cx={p.px.x} cy={p.px.y} r="2.5" />)}</g>
      <g stroke={palette.primary.main} strokeWidth="2" strokeDasharray="6 4">{v.lines.map(([a, b], i) => <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />)}</g>
      <g data-layer="stops">
        {v.groups.map((g) => (
          <g key={g.nrs}>
            {g === v.youIn ? <rect x={g.box.x - 4} y={g.box.y - 4} width={g.box.w + 8} height={g.box.h + 8} rx={STOP / 2 + 4} fill={palette.background.default} stroke={palette.text.primary} strokeWidth="2" /> : null}
            <rect x={g.box.x} y={g.box.y} width={g.box.w} height={g.box.h} rx={STOP / 2} fill={palette.primary.main} />
            <text x={g.mid.x} y={g.mid.y + 4.5} textAnchor="middle" fontSize="12" fontWeight="600" fontFamily={typography.fontFamily} fill={palette.primary.contrastText}>{g.nrs}</text>
          </g>
        ))}
      </g>
      {v.you && !v.youIn ? <You at={v.you} /> : null}
      <Labels list={v.labels} />
    </svg>
  );
}

// here: je eigen plek of null; stops: [{ name, at }] op volgorde. De nummers zijn die van de lijst eronder, en die lijst
// is de volledige bron.
export function RouteMap({ snap, here, stops }) {
  const places = useMemo(() => knownPlaces(snap), [snap]);
  const ext = useMemo(() => extent([...stops.map((s) => s.at), ...(here ? [here] : [])], 100), [stops, here]);
  return (
    <Box>
      <Frame ext={ext} minHeight={180} maxHeight={{ xs: 230, sm: 260 }}>
        {(size) => (
          <RouteSvg size={size} ext={ext} places={places} here={here} stops={stops} label={T.map.routeAria(Boolean(here), stops.map((s, i) => ({ nr: n(i + 1), name: s.name })))} />
        )}
      </Frame>
      <Caption>{T.map.straight}</Caption>
    </Box>
  );
}

/* ---------------------------------------------------------------- steden en kastelen */

// Eén plek. Stad rond, kasteel vierkant. De soort is ook zonder kleur te zien: van jou gevuld met een rand eromheen, je
// rijk gevuld, in oorlog open met een dikke rand, de rest klein.
function Mark({ kind, type, x, y, r }) {
  const { palette } = useTheme();
  const shape = (size, props) => (type === 'castle'
    ? <rect x={x - size * 0.9} y={y - size * 0.9} width={size * 1.8} height={size * 1.8} {...props} />
    : <circle cx={x} cy={y} r={size} {...props} />);
  if (kind === 'mine') return <>{shape(r + 3.5, { fill: palette.background.default, stroke: palette.primary.main, strokeWidth: 1.5 })}{shape(r, { fill: palette.primary.main })}</>;
  if (kind === 'own') return shape(r, { fill: palette.primary.main });
  if (kind === 'war') return shape(r - 0.5, { fill: palette.background.default, stroke: palette.error.main, strokeWidth: 2.25 });
  if (kind === 'other') return shape(r * 0.65, { fill: palette.border.main });
  return shape(r, { fill: palette.text.secondary }); // alleen de vorm, voor de legenda
}
const markSize = (kind, r) => 2 * (kind === 'mine' ? r + 4.25 : kind === 'other' ? r * 0.65 : r + 0.75);

const placeLine = (p) => joinDots([p.type ? T.map.types[p.type] : null, p.clan, p.kingdom === false ? T.map.noKingdom : p.kingdom || T.map.unknownKingdom]);

const TAP = 44; // zo ver mag een vinger ernaast zitten
const POINT = 20; // en een muis

function drawWar({ w, h }, ext, places, here) {
  const small = w < 600;
  const r = small ? 4 : 5.5;
  const at = fit(ext, w, h, small ? 14 : 28);
  const points = places.map((p) => at(p.at));
  const you = here ? at(here) : null;
  const marks = places.map((p, i) => box(points[i], markSize(p.kind, r)));
  const youBox = you ? box(you, 2 * YOU + 2) : null;
  // Namen: jij, dan je eigen plekken, dan de steden van je vijanden, je rijk en de rest. Op de telefoon alleen de
  // eerste drie, van een ander alleen steden.
  const rank = (p) => (p.kind === 'mine' ? 0 : p.type === 'castle' ? 9 : p.kind === 'war' ? 1 : p.kind === 'own' ? 2 : 3);
  const labels = placeLabels([
    ...(you ? [{ text: T.map.you, size: 12, strong: true, must: true, mark: youBox }] : []),
    ...places.map((p, i) => ({ p, i, rank: rank(p) })).filter((x) => x.rank <= (small ? 1 : 3)).sort((a, b) => a.rank - b.rank)
      .map(({ p, i }) => ({ text: shorten(p.name), size: p.kind === 'mine' ? 12 : 11, strong: p.kind === 'mine', gap: p.kind === 'mine' ? 0 : 2, mark: marks[i] })),
  ], { w, h, taken: [...marks, ...(you ? [youBox] : [])] });
  return { r, points, you, labels };
}

// De plekken zelf; los van de aanwijzer, zodat bewegen met de muis niet alles opnieuw tekent.
const WarMarks = memo(function WarMarks({ places, points, r, id, picked }) {
  return KINDS.slice().reverse().map((kind) => places.map((p, i) => (p.kind === kind ? (
    <g key={i} role="option" id={`${id}-${i}`} aria-selected={i === picked} data-kind={kind}
      aria-label={[p.name, placeLine(p), T.map.kinds[kind]].join(', ')}>
      <Mark kind={kind} type={p.type} x={points[i].x} y={points[i].y} r={r} />
    </g>
  ) : null)));
});

// Voor het toetsenbord is de kaart één keuzelijst (listbox): één tabstop, en een pijltje gaat naar de dichtstbijzijnde plek in
// die richting. Met muis of vinger telt de dichtstbijzijnde plek.
function WarSvg({ size, ext, places, here, label, picked, onPick, onHover, hover }) {
  const { palette } = useTheme();
  const id = useId();
  const v = useMemo(() => drawWar(size, ext, places, here), [size, ext, places, here]);
  const find = (e, limit) => {
    const b = e.currentTarget.getBoundingClientRect();
    return nearest(v.points, { x: e.clientX - b.left, y: e.clientY - b.top }, limit);
  };
  // Zonder keuze begint het toetsenbord bij je eigen plek die het dichtst bij je party ligt, anders het midden.
  const start = () => {
    const from = v.you || { x: size.w / 2, y: size.h / 2 };
    const own = places.some((p) => p.kind === 'mine');
    return nearest(v.points.map((p, i) => (own && places[i].kind !== 'mine' ? { x: Infinity, y: 0 } : p)), from, Infinity);
  };
  const keys = (e) => {
    if (!isArrow(e.key)) return;
    e.preventDefault();
    onHover(-1);
    onPick(picked < 0 ? start() : step(v.points, picked, e.key));
  };
  const on = hover >= 0 ? hover : picked;
  return (
    <Box component="svg" width={size.w} height={size.h} role="listbox" tabIndex={0} aria-label={label} aria-activedescendant={picked >= 0 ? `${id}-${picked}` : undefined}
      onClick={(e) => onPick(find(e, e.nativeEvent.pointerType === 'mouse' ? POINT : TAP))}
      onPointerMove={(e) => { if (e.pointerType === 'mouse') onHover(find(e, POINT)); }}
      onPointerLeave={() => onHover(-1)}
      onFocus={(e) => { if (picked < 0 && e.currentTarget.matches(':focus-visible')) onPick(start()); }}
      onKeyDown={keys}
      sx={{ outline: 'none', cursor: hover >= 0 ? 'pointer' : 'default', WebkitTapHighlightColor: 'transparent', '&:focus-visible': { outline: `2px solid ${palette.primary.main}`, outlineOffset: -2 } }}>
      <WarMarks places={places} points={v.points} r={v.r} id={id} picked={picked} />
      {v.you ? <You at={v.you} /> : null}
      {on >= 0 ? <circle data-layer="picked" cx={v.points[on].x} cy={v.points[on].y} r={v.r + 8} fill="none" stroke={palette.text.primary} strokeWidth="2" /> : null}
      <Labels list={v.labels} />
    </Box>
  );
}

// Een regel in de legenda; zonder soort en vorm is het je eigen plek.
function Key({ kind, type, children }) {
  return (
    <Stack direction="row" alignItems="center" spacing={0.75}>
      <svg width="20" height="20" aria-hidden="true">{type ? <Mark kind={kind} type={type} x={10} y={10} r={5.5} /> : <You at={{ x: 10, y: 10 }} />}</svg>
      <Typography variant="caption" sx={NUM}>{children}</Typography>
    </Stack>
  );
}

// map: de uitkomst van warMap; here: je eigen plek of null.
export function WarMapCard({ map, here }) {
  const { places, counts } = map;
  const M = T.map;
  // De keuze op sleutel, zodat hij een verversing overleeft.
  const [picked, setPicked] = useState(null);
  const [hover, setHover] = useState(-1);
  const at = picked === null ? -1 : places.findIndex((p) => p.key === picked);
  const p = places[hover] || places[at] || null;
  const ext = useMemo(() => extent(places.map((x) => x.at), 100), [places]);
  const kinds = KINDS.filter((k) => counts[k]);
  // Ligt je party buiten het gebied van de steden en kastelen, dan staat hij niet op de kaart.
  const you = here && Math.abs(here.x - ext.cx) <= ext.dx / 2 && Math.abs(here.y - ext.cy) <= ext.dy / 2 ? here : null;
  return (
    <SectionCard title={M.heading} subheader={M.count(places.length, n(places.length))} noPad titleId="card-map">
      <Stack direction="row" useFlexGap sx={{ px: 2, pb: 1, columnGap: 2, rowGap: 0.25, flexWrap: 'wrap' }}>
        {kinds.map((k) => <Key key={k} kind={k} type="town">{`${M.kinds[k]} ${n(counts[k])}`}</Key>)}
        {['town', 'castle'].filter((t) => places.some((x) => x.type === t)).map((t) => <Key key={t} type={t}>{M.types[t]}</Key>)}
        {you ? <Key>{M.you}</Key> : null}
      </Stack>
      <Frame ext={ext} minHeight={200} maxHeight={{ xs: 380, sm: 540 }}>
        {(size) => (
          <WarSvg size={size} ext={ext} places={places} here={you} picked={at} hover={places[hover] ? hover : -1}
            onPick={(i) => setPicked(i < 0 ? null : places[i].key)} onHover={setHover}
            label={`${M.warAria(n(places.length), kinds.map((k) => `${n(counts[k])} ${M.kindsLower[k]}`))} ${M.keys}`} />
        )}
      </Frame>
      {/* Vaste regel in plaats van een tooltip: die zou op een telefoon onder je duim vallen. Altijd twee regels hoog. */}
      <Box sx={{ px: 2, py: 1, minHeight: 58, borderTop: 1, borderColor: 'divider' }}>
        {p ? (
          <>
            <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{joinDots([p.name, M.kinds[p.kind]])}</Typography>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{placeLine(p)}</Typography>
          </>
        ) : <Typography variant="body2" color="text.secondary">{M.hint}</Typography>}
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>{M.plain}</Typography>
    </SectionCard>
  );
}
