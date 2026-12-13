// Tab Trade: per goed waar je het goedkoopst koopt en het duurst verkoopt, uit de prijzen die je in het
// spel kent. Het rekenen staat in trade.js; hier alleen de weergave, als tekst.
// Breedtes zoals de relatietabel op Realm: vanaf lg alle kolommen, van sm tot lg stad en prijs samen
// in één kolom, op de telefoon kaarten met een eigen sorteerkeuze.
import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableSortLabel from '@mui/material/TableSortLabel';
import Tooltip from '@mui/material/Tooltip';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, Empty, NUM } from '../components/bits.jsx';
import { ReverseIcon, ForwardIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed, isNum } from '../format.js';
import { tradeView } from '../trade.js';

const R = () => T.trade;

// Kolommen: kop, uitleg (tooltip) en sorteersleutel. label is de volledige naam (sorteerkeuze op de
// telefoon), short de kop in de tabel.
const COLS = {
  name: { label: T.trade.good, tip: T.trade.tip.good, get: (r) => r.name },
  buyTown: { label: T.trade.buyIn, tip: T.trade.tip.buyIn, get: (r) => r.buyTown },
  buy: { label: T.trade.buyPrice, short: T.trade.buy, tip: T.trade.tip.buy, get: (r) => r.buy, num: true },
  sellTown: { label: T.trade.sellIn, tip: T.trade.tip.sellIn, get: (r) => r.sellTown },
  sell: { label: T.trade.sellPrice, short: T.trade.sell, tip: T.trade.tip.sell, get: (r) => r.sell, num: true },
  margin: { label: T.trade.margin, tip: T.trade.tip.margin, get: (r) => r.margin, num: true },
  days: { label: T.trade.valid, tip: T.trade.tip.valid, get: (r) => r.days, num: true },
};
const WIDE = ['name', 'buyTown', 'buy', 'sellTown', 'sell', 'margin', 'days'];
// Van sm tot lg: de prijs met de stad eronder; de uitleg noemt dan beide.
const MID = ['name', 'buy', 'sell', 'margin', 'days'];
const midTip = { buy: `${T.trade.tip.buy} ${T.trade.tip.buyIn}`, sell: `${T.trade.tip.sell} ${T.trade.tip.sellIn}` };

// Ontbrekende waarden staan altijd onderaan, in beide richtingen.
function sortRows(rows, col, dir) {
  const c = COLS[col] || COLS.margin;
  const sign = dir === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const va = c.get(a);
    const vb = c.get(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return sign * (c.num ? va - vb : String(va).localeCompare(String(vb)));
  });
}

const marginColor = (m) => (isNum(m) && m > 0 ? 'success.main' : 'text.secondary');

function Price({ value, town }) {
  return (
    <>
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(value)}</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{town}</Typography>
    </>
  );
}

function TradeRow({ r, wide }) {
  return (
    <TableRow hover>
      <TableCell sx={{ minWidth: 120 }}><Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{r.name}</Typography></TableCell>
      {wide ? (
        <>
          <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{r.buyTown}</Typography></TableCell>
          <TableCell align="right" sx={NUM}>{n(r.buy)}</TableCell>
          <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{r.sellTown}</Typography></TableCell>
          <TableCell align="right" sx={NUM}>{n(r.sell)}</TableCell>
        </>
      ) : (
        <>
          <TableCell align="right"><Price value={r.buy} town={r.buyTown} /></TableCell>
          <TableCell align="right"><Price value={r.sell} town={r.sellTown} /></TableCell>
        </>
      )}
      <TableCell align="right">
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 600, color: marginColor(r.margin) }}>{signed(r.margin)}</Typography>
      </TableCell>
      <TableCell align="right"><Typography variant="body2" color="text.secondary" sx={{ ...NUM, whiteSpace: 'nowrap' }}>{R().validFor(r.days, n(r.days))}</Typography></TableCell>
    </TableRow>
  );
}

