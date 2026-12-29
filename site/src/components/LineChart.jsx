// Lijngrafiek van één reeks op de tijdas van Chronicle. Tekent op de echte breedte, zodat tekst op elk scherm even groot
// blijft. Voor het toetsenbord is hij één schuifregelaar: pijltjes, Home en End gaan langs de momenten, Enter opent er een.
// Een schermlezer leest bij elke stap de datum en de waarde voor. Zonder animatie.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { isNum, n, short } from '../format.js';
import { pointAt } from '../chronicle.js';

const R = 12;
const TOP = 10;
const AXIS = 20;
const LANE = 9; // strook onder de lijn met een streepje per moment

// De lijn als pad. Punten die binnen een halve pixel van het vorige liggen, zie je niet en vallen weg.
function pathOf(pts, X, Y) {
  let d = '';
  let px = -9;
  let py = -9;
  pts.forEach((p, i) => {
    const x = X(p.day);
    const y = Y(p.v);
    const move = !i || p.cut;
    if (!move && i < pts.length - 1 && Math.abs(x - px) < 0.5 && Math.abs(y - py) < 0.5) return;
    // h0: ook een los punt tussen twee gaten blijft zo zichtbaar.
    d += `${move ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}${move ? 'h0' : ''}`;
    px = x;
    py = y;
  });
  return d;
}

// Alles wat niet meebeweegt met de aanwijzer of het scrollen.
const Plot = memo(function Plot({ W, H, g, pts, marks, range }) {
  const { palette, typography } = useTheme();
  const ch = palette.chart;
  const text = { fill: palette.text.secondary, fontSize: 12, fontFamily: typography.fontFamily };
  const last = pts[pts.length - 1];
  const lane = useMemo(() => [...new Set(marks.map((d) => Math.round(g.X(d))))].map((x) => `M${x} ${H - AXIS - LANE + 2}v${LANE - 3}`).join(''), [marks, g, H]);
  // Een jaar alleen als er plek voor is; past er geen enkel, dan het begin en het eind.
  let free = g.L;
  const years = range.years.filter((y) => {
    const x = g.X(y.day);
    if (x < free || x > W - R - 32) return false;
    free = x + 44;
    return true;
  });
  return (
    <>
      {g.ticks.map((t) => (
        <g key={t.y}>
          <line x1={g.L} x2={W - R} y1={t.y} y2={t.y} stroke={ch.grid} strokeWidth="1" />
          {t.label ? <text x={g.L - 6} y={t.y + 4} textAnchor="end" {...text}>{t.label}</text> : null}
        </g>
      ))}
      {years.map((y) => (
        <g key={y.day}>
          <line x1={g.X(y.day)} x2={g.X(y.day)} y1={TOP} y2={H - AXIS + 4} stroke={ch.grid} strokeWidth="1" />
          <text x={g.X(y.day) + 3} y={H - 4} {...text}>{y.label}</text>
        </g>
      ))}
      {years.length ? null : (
        <>
          <text x={g.L} y={H - 4} {...text}>{range.fromLabel}</text>
          <text x={W - R} y={H - 4} textAnchor="end" {...text}>{range.toLabel}</text>
        </>
      )}
      {g.limit === null ? null : <line data-layer="limit" x1={g.L} x2={W - R} y1={g.limit} y2={g.limit} stroke={palette.error.main} strokeWidth="1.5" strokeDasharray="5 4" />}
      <path d={lane} stroke={palette.text.secondary} strokeWidth="1.5" fill="none" />
      <path d={g.d} fill="none" stroke={ch.line} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={g.X(last.day)} cy={g.Y(last.v)} r="3.5" fill={ch.line} />
    </>
  );
});

