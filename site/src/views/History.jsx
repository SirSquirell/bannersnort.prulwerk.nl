// Tab History: grafieken over alle geladen sessies van deze campagne, per reeks of per leengoed.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import LineChart, { seriesStyle } from '../components/LineChart.jsx';
import LoadMore from '../components/LoadMore.jsx';
import { Empty, NUM, TOUCH } from '../components/bits.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { obj, arr, n, plot } from '../format.js';
import { METRICS, historyPoints, extraKeys, fiefNames } from '../model.js';

// Een paar regels chips op een breed scherm; op de telefoon één keuzelijst.
function Picker({ label, items, value, onChange, mobile }) {
  if (mobile) {
    return (
      <TextField select size="small" fullWidth label={label} value={value} onChange={(e) => onChange(e.target.value)} sx={TOUCH}>
        {items.map((it) => <MenuItem key={it.id} value={it.id} sx={{ minHeight: 44, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{it.label}</MenuItem>)}
      </TextField>
    );
  }
  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      {items.map((it) => {
        const on = it.id === value;
        return <Chip key={it.id} label={it.label} onClick={() => onChange(it.id)} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} />;
      })}
    </Box>
  );
}

function ChartCard({ title, points, series }) {
  const theme = useTheme();
  const withData = series.map((s) => ({ label: s.label, pts: points.filter((p) => plot(s.get(p))).map((p) => ({ day: p.day, date: p.date, v: s.get(p) })) }));
  const drawn = withData.filter((s) => s.pts.length >= 2);
  const missing = withData.filter((s) => s.pts.length < 2);
  return (
    <Card component="section" aria-label={title}>
      <CardHeader title={title} titleTypographyProps={{ component: 'h2' }} />
      <CardContent sx={{ pt: 0 }}>
        {drawn.length ? (
          <>
            <LineChart series={drawn} title={title} />
            {drawn.length > 1 || missing.length ? (
              <Stack component="ul" direction="row" spacing={3} sx={{ listStyle: 'none', p: 0, m: 0, mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
                {drawn.map((s, i) => {
                  const st = seriesStyle(theme, i);
                  return (
                    <Stack component="li" key={s.label} direction="row" alignItems="center" spacing={1}>
                      <Box component="svg" width={28} height={10} aria-hidden="true" sx={{ flexShrink: 0 }}>
                        <line x1="1" x2="27" y1="5" y2="5" stroke={st.color} strokeWidth="2.5" strokeDasharray={st.dash || undefined} strokeLinecap="round" />
                      </Box>
                      <Typography variant="body2" sx={NUM}>{T.history.seriesNow(s.label, n(s.pts[s.pts.length - 1].v))}</Typography>
                    </Stack>
                  );
                })}
                {missing.map((s) => (
                  <Typography component="li" key={s.label} variant="body2" color="text.secondary">{T.history.seriesMissing(s.label)}</Typography>
                ))}
              </Stack>
            ) : null}
          </>
        ) : <Empty>{T.history.noData}</Empty>}
      </CardContent>
    </Card>
  );
}

export default function History({ mobile }) {
  const { sessions, sessionData } = useApp();
  const [metric, setMetric] = useState('gold');
  const [fief, setFief] = useState(null);
  const points = historyPoints(sessions, sessionData);
  const extras = extraKeys(points);
  const metrics = [
    ...METRICS.map((m) => ({ ...m, label: T.history.metrics[m.id] })),
    // Sleutels uit `extra` komen van andere mods; ze staan alleen als tekst op het scherm.
    ...extras.map((k, i) => ({ id: 'x' + i, label: k, extraKey: k })),
  ];
  const m = metrics.find((x) => x.id === metric) || metrics[0];

  let body;
  if (m.fief) {
    const names = fiefNames(points);
    if (!names.length) body = <Card><CardContent><Empty>{T.history.fiefNoData}</Empty></CardContent></Card>;
    else {
      const f = names.includes(fief) ? fief : names[0];
      const get = (field) => (p) => { const x = arr(p.fiefStats).find((s) => s.name === f); return x ? x[field] : undefined; };
      body = (
        <Stack spacing={2}>
          <Picker mobile={mobile} label={T.history.chooseFief} items={names.map((nm) => ({ id: nm, label: nm }))} value={f} onChange={setFief} />
          <ChartCard title={T.history.fiefChart(f, T.history.series.prosperity)} points={points} series={[{ label: T.history.series.prosperity, get: get('prosperity') }]} />
          <ChartCard title={T.history.fiefChart(f, T.history.series.loyalty)} points={points} series={[{ label: T.history.series.loyalty, get: get('loyalty') }]} />
        </Stack>
      );
    }
  } else if (m.extraKey) {
    body = <ChartCard title={m.label} points={points} series={[{ label: m.label, get: (p) => obj(p.extra)[m.extraKey] }]} />;
  } else {
    body = <ChartCard title={m.label} points={points} series={m.series.map((k) => ({ label: T.history.series[k], get: (p) => p[k] }))} />;
  }

  return (
    <Stack spacing={2}>
      <Picker mobile={mobile} label={T.history.chooseChart} items={metrics} value={m.id} onChange={setMetric} />
      {body}
      <LoadMore what={T.sessions.whatPoints} />
    </Stack>
  );
}
