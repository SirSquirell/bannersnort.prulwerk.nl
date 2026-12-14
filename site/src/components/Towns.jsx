// Tab Trade, twee kaarten uit mod a0.5.0: "Tournaments" (world.tournaments) en "Villages and workshops"
// (world.towns + world.workshopSlots), per stad het hoofdproduct van de dorpen en de werkplaatsen.
// De steden zijn gekoppeld aan de handelsdata via townId (zie townsView in extras.js). Alleen tekst uit
// de data; ids komen nooit in het DOM.
import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import { SectionCard, Empty, SmallButton, NUM } from './bits.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n } from '../format.js';
import { tournamentsView, townsView } from '../extras.js';

/* ---------------------------------------------------------------- toernooien */

export function TournamentsCard() {
  const { snap } = useApp();
  const list = useMemo(() => tournamentsView(snap), [snap]);
  if (!list) return null;
  return (
    <SectionCard title={T.tournaments.heading} subheader={list.length ? T.tournaments.sub(list.length, n(list.length)) : null} titleId="card-tournaments">
      {!list.length ? <Empty>{T.tournaments.none}</Empty> : (
        <Box>
          {list.map((t, i) => (
            <Stack key={i} direction="row" alignItems="center" spacing={1.5} sx={{ py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.town}</Typography>
                  {t.hostile ? <Chip size="small" color="warning" variant="outlined" label={T.tournaments.hostile} /> : null}
                </Stack>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
                  {t.prize ? T.tournaments.prize(t.prize) : T.tournaments.prizeUnknown}
                </Typography>
              </Box>
              {t.prizeValue !== null ? (
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(t.prizeValue)}</Typography>
                  <Typography variant="caption" color="text.secondary" component="div">{T.tournaments.worth}</Typography>
                </Box>
              ) : null}
            </Stack>
          ))}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 1.5 }}>{T.tournaments.note}</Typography>
        </Box>
      )}
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- dorpen en werkplaatsen */

const PAGE = 20; // steden per keer: 60 steden met elk een paar regels zijn een lange pagina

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

function TownRow({ t, first }) {
  return (
    <Box sx={{ py: 1.5, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Stack direction="row" alignItems="center" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', rowGap: 0.5, mb: 0.75 }}>
        <Typography variant="body2" component="h3" sx={{ m: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{t.town}</Typography>
        {t.tournament ? <Chip size="small" variant="outlined" label={T.towns.tournament} /> : null}
        {t.hostile ? <Chip size="small" color="warning" variant="outlined" label={T.towns.atWar} /> : null}
        {t.known ? <Typography variant="caption" color="text.secondary" sx={NUM}>{T.towns.prices(t.known, n(t.known))}</Typography> : null}
      </Stack>
      <Box sx={{ display: 'grid', gap: { xs: 1, sm: 3 }, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary" component="h4" sx={{ display: 'block', m: 0, lineHeight: 1.6 }}>{T.towns.villages}</Typography>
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
          <Typography variant="overline" color="text.secondary" component="h4" sx={{ display: 'block', m: 0, lineHeight: 1.6 }}>{T.towns.workshops}</Typography>
          {t.workshops.length ? t.workshops.map((w, i) => <Workshop key={i} w={w} />)
            : <Typography variant="caption" color="text.secondary" component="div">{T.towns.noWorkshops}</Typography>}
        </Box>
      </Box>
    </Box>
  );
}

function Toggle({ on, onClick, label }) {
  return <Chip label={label} onClick={onClick} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} sx={{ height: 36 }} />;
}

export function TownsCard() {
  const { snap } = useApp();
  const v = useMemo(() => townsView(snap), [snap]);
  const [q, setQ] = useState('');
  const [sale, setSale] = useState(false);
  const [mine, setMine] = useState(false);
  const [limit, setLimit] = useState(PAGE);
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
  return (
    <SectionCard title={T.towns.heading} subheader={sub} titleId="card-towns">
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ pb: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder={T.towns.search}
          inputProps={{ 'aria-label': T.towns.search, maxLength: 60 }} sx={{ flex: { xs: '1 1 100%', sm: '0 1 240px' } }} />
        <Toggle on={sale} onClick={() => { setSale((x) => !x); setLimit(PAGE); }} label={T.towns.forSaleOnly} />
        <Toggle on={mine} onClick={() => { setMine((x) => !x); setLimit(PAGE); }} label={T.towns.mineOnly} />
      </Stack>
      {!shown.length ? <Empty>{T.towns.none}</Empty> : (
        <Box sx={{ borderTop: 1, borderColor: 'divider' }}>
          {shown.slice(0, limit).map((t, i) => <TownRow key={i} t={t} first={i === 0} />)}
          {shown.length > limit ? (
            <Box sx={{ pt: 1.5, borderTop: 1, borderColor: 'divider' }}>
              <SmallButton fullWidth onClick={() => setLimit((x) => x + PAGE)} sx={{ borderColor: 'border.main', minHeight: 44 }}>
                {T.towns.showMore(n(Math.min(PAGE, shown.length - limit)), n(shown.length - limit))}
              </SmallButton>
            </Box>
          ) : null}
        </Box>
      )}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 1.5 }}>{T.towns.note}</Typography>
    </SectionCard>
  );
}