// pts: { day, v, cut }; range: { from, to, years, fromLabel, toLabel }; marks: dagen van de momenten in de lijst; band: de
// dagen die in de lijst in beeld zijn; limit: een grenswaarde als streepjeslijn, altijd in beeld; at: de gekozen dag; onHover(dag of null), onPick(dag), onStep(toets), onEnter().
export default function LineChart({ pts, range, marks, band, limit, at, height, label, valueText, onHover, onPick, onStep, onEnter }) {
  const { palette } = useTheme();
  const ref = useRef(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    const measure = () => setW(Math.max(240, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = height;
  const g = useMemo(() => {
    if (!W) return null;
    let y0 = Infinity;
    let y1 = -Infinity;
    pts.forEach((p) => { y0 = Math.min(y0, p.v); y1 = Math.max(y1, p.v); });
    if (isNum(limit)) { y0 = Math.min(y0, limit); y1 = Math.max(y1, limit); }
    const pad = (y1 - y0) * 0.06 || Math.max(1, Math.abs(y1) * 0.1);
    const flat = y0 === y1;
    // Kort (4.6M), tenzij de randen dan hetzelfde heten. Bij een klein bereik rondt het midden af op een rand: dan geen label.
    const say = short(y0) === short(y1) ? n : short;
    const names = [y0, (y0 + y1) / 2, y1].map((v) => say(v));
    const L = 14 + 7 * Math.max(...names.map((x) => x.length));
    const bottom = H - AXIS - LANE;
    const X = (d) => L + ((d - range.from) / (range.to - range.from)) * (W - L - R);
    const Y = (v) => TOP + (1 - (v - (y0 - pad)) / (y1 - y0 + 2 * pad)) * (bottom - TOP);
    const ticks = (flat ? [y0] : [y0, (y0 + y1) / 2, y1]).map((v, i) => ({ y: Y(v), label: i === 1 && (names[1] === names[0] || names[1] === names[2]) ? null : names[i] }));
    // Bij een grens staat die op de as in plaats van het midden; een rand die eronder of erboven tegenaan valt, wijkt.
    if (isNum(limit) && !flat) {
      const at25 = { y: Y(limit), label: say(limit) };
      ticks.splice(0, 3, at25, ...[ticks[0], ticks[2]].filter((t) => Math.abs(t.y - at25.y) > 13));
    }
    return { L, X, Y, ticks, limit: isNum(limit) ? Y(limit) : null, d: pathOf(pts, X, Y), day: (x) => range.from + (Math.max(0, Math.min(1, (x - L) / (W - L - R)))) * (range.to - range.from) };
  }, [pts, range, W, H, limit]);

  const dayAt = (e) => g.day(e.clientX - ref.current.getBoundingClientRect().left);
  const keys = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter') { e.preventDefault(); onEnter(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    onStep(e.key);
  };
  const point = isNum(at) ? pointAt(pts, at) : null;
  return (
    <Box ref={ref} role="slider" tabIndex={0} aria-label={label} aria-orientation="horizontal"
      aria-valuemin={Math.floor(range.from)} aria-valuemax={Math.ceil(range.to)} aria-valuenow={Math.round(isNum(at) ? at : range.to)} aria-valuetext={valueText}
      onKeyDown={keys} onClick={(e) => { if (g) onPick(dayAt(e)); }}
      onPointerMove={(e) => { if (g && e.pointerType === 'mouse') onHover(dayAt(e)); }} onPointerLeave={() => onHover(null)}
      sx={{ height: H, cursor: 'pointer', outline: 'none', WebkitTapHighlightColor: 'transparent', '&:focus-visible': { outline: `2px solid ${palette.primary.main}`, outlineOffset: 2 } }}>
      {g ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block' }}>
          {band ? <rect data-layer="band" x={g.X(band[0]) - 2} y={TOP - 4} width={Math.max(0, g.X(band[1]) - g.X(band[0])) + 4} height={H - AXIS - TOP + 4} rx="2" fill={palette.tint.bg} /> : null}
          <Plot W={W} H={H} g={g} pts={pts} marks={marks} range={range} />
          {isNum(at) ? (
            <g data-layer="at">
              <line x1={g.X(at)} x2={g.X(at)} y1={TOP - 4} y2={H - AXIS} stroke={palette.text.primary} strokeWidth="1.5" />
              {point ? <circle cx={g.X(point.day)} cy={g.Y(point.v)} r="4.5" fill={palette.text.primary} stroke={palette.background.paper} strokeWidth="1.5" /> : null}
            </g>
          ) : null}
        </svg>
      ) : null}
    </Box>
  );
}
