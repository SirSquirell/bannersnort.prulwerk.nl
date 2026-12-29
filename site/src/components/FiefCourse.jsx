// "Over time" in het venster van een leengoed (course.js): loyaliteit en welvaart over de campagne. Dicht tot de speler hem opent, want
// pas dan haalt de site zo nodig de oude sessies op; Chronicle gebruikt hetzelfde antwoord. Een kijker heeft alleen de laatste
// stand en ziet dit niet.
import { useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import LineChart from './LineChart.jsx';
import { ExpandIcon } from './icons.js';
import { NUM, TOUCH } from './bits.jsx';
import { useApp } from '../context.js';
import { useTimeline } from '../useChronicle.js';
import { nearest, yearsOf } from '../chronicle.js';
import { LOYALTY_REBEL } from '../companions.js';
import { fiefCourse } from '../course.js';
import { n, signed } from '../format.js';
import { T } from '../text.js';

const C = T.course;
const NO_MARKS = [];

function Chart({ kind, pts, limit, at, setHover, setPicked }) {
  const first = pts[0];
  const last = pts[pts.length - 1];
  const range = useMemo(() => ({ from: first.day, to: last.day, years: yearsOf(pts), fromLabel: first.date || T.chronicle.axisStart, toLabel: last.date || C.now }), [pts, first, last]);
  const point = at === null ? null : nearest(pts, at);
  const value = point
    ? [n(point.v), point.date].filter(Boolean).join(' · ')
    : C.since(n(last.v), signed(Math.round(last.v) - Math.round(first.v)), first.date);
  const step = (key) => {
    const i = point ? pts.indexOf(point) : pts.length - 1;
    const to = { Home: 0, End: pts.length - 1, ArrowLeft: i - 1, ArrowDown: i - 1 }[key] ?? i + 1;
    setHover(null);
    setPicked(pts[Math.max(0, Math.min(pts.length - 1, to))].day);
  };
  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={2}>
        <Typography variant="body2" component="h4" sx={{ fontWeight: 600 }}>{T.fief[kind]}</Typography>
        <Typography variant="body2" sx={{ ...NUM, textAlign: 'right' }}>{value}</Typography>
      </Stack>
      <LineChart pts={pts} range={range} marks={NO_MARKS} at={point ? point.day : null} limit={limit} height={132}
        label={C.aria(T.fief[kind], range.fromLabel, range.toLabel)} valueText={value}
        onHover={setHover} onPick={setPicked} onStep={step} onEnter={() => {}} />
    </Box>
  );
}

function Open({ f, snap, line }) {
  const { list, error, busy, retry } = line;
  const [hover, setHover] = useState(null);
  const [picked, setPicked] = useState(null);
  const course = useMemo(() => fiefCourse(list, snap, f), [list, snap, f]);
  const at = hover ?? picked;
  const gaps = course && [course.loyalty, course.prosperity].some((pts) => pts && pts.some((p) => p.cut));
  return (
    <Stack spacing={1.5} sx={{ pt: 1, ...TOUCH }}>
      {course && course.loyalty ? <Chart kind="loyalty" pts={course.loyalty} limit={LOYALTY_REBEL} at={at} setHover={setHover} setPicked={setPicked} /> : null}
      {course && course.prosperity ? <Chart kind="prosperity" pts={course.prosperity} at={at} setHover={setHover} setPicked={setPicked} /> : null}
      {course ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
          {[course.loyalty ? C.limit(n(LOYALTY_REBEL)) : null, gaps ? C.gaps : null].filter(Boolean).join(' ')}
        </Typography>
      ) : null}
      {busy ? <Typography variant="body2" color="text.secondary" role="status">{C.loading}</Typography> : null}
      {error && !busy ? (
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={2}>
          <Typography variant="body2" role="alert">{error}</Typography>
          <Button size="small" color="inherit" variant="outlined" onClick={retry} sx={{ flexShrink: 0, borderColor: 'border.main' }}>{T.tryAgain}</Button>
        </Stack>
      ) : null}
      {!course && !busy && !error ? <Typography variant="body2" color="text.secondary">{C.none}</Typography> : null}
    </Stack>
  );
}

function Course({ f, snap }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const line = useTimeline(open);
  // Zijn alle sessies er al en is er niets te tekenen, dan ook geen knop.
  const some = useMemo(() => line.missing || Boolean(fiefCourse(line.list, snap, f)), [line.missing, line.list, snap, f]);
  if (!some && !open) return null;
  return (
    <Box>
      <ButtonBase onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={open ? id : undefined}
        sx={(t) => ({
          width: '100%', py: 1, gap: 0.5, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44 },
          '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
        })}>
        <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
        <Typography variant="body2" component="span" sx={{ fontWeight: 500 }}>{C.heading}</Typography>
      </ButtonBase>
      {open ? <Box id={id}><Open f={f} snap={snap} line={line} /></Box> : null}
    </Box>
  );
}

export default function FiefCourse(props) {
  const { visitor } = useApp();
  return visitor ? null : <Course {...props} />;
}