// Kaart op de telefoon: alles wat de tabel toont.
function TradeCardRow({ r, first }) {
  return (
    <Box sx={{ px: 2, py: 1.5, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1.5}>
        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{r.name}</Typography>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 600, flexShrink: 0, color: marginColor(r.margin) }}>{R().perUnit(signed(r.margin))}</Typography>
      </Stack>
      <Stack direction="row" alignItems="center" spacing={0.75} useFlexGap sx={{ mt: 0.5, flexWrap: 'wrap' }}>
        <Typography variant="caption" component="span" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
          <Box component="span" sx={{ color: 'text.secondary' }}>{R().buyIn} </Box>{R().at(r.buyTown, n(r.buy))}
        </Typography>
        <ForwardIcon aria-hidden="true" sx={{ fontSize: 14, color: 'text.secondary' }} />
        <Typography variant="caption" component="span" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
          <Box component="span" sx={{ color: 'text.secondary' }}>{R().sellIn} </Box>{R().at(r.sellTown, n(r.sell))}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{`${R().valid}: ${R().validFor(r.days, n(r.days))}`}</Typography>
    </Box>
  );
}

function TradeCard({ tv }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const [sort, setSort] = useState({ col: 'margin', dir: 'desc' });
  const rows = tv ? tv.rows : [];
  const shown = useMemo(() => sortRows(rows, sort.col, sort.dir), [rows, sort]);
  const defaultDir = (col) => (COLS[col].num ? 'desc' : 'asc');
  const clickSort = (col) => setSort((s) => ({ col, dir: s.col === col ? (s.dir === 'asc' ? 'desc' : 'asc') : defaultDir(col) }));
  const cols = wide ? WIDE : MID;
  const sub = tv && rows.length ? R().sub(R().goodsN(rows.length, n(rows.length)), R().townsN(tv.towns, n(tv.towns))) : null;

  let body;
  if (!tv) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{R().noData}</Empty></Box>;
  else if (!rows.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{R().tooFew}</Empty></Box>;
  else if (phone) {
    body = (
      <>
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ px: 2, pt: 1, pb: 1.5 }}>
          <TextField select size="small" label={R().sortLabel} value={sort.col} onChange={(e) => setSort({ col: e.target.value, dir: defaultDir(e.target.value) })} sx={{ flex: 1 }}>
            {Object.keys(COLS).map((id) => <MenuItem key={id} value={id}>{COLS[id].label}</MenuItem>)}
          </TextField>
          <IconButton onClick={() => setSort((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' }))} aria-label={R().reverse}>
            <ReverseIcon />
          </IconButton>
        </Stack>
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          {shown.map((r, i) => <TradeCardRow key={i} r={r} first={i === 0} />)}
        </Box>
      </>
    );
  } else {
    body = (
      <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
        <Table size="small" aria-labelledby="card-trade"
          sx={{ '& th, & td': { px: 1.5, py: 1 }, '& th': { whiteSpace: 'nowrap' }, '& tbody tr:last-child td': { borderBottom: 0 } }}>
          <TableHead>
            <TableRow>
              {cols.map((id) => (
                <TableCell key={id} align={COLS[id].num ? 'right' : 'left'} sortDirection={sort.col === id ? sort.dir : false}>
                  <Tooltip title={!wide && midTip[id] ? midTip[id] : COLS[id].tip} placement="top" enterDelay={300} describeChild>
                    <TableSortLabel active={sort.col === id} direction={sort.col === id ? sort.dir : defaultDir(id)} onClick={() => clickSort(id)}>
                      {COLS[id].short || COLS[id].label}
                    </TableSortLabel>
                  </Tooltip>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r, i) => <TradeRow key={i} r={r} wide={wide} />)}
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <SectionCard title={R().heading} subheader={sub} noPad titleId="card-trade">
      {body}
      {tv ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{R().note}</Typography>
      ) : null}
    </SectionCard>
  );
}

export default function Trade() {
  const { snap } = useApp();
  const tv = useMemo(() => tradeView(snap), [snap]);
  return <TradeCard tv={tv} />;
}
