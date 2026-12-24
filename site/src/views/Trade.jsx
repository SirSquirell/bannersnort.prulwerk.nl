// Tab Trade in drie onderdelen (zie Sections.jsx): Route, wat je waar koopt en verkoopt (route.js); Goods,
// per goed waar je het goedkoopst koopt en het duurst verkoopt (trade.js), uit de prijzen die je in het spel
// kent; Towns, toernooien, dorpen en werkplaatsen (Towns.jsx). Hier alleen de weergave, als tekst.
// Breedtes zoals de relatietabel op Realm: vanaf lg alle kolommen, van sm tot lg stad en prijs samen
// in één kolom, op de telefoon kaarten met een eigen sorteerkeuze.
import { useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import ButtonBase from '@mui/material/ButtonBase';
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
import { SectionCard, Empty, NUM, TOUCH, DENSE, HeadTip } from '../components/bits.jsx';
import Sections from '../components/Sections.jsx';
import ShowAll from '../components/ShowAll.jsx';
import { ReverseIcon, ForwardIcon, ExpandIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed, isNum } from '../format.js';
import { TournamentsCard, TownsCard } from '../components/Towns.jsx';
import { tradeView } from '../trade.js';
import { tournamentsView, townsView } from '../extras.js';
import { tradeRoute, routeNotes, routeStops, travelText } from '../route.js';
import { RouteMap } from '../components/PlaceMap.jsx';

const R = () => T.trade;
const RT = () => T.route;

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
      <TableCell component="th" scope="row" sx={{ minWidth: 120 }}><Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{r.name}</Typography></TableCell>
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
      <TableCell align="right" sx={{ ...NUM, color: 'text.secondary' }}>{n(r.days)}</TableCell>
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
      <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{R().validLine(r.days, n(r.days))}</Typography>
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
  const few = rows.length <= 5; // dan staat alles al in beeld: geen sortering
  const tip = (id) => (!wide && midTip[id] ? midTip[id] : COLS[id].tip);
  const sub = tv && rows.length ? R().sub(R().goodsN(rows.length, n(rows.length)), R().townsN(tv.towns, n(tv.towns))) : null;

  let body;
  if (!tv) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{R().noData}</Empty></Box>;
  else if (!rows.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{R().tooFew}</Empty></Box>;
  else if (phone) {
    body = (
      <>
        {few ? null : <Stack direction="row" spacing={0.5} alignItems="center" sx={{ px: 2, pt: 1, pb: 1.5 }}>
          <TextField select size="small" label={R().sortLabel} value={sort.col} onChange={(e) => setSort({ col: e.target.value, dir: defaultDir(e.target.value) })} sx={{ flex: 1 }}>
            {Object.keys(COLS).map((id) => <MenuItem key={id} value={id}>{COLS[id].label}</MenuItem>)}
          </TextField>
          <IconButton onClick={() => setSort((s) => ({ ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' }))} aria-label={R().reverse}>
            <ReverseIcon />
          </IconButton>
        </Stack>}
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          <ShowAll items={shown} label={R().heading}>{(r, i) => <TradeCardRow key={i} r={r} first={i === 0} />}</ShowAll>
        </Box>
      </>
    );
  } else {
    body = (
      <TableContainer>
        <Table size="small" aria-labelledby="card-trade"
          sx={{ ...DENSE, '& thead th': { whiteSpace: 'nowrap' } }}>
          <TableHead>
            <TableRow>
              {cols.map((id) => (few ? (
                <TableCell key={id} align={COLS[id].num ? 'right' : 'left'}><HeadTip label={COLS[id].short || COLS[id].label} tip={tip(id)} /></TableCell>
              ) : (
                <TableCell key={id} align={COLS[id].num ? 'right' : 'left'} sortDirection={sort.col === id ? sort.dir : false}>
                  <Tooltip title={tip(id)} placement="top" enterDelay={300} describeChild>
                    <TableSortLabel active={sort.col === id} direction={sort.col === id ? sort.dir : defaultDir(id)} onClick={() => clickSort(id)}>
                      {COLS[id].short || COLS[id].label}
                    </TableSortLabel>
                  </Tooltip>
                </TableCell>
              )))}
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={shown} label={R().heading} colSpan={cols.length}>{(r, i) => <TradeRow key={i} r={r} wide={wide} />}</ShowAll>
          </TableBody>
        </Table>
      </TableContainer>
    );
  }

  return (
    <SectionCard title={R().heading} subheader={sub} noPad titleId="card-trade" sx={TOUCH}>
      {body}
      {tv ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{R().note}</Typography>
      ) : null}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- route */

function Fact({ label, value, note }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
      <Typography variant="body2" sx={{ ...NUM, fontWeight: 500, overflowWrap: 'anywhere' }}>{value}</Typography>
      {note ? <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{note}</Typography> : null}
    </Box>
  );
}

// Eén tabel in een etappe, met de som rechts in de kop. cols: [{ label, get }] na de naam van het goed.
// Op de telefoon staan alle kolommen behalve de laatste onder de naam (line), met de kop in dezelfde volgorde.
function StageTable({ title, sum, rows, cols, lineHead, line, phone }) {
  const id = useId();
  const show = phone ? cols.slice(-1) : cols;
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1.5} sx={{ px: 2, pt: 1.5, pb: 0.5 }}>
        <Typography variant="body2" component="h4" id={id} sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{title}</Typography>
        <Typography variant="body2" sx={{ ...NUM, fontWeight: 600, flexShrink: 0 }}>{signed(sum)}</Typography>
      </Stack>
      <Table size="small" aria-labelledby={id} sx={DENSE}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ width: phone ? '70%' : '40%', lineHeight: 1.5 }}>
              {RT().good}
              {phone ? <Box component="span" sx={{ display: 'block', fontWeight: 400 }}>{lineHead}</Box> : null}
            </TableCell>
            {show.map((c) => <TableCell key={c.label} align="right">{c.label}</TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          <ShowAll items={rows} label={title} colSpan={show.length + 1}>{(l, i) => (
            <TableRow key={i} hover>
              <TableCell component="th" scope="row">
                <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{l.name}</Typography>
                {phone ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{line(l)}</Typography> : null}
              </TableCell>
              {show.map((c, k) => <TableCell key={c.label} align="right" sx={{ ...NUM, fontWeight: k === show.length - 1 ? 600 : 400 }}>{c.get(l)}</TableCell>)}
            </TableRow>
          )}</ShowAll>
        </TableBody>
      </Table>
    </Box>
  );
}

const sumOf = (rows, k) => rows.reduce((x, l) => x + l[k], 0);

// Wat je in A koopt en in B verkoopt, één rij per goed. route.js zet elke inkoop en de verkoop ervan in
// dezelfde volgorde neer, dus de plek koppelt ze; twee goederen uit mods kunnen dezelfde naam hebben.
function TradeTable({ p, phone }) {
  const sold = p.sellB.filter((l) => !l.cargo);
  const rows = p.buys.map((l, i) => ({ name: l.name, count: l.count, buy: l.price, sell: sold[i].price, profit: sold[i].total - l.total }))
    .sort((a, b) => b.profit - a.profit);
  if (!rows.length) return null;
  return (
    <StageTable title={RT().trade(p.buyTown, p.sellTown)} sum={sumOf(rows, 'profit')} rows={rows} phone={phone}
      lineHead={RT().tradeCols} line={(l) => RT().tradeLine(n(l.count), n(l.buy), n(l.sell))}
      cols={[
        { label: RT().count, get: (l) => n(l.count) },
        { label: RT().buy, get: (l) => n(l.buy) },
        { label: RT().sell, get: (l) => n(l.sell) },
        { label: RT().profit, get: (l) => signed(l.profit) },
      ]} />
  );
}

// Eigen lading die je in deze stad verkoopt.
function CargoTable({ town, lines, phone }) {
  const rows = lines.filter((l) => l.cargo).sort((a, b) => b.total - a.total);
  if (!rows.length) return null;
  return (
    <StageTable title={RT().ownCargo(town)} sum={sumOf(rows, 'total')} rows={rows} phone={phone}
      lineHead={RT().cargoCols} line={(l) => RT().cargoLine(n(l.count), n(l.price))}
      cols={[
        { label: RT().count, get: (l) => n(l.count) },
        { label: RT().price, get: (l) => n(l.price) },
        { label: RT().amount, get: (l) => signed(l.total) },
      ]} />
  );
}

// Eén etappe: een kopregel met steden, reistijd en winst, en daaronder de tabellen. Is er maar één etappe,
// dan valt er niets in te klappen en is de kop gewone tekst. nrs: de nummers van de twee steden op de kaart, als die er is.
function Stage({ p, i, nrs, only, phone }) {
  const [open, setOpen] = useState(i === 0);
  const id = useId();
  // Minder dan 1 kaarteenheid naar A: je bent er al, of de vorige etappe eindigde er.
  const here = p.dist.toA !== null && p.dist.toA < 1;
  const toA = here ? null : travelText(p.days.toA, p.dist.toA);
  const toB = p.sellTown ? travelText(p.days.ab, p.dist.ab) : null;
  const nr = (k) => (nrs ? n(nrs[k]) : null);
  const travel = [here && i === 0 ? RT().here(nr(0)) : null, toA ? RT().leg(toA, p.buyTown, nr(0)) : null, toB ? RT().leg(toB, p.sellTown, nr(1)) : null].filter(Boolean).join(' · ');
  const head = (
    <>
      {only ? null : <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />}
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" component="span" sx={{ display: 'block', fontWeight: 600, overflowWrap: 'anywhere' }}>{RT().stage(n(i + 1), p.buyTown, p.sellTown)}</Typography>
        {travel ? <Typography variant="caption" component="span" color="text.secondary" sx={{ display: 'block', ...NUM, overflowWrap: 'anywhere' }}>{travel}</Typography> : null}
      </Box>
      <Typography variant="body2" component="span" sx={{ ...NUM, fontWeight: 600, color: 'success.main', flexShrink: 0 }}>{RT().gain(signed(p.gain))}</Typography>
    </>
  );
  const row = { display: 'flex', alignItems: 'center', gap: 1, width: '100%', px: 2, py: 1.25, minHeight: 48, textAlign: 'left' };
  const cargo = [
    p.sellA.some((l) => l.cargo) ? <CargoTable key="a" town={p.buyTown} lines={p.sellA} phone={phone} /> : null,
    p.sellB.some((l) => l.cargo) ? <CargoTable key="b" town={p.sellTown} lines={p.sellB} phone={phone} /> : null,
  ].filter(Boolean);
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
      <Typography component="h3" sx={{ m: 0 }}>
        {only ? <Box component="span" sx={row}>{head}</Box> : (
          <ButtonBase disableRipple onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={open ? id : undefined}
            sx={(t) => ({
              ...row,
              '&:hover': { bgcolor: 'action.hover' }, '&:active': { bgcolor: 'action.selected' },
              '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 },
            })}>{head}</ButtonBase>
        )}
      </Typography>
      {open || only ? (
        <Box id={id} sx={{ pb: 1 }}>
          <TradeTable p={p} phone={phone} />
          {cargo.length ? (
            <Box sx={{ display: 'grid', alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: `repeat(${cargo.length}, minmax(0, 1fr))` } }}>{cargo}</Box>
          ) : null}
        </Box>
      ) : null}
    </Box>
  );
}

function RouteCard({ r, snap }) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const days = r && r.days !== null ? travelText(r.days, null) : null;
  const sub = r && r.stages.length ? RT().sub(RT().stagesN(r.stages.length, n(r.stages.length)), signed(r.gain), days) : null;
  const map = useMemo(() => routeStops(r, snap), [r, snap]);
  let body;
  if (!r) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{RT().noData}</Empty></Box>;
  else {
    const unknown = RT().unknown;
    const budgetNote = r.reserve !== null ? RT().budgetNote(n(r.gold), n(r.reserve)) : r.gold !== null ? RT().budgetGoldOnly(n(r.gold)) : null;
    body = (
      <>
        {map ? <RouteMap snap={snap} here={map.here} stops={map.stops} /> : null}
        <Box sx={{ px: 2, pt: map ? 1 : 0, pb: 1.5, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
          <Fact label={RT().budget} value={r.budget === null ? unknown : n(r.budget)} note={budgetNote} />
          <Fact label={RT().free} value={r.free === null ? unknown : RT().freeOf(n(r.free), n(r.capacity))} />
          <Fact label={RT().cargo} value={RT().cargoN(r.cargo, n(r.cargo))} />
        </Box>
        {r.stages.length ? (
          <>
            {r.stages.map((p, i) => <Stage key={i} p={p} i={i} nrs={map && map.nrs[i]} only={r.stages.length === 1} phone={phone} />)}
            {r.stages.length > 1 ? (
              <Typography variant="body2" sx={{ ...NUM, fontWeight: 600, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{RT().total(signed(r.gain), days)}</Typography>
            ) : null}
          </>
        ) : (
          <Box sx={{ px: 2, pb: 1, borderTop: 1, borderColor: 'divider' }}><Empty>{RT().none[r.reason]}</Empty></Box>
        )}
      </>
    );
  }
  return (
    <SectionCard title={RT().heading} subheader={sub} noPad titleId="card-route">
      {body}
      {r ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {[map ? null : RT().straight, RT().note, ...routeNotes(r)].filter(Boolean).join(' ')}
        </Typography>
      ) : null}
    </SectionCard>
  );
}

// Zonder trade-blok (oude mod) alleen de routekaart met zijn lege staat: twee keer dezelfde melding helpt niemand.
export default function Trade() {
  const { snap } = useApp();
  const tv = useMemo(() => tradeView(snap), [snap]);
  const route = useMemo(() => tradeRoute(snap), [snap]);
  const hasTowns = useMemo(() => { const v = townsView(snap); return Boolean(tournamentsView(snap)) || Boolean(v && v.rows.length); }, [snap]);
  const P = R().parts;
  return (
    <Sections id="trade" label={P.label} sections={[
      { key: 'route', label: P.route, content: <RouteCard r={route} snap={snap} /> },
      tv ? { key: 'goods', label: P.goods, content: <TradeCard tv={tv} /> } : null,
      hasTowns ? { key: 'towns', label: P.towns, content: <Stack spacing={2} useFlexGap><TournamentsCard /><TownsCard /></Stack> } : null,
    ]} />
  );
}
