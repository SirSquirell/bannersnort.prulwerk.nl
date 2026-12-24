// Tab Trade, twee kaarten uit mod a0.5.0: "Tournaments" (world.tournaments) en "Villages and workshops"
// (world.towns + world.workshopSlots), per stad het hoofdproduct van de dorpen en de werkplaatsen.
// De steden zijn gekoppeld aan de handelsdata via townId (zie townsView in extras.js). Alleen tekst uit
// de data; ids komen nooit in het DOM.
import { useId, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import ButtonBase from '@mui/material/ButtonBase';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, Empty, NUM, TOUCH, DENSE } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { ExpandIcon } from './icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, plural } from '../format.js';
import { tournamentsView, townsView } from '../extras.js';

/* ---------------------------------------------------------------- toernooien */

const NOTE = { m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' };

export function TournamentsCard() {
  const { snap } = useApp();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const list = useMemo(() => tournamentsView(snap), [snap]);
  if (!list) return null;
  const R = T.tournaments;
  const worth = list.some((t) => t.prizeValue !== null); // zonder één bekende waarde geen kolom vol streepjes
  const prizes = list.some((t) => t.prize);
  const cols = (phone ? 1 : 2) + (worth ? 1 : 0);
  return (
    <SectionCard title={R.heading} subheader={list.length ? R.sub(list.length, n(list.length)) : null} noPad titleId="card-tournaments">
      {!list.length ? <Box sx={{ px: 2, pb: 2 }}><Empty>{R.none}</Empty></Box> : (
        <>
          <Table size="small" aria-labelledby="card-tournaments" sx={DENSE}>
            <TableHead>
              <TableRow>
                <TableCell sx={{ lineHeight: 1.5 }}>
                  {R.town}
                  {phone && prizes ? <Box component="span" sx={{ display: 'block', fontWeight: 400 }}>{R.prize}</Box> : null}
                </TableCell>
                {phone ? null : <TableCell>{R.prize}</TableCell>}
                {worth ? <TableCell align="right">{R.worth}</TableCell> : null}
              </TableRow>
            </TableHead>
            <TableBody>
              <ShowAll items={list} label={R.heading} colSpan={cols}>{(t, i) => (
                <TableRow key={i} hover>
                  <TableCell component="th" scope="row">
                    <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.town}</Typography>
                      {t.hostile ? <Chip size="small" color="warning" variant="outlined" label={R.hostile} /> : null}
                    </Stack>
                    {phone && prizes ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{t.prize || T.dash}</Typography> : null}
                  </TableCell>
                  {phone ? null : <TableCell sx={{ overflowWrap: 'anywhere' }}>{t.prize || T.dash}</TableCell>}
                  {worth ? <TableCell align="right" sx={NUM}>{n(t.prizeValue)}</TableCell> : null}
                </TableRow>
              )}</ShowAll>
            </TableBody>
          </Table>
          <Typography variant="caption" color="text.secondary" component="p" sx={NOTE}>{R.note}</Typography>
        </>
      )}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- dorpen en werkplaatsen */

const PAGE = 20; // steden per keer

function Workshop({ w }) {
  return (
    <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ py: 0.5, flexWrap: 'wrap', rowGap: 0.5 }}>
      <Box sx={{ minWidth: 0, flex: '1 1 140px' }}>
        <Typography variant="body2" sx={{ fontWeight: w.mine ? 600 : 400, overflowWrap: 'anywhere' }}>{w.type}</Typography>
        {w.owner && !w.mine ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{T.towns.owner(w.owner)}</Typography> : null}
      </Box>
      {w.mine ? <Chip size="small" color="primary" variant="outlined" label={T.towns.yours} /> : null}
      {w.forSale && !w.mine ? <Chip size="small" color="success" variant="outlined" label={w.price !== null ? T.towns.forSalePrice(n(w.price)) : T.towns.forSale} /> : null}
    </Stack>
  );
}

