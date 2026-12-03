// Lijngrafiek met assen. Tekent op de echte breedte, zodat tekst op elk scherm even groot blijft.
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { T } from '../text.js';
import { n } from '../format.js';

const DASH = ['', '7 4', '2 4'];

export default function LineChart({ series, title }) {
  const theme = useTheme();
  const ref = useRef(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setW(Math.max(260, Math.round(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ch = theme.palette.chart;
  const colors = [ch.line, ch.line2, ch.line3];
  const H = W < 600 ? 220 : 300;
  const R = 14;
  const Tp = 12;
  const B = 26;
  const all = series.flatMap((s) => s.pts);
  const xs = all.map((p) => p.day);
  const ys = all.map((p) => p.v);
  const x0 = Math.min(...xs);
  let x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  if (x1 === x0) x1 = x0 + 1;
  const pad = (y1 - y0) * 0.1 || Math.max(1, Math.abs(y1) * 0.1);
  const lo = y0 - pad;
  const hi = y1 + pad;
  const L = Math.max(36, 8 + 7.5 * Math.max(n(y0).length, n(y1).length));
  const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B);
  // Aslabels: de datum uit het spel bij het eerste en laatste punt (key.day is een dagnummer sinds
  // jaar 0 en zegt de speler niets); zonder datum het aantal dagen sinds het eerste punt.
  const xMax = Math.max(...xs);
  const dateAt = (d) => { const p = all.find((q) => q.day === d && typeof q.date === 'string' && q.date); return p ? p.date : null; };
  const fromLabel = dateAt(x0) || T.history.axisStart;
  const toLabel = dateAt(xMax) || T.history.axisDays(n(xMax - x0));
  const aria = T.history.aria(title, fromLabel, toLabel,series.map((s) => T.history.ariaPart(s.label, n(s.pts[s.pts.length - 1].v))).join(', '));
  const text = { fill: theme.palette.text.secondary, fontSize: 12, fontFamily: theme.typography.fontFamily };

  return (
    <Box ref={ref} sx={{ width: '100%' }}>
      {W ? (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria} style={{ display: 'block' }}>
          {[0, 0.5, 1].map((f) => {
            const v = y0 + f * (y1 - y0);
            const y = Y(v);
            // Bij een klein bereik rondt het midden af op een van de randen (10 en 11 geeft 11): dan geen label.
            const label = n(v);
            const same = f === 0.5 && (label === n(y0) || label === n(y1));
            return (
              <g key={f}>
                <line x1={L} x2={W - R} y1={y} y2={y} stroke={ch.grid} strokeWidth="1" />
                {same ? null : <text x={L - 6} y={y + 4} textAnchor="end" {...text}>{label}</text>}
              </g>
            );
          })}
          <text x={L} y={H - 6} {...text}>{fromLabel}</text>
          <text x={W - R} y={H - 6} textAnchor="end" {...text}>{toLabel}</text>
          {series.map((s, i) => {
            const d = s.pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.day).toFixed(1)} ${Y(p.v).toFixed(1)}`).join(' ');
            const last = s.pts[s.pts.length - 1];
            const c = colors[Math.min(i, colors.length - 1)];
            return (
              <g key={s.label}>
                <path d={d} fill="none" stroke={c} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={DASH[Math.min(i, DASH.length - 1)] || undefined} />
                <circle cx={X(last.day).toFixed(1)} cy={Y(last.v).toFixed(1)} r="4" fill={c} />
              </g>
            );
          })}
        </svg>
      ) : <Box sx={{ height: 220 }} />}
    </Box>
  );
}

export function seriesStyle(theme, i) {
  const ch = theme.palette.chart;
  return { color: [ch.line, ch.line2, ch.line3][Math.min(i, 2)], dash: DASH[Math.min(i, DASH.length - 1)] };
}
