// Kaart "Quests on offer" (world.issues): quests die lords en notabelen aanbieden en die nog niemand heeft.
// Tabel met filter op lord of notable; op de telefoon kaarten. Alleen tekst uit de data.
import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, Empty, NUM, toneColor, TOUCH } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed, txt } from '../format.js';
import { relLimits, standing } from '../model.js';
import { issuesView } from '../extras.js';

const relTone = (v, limits) => {
  const st = standing(v, limits);
  return st === 'friend' ? 'up' : st === 'enemy' ? 'down' : null;
};

function Relation({ value, limits }) {
  if (value === null) return <Typography variant="body2" color="text.secondary" component="span">{T.dash}</Typography>;
  const tone = relTone(value, limits) || (value > 0 ? 'up' : value < 0 ? 'down' : null);
  return <Typography variant="body2" component="span" sx={{ ...NUM, fontWeight: 500, color: toneColor(tone) }}>{signed(value)}</Typography>;
}

const typeText = (q) => (q.lord ? T.issues.lord : T.issues.notable);

export default function IssuesCard() {
  const { snap } = useApp();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const all = useMemo(() => issuesView(snap), [snap]);
  const [who, setWho] = useState('all');
  if (!all) return null;
  const limits = relLimits(snap);
  const shown = all.filter((q) => who === 'all' || (who === 'lords' ? q.lord : !q.lord));

  let body;
  if (!all.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{T.issues.none}</Empty></Box>;
  else if (!shown.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{T.issues.noMatch}</Empty></Box>;
  else if (phone) {
    body = (
      <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
        <ShowAll items={shown} label={T.issues.heading}>{(q, i) => (
          <Box key={i} sx={{ px: 2, py: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1.5}>
              <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{q.title}</Typography>
              <Relation value={q.relation} limits={limits} />
            </Stack>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
              {[q.giver ? `${q.giver} (${typeText(q).toLowerCase()})` : null, q.settlement].filter(Boolean).join(' · ')}
            </Typography>
          </Box>
        )}</ShowAll>
      </Box>
    );
  } else {
    body = (
      <TableContainer tabIndex={0} role="region" aria-label={T.issues.tableLabel}
        sx={(t) => ({ maxHeight: 'min(60vh, 560px)', borderTop: 1, borderColor: 'divider', '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 } })}>
        <Table stickyHeader size="small" aria-labelledby="card-issues"
          sx={{ '& th, & td': { px: 1.5, py: 1 }, '& thead th': { bgcolor: 'background.paper', whiteSpace: 'nowrap' }, '& tbody tr:last-child > *': { borderBottom: 0 } }}>
          <TableHead>
            <TableRow>
              <TableCell>{T.issues.quest}</TableCell>
              <TableCell>{T.issues.giver}</TableCell>
              <TableCell>{T.issues.type}</TableCell>
              <TableCell>{T.issues.place}</TableCell>
              <TableCell align="right">{T.issues.relation}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((q, i) => (
              <TableRow key={i} hover>
                <TableCell component="th" scope="row" sx={{ minWidth: 160 }}><Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{q.title}</Typography></TableCell>
                <TableCell><Typography variant="body2" sx={{ overflowWrap: 'break-word' }}>{txt(q.giver)}</Typography></TableCell>
                <TableCell><Typography variant="body2" color="text.secondary">{typeText(q)}</Typography></TableCell>
                <TableCell><Typography variant="body2" sx={{ overflowWrap: 'break-word' }}>{txt(q.settlement)}</Typography></TableCell>
                <TableCell align="right"><Relation value={q.relation} limits={limits} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <SectionCard title={T.issues.heading} subheader={all.length ? T.issues.sub(n(shown.length), n(all.length)) : null} noPad titleId="card-issues" sx={TOUCH}>
      {all.length > 5 ? (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pb: 1.5, pt: 1, alignItems: 'center' }}>
          <TextField select size="small" label={T.issues.filter} value={who} onChange={(e) => setWho(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="all">{T.issues.all}</MenuItem>
            <MenuItem value="lords">{T.issues.lords}</MenuItem>
            <MenuItem value="notables">{T.issues.notables}</MenuItem>
          </TextField>
        </Stack>
      ) : null}
      {body}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{T.issues.note}</Typography>
    </SectionCard>
  );
}