function TownDetails({ t }) {
  const head = { display: 'block', m: 0, lineHeight: 1.6 };
  return (
    <Box sx={{ display: 'grid', gap: { xs: 1, sm: 3 }, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="overline" color="text.secondary" component="h3" sx={head}>{T.towns.villages}</Typography>
        {t.villages.length ? t.villages.map((v, i) => (
          <Box key={i} sx={{ py: 0.5 }}>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{v.name}</Typography>
            {v.produces ? (
              <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>
                {[v.produces, v.price !== null ? T.towns.buyAt(n(v.price)) : null].filter(Boolean).join(' · ')}
              </Typography>
            ) : null}
          </Box>
        )) : <Typography variant="caption" color="text.secondary" component="div">{T.towns.noVillages}</Typography>}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="overline" color="text.secondary" component="h3" sx={head}>{T.towns.workshops}</Typography>
        {t.workshops.length ? t.workshops.map((w, i) => <Workshop key={i} w={w} />)
          : <Typography variant="caption" color="text.secondary" component="div">{T.towns.noWorkshops}</Typography>}
      </Box>
      {t.known ? <Typography variant="caption" color="text.secondary" sx={{ ...NUM, gridColumn: '1 / -1' }}>{T.towns.prices(t.known, n(t.known))}</Typography> : null}
    </Box>
  );
}

// Eén rij per stad; een klik ergens op de rij opent de details. De knop met de naam is er voor het
// toetsenbord en schermlezers: zijn klik borrelt op naar de rij.
function TownRow({ t, phone, cols }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const sale = t.workshops.filter((w) => w.forSale && !w.mine).length;
  const labels = [
    t.workshops.some((w) => w.mine) ? <Chip key="mine" size="small" color="primary" variant="outlined" label={T.towns.yourShop} /> : null,
    t.hostile ? <Chip key="war" size="small" color="warning" variant="outlined" label={T.towns.atWar} /> : null,
    t.tournament ? <Chip key="tournament" size="small" variant="outlined" label={T.towns.tournament} /> : null,
  ].filter(Boolean);
  const chips = (extra) => <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5, ...extra }}>{labels}</Stack>;
  return (
    <>
      <TableRow hover onClick={() => setOpen((v) => !v)}
        sx={{ cursor: 'pointer', '&.MuiTableRow-hover:active': { bgcolor: 'action.selected' }, ...(open ? { '& > *': { borderBottom: 0 } } : {}) }}>
        <TableCell component="th" scope="row">
          <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
            <ButtonBase disableRipple aria-expanded={open} aria-controls={open ? id : undefined}
              sx={(th) => ({ gap: 1, textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 }, '&.Mui-focusVisible': { outline: `2px solid ${th.palette.primary.main}`, outlineOffset: 2 } })}>
              <ExpandIcon aria-hidden="true" sx={{ fontSize: 20, color: 'text.secondary', transform: open ? 'rotate(180deg)' : 'none' }} />
              <Typography variant="body2" component="span" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.town}</Typography>
            </ButtonBase>
            {phone && labels.length ? chips() : null}
          </Stack>
          {phone ? (
            <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, pl: 3.5 }}>
              {T.towns.counts(plural(t.villages.length, 'village'), plural(t.workshops.length, 'workshop'), sale ? n(sale) : null)}
            </Typography>
          ) : null}
        </TableCell>
        {phone ? null : (
          <>
            <TableCell align="right" sx={NUM}>{n(t.villages.length)}</TableCell>
            <TableCell align="right" sx={NUM}>{n(t.workshops.length)}</TableCell>
            <TableCell align="right" sx={NUM}>{sale ? n(sale) : T.dash}</TableCell>
            <TableCell sx={{ pl: 3 }}>{labels.length ? chips() : T.dash}</TableCell>
          </>
        )}
      </TableRow>
      {open ? (
        <TableRow><TableCell id={id} colSpan={cols} sx={{ '&&&': { pl: 5.5, pb: 2 } }}><TownDetails t={t} /></TableCell></TableRow>
      ) : null}
    </>
  );
}

function Toggle({ on, onClick, label }) {
  return <Chip label={label} onClick={onClick} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} sx={{ height: 36 }} />;
}

export function TownsCard() {
  const { snap } = useApp();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const v = useMemo(() => townsView(snap), [snap]);
  const [q, setQ] = useState('');
  const [sale, setSale] = useState(false);
  const [mine, setMine] = useState(false);
  const needle = q.trim().toLowerCase();
  const rows = v ? v.rows : [];
  const shown = useMemo(() => rows.filter((t) => {
    if (needle && !t.town.toLowerCase().includes(needle)) return false;
    if (sale && !t.workshops.some((w) => w.forSale && !w.mine)) return false;
    if (mine && !t.workshops.some((w) => w.mine)) return false;
    return true;
  }), [rows, needle, sale, mine]);
  if (!v || !rows.length) return null;

  const sub = v.slots
    ? [T.towns.slots(n(v.slots.owned), n(v.slots.max)), v.slots.free ? T.towns.slotsFree(v.slots.free, n(v.slots.free)) : null].filter(Boolean).join(' · ')
    : T.towns.sub(rows.length, n(rows.length));
  const cols = phone ? 1 : 5;
  const few = rows.length <= 5; // dan staat alles al in beeld: geen zoekveld of filters
  return (
    <SectionCard title={T.towns.heading} subheader={sub} noPad titleId="card-towns" sx={TOUCH}>
      {few ? null : (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ px: 2, pt: 1, pb: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField size="small" value={q} onChange={(e) => setQ(e.target.value)} placeholder={T.towns.search}
            inputProps={{ 'aria-label': T.towns.search, maxLength: 60 }} sx={{ flex: { xs: '1 1 100%', sm: '0 1 240px' } }} />
          <Toggle on={sale} onClick={() => setSale((x) => !x)} label={T.towns.forSaleOnly} />
          <Toggle on={mine} onClick={() => setMine((x) => !x)} label={T.towns.mineOnly} />
        </Stack>
      )}
      {!shown.length ? <Box sx={{ px: 2, pb: 2 }}><Empty>{T.towns.none}</Empty></Box> : (
        <Table size="small" aria-labelledby="card-towns" sx={{ ...DENSE, borderTop: few ? 0 : 1, borderColor: 'divider' }}>
          <TableHead>
            <TableRow>
              <TableCell>{T.towns.town}</TableCell>
              {phone ? null : (
                <>
                  <TableCell align="right">{T.towns.villages}</TableCell>
                  <TableCell align="right">{T.towns.workshops}</TableCell>
                  <TableCell align="right">{T.towns.forSale}</TableCell>
                  <TableCell sx={{ pl: 3 }}>{T.towns.status}</TableCell>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={shown} first={PAGE} step={PAGE} label={T.towns.heading} colSpan={cols}>
              {(t) => <TownRow key={rows.indexOf(t)} t={t} phone={phone} cols={cols} />}
            </ShowAll>
          </TableBody>
        </Table>
      )}
      <Typography variant="caption" color="text.secondary" component="p" sx={NOTE}>{T.towns.note}</Typography>
    </SectionCard>
  );
}
