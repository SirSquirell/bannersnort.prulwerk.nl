// Eén sessie: wat er veranderde, de gevechten en het logboek. In het paneel van Chronicle of in de dialoog. Een sessie waarvan de
// dienst de events wegliet, wordt hier alsnog opgehaald.
import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import EventLog from './EventLog.jsx';
import { KV, Delta, NUM, SmallButton, TOUCH } from './bits.jsx';
import { GoldIcon, TroopsIcon, RenownIcon, InfluenceIcon, RealmIcon, TradeIcon, ForwardIcon, RetryIcon } from './icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, plot, str, sum, n, signed, plural, about, dayLabel } from '../format.js';
import { goldSpan, battleStats, ratio, winShare } from '../model.js';
import { AuthError, messageOf } from '../api.js';

const span = (s) => (isNum(s.updatedAt) && isNum(s.startedAt) ? s.updatedAt - s.startedAt : null);
export const playedText = (s) => about(span(s));
// De speelperiode: de datums uit het spel, anders de dagnummers.
export function periodText(s) {
  const at = (k) => str(k.date) || dayLabel(k);
  const [a, b] = [at(s.start), at(s.end)];
  return a && b ? T.chronicle.dates(a, b) : a || b || T.dash;
}

// Korte zinnen over wat er van deze sessie ontbreekt. Leeg als alles er is.
export function gapsOf(s) {
  const C = T.chronicle;
  return [
    s.unreadable ? C.unreadable : null,
    s.eventsCapped ? C.capped(plural(s.events.length, 'event')) : null,
    s.seriesCapped ? C.chartCapped : null,
  ].filter(Boolean);
}

function FromTo({ label, Icon, from, to, digits = 0, note }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" alignItems="center" spacing={0.75} sx={{ color: 'text.secondary', mb: 0.5 }}>
        <Icon sx={{ fontSize: 16 }} aria-hidden="true" />
        <Typography variant="caption" component="h3">{label}</Typography>
      </Stack>
      <Stack direction="row" alignItems="center" useFlexGap sx={{ columnGap: 0.75, flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary" sx={NUM}>{n(from, digits)}</Typography>
        <ForwardIcon sx={{ fontSize: 14, color: 'text.secondary' }} aria-hidden="true" />
        <Typography variant="body1" sx={{ ...NUM, fontWeight: 500 }}>{n(to, digits)}</Typography>
      </Stack>
      <Delta value={isNum(from) && isNum(to) ? Math.round((to - from) * 10) / 10 : null} digits={digits} />
      {note ? <Typography variant="caption" color="text.secondary" component="div">{note}</Typography> : null}
    </Paper>
  );
}

// s: een sessie uit timeline (chronicle.js); near: zie EventDetail.
export default function SessionDetail({ s, near }) {
  const { loadSession } = useApp();
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const { id, omitted } = s;
  useEffect(() => {
    if (!omitted) return undefined;
    let gone = false;
    setError(null);
    loadSession(id).catch((e) => { if (!gone && !(e instanceof AuthError)) setError(messageOf(e)); });
    return () => { gone = true; };
  }, [id, omitted, attempt, loadSession]);

  const S = T.sessions;
  const { start: st, end: en, events } = s;
  const gold = goldSpan(st, en);
  const tiles = [
    ['gold', gold.purse ? S.goldPurse : S.gold, GoldIcon, 0],
    ['troops', S.troops, TroopsIcon, 0],
    ['renown', S.renown, RenownIcon, 1],
    ['influence', S.influence, InfluenceIcon, 1],
    ['fiefs', S.fiefs, RealmIcon, 0],
  ].filter(([k]) => isNum(st[k]) || isNum(en[k]));
  const bs = battleStats(events);
  const trades = events.filter((e) => e.type === 'trade');
  const known = trades.every((t) => plot(t.earned) && plot(t.spent));

  return (
    <Stack spacing={2}>
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
        {tiles.map(([k, label, Icon, digits]) => (
          <FromTo key={k} label={label} Icon={Icon} from={k === 'gold' ? gold.from : st[k]} to={k === 'gold' ? gold.to : en[k]} digits={digits} note={k === 'gold' && gold.bank ? S.goldWithBank : null} />
        ))}
        {trades.length ? (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" alignItems="center" spacing={0.75} sx={{ color: 'text.secondary', mb: 0.5 }}>
              <TradeIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              <Typography variant="caption" component="h3">{S.trade}</Typography>
            </Stack>
            <Typography variant="body1" sx={{ ...NUM, fontWeight: 500 }}>{known ? signed(sum(trades, (t) => t.earned - t.spent)) : T.dash}</Typography>
            <Typography variant="caption" color="text.secondary">{plural(trades.length, 'trade')}</Typography>
          </Paper>
        ) : null}
      </Box>
      {omitted ? (
        <Stack alignItems="center" sx={{ py: 3 }} role="status">
          {error ? (
            <>
              <Typography variant="body2" color="error.main" role="alert" sx={{ textAlign: 'center' }}>{S.failed(error)}</Typography>
              <Box sx={{ mt: 1.5, ...TOUCH }}><SmallButton onClick={() => setAttempt((a) => a + 1)} startIcon={<RetryIcon sx={{ fontSize: 18 }} />}>{T.retry}</SmallButton></Box>
            </>
          ) : <><CircularProgress size={28} /><Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{T.loading}</Typography></>}
        </Stack>
      ) : (
        <>
          {bs.count ? (
            <KV title={S.battles} rows={[
              [S.fought, n(bs.count), null, T.chronicle.battleSplit(n(bs.won), n(bs.lost))],
              [S.ratio, ratio(bs.won, bs.lost), null, winShare(bs.won, bs.lost)],
              [S.ownCasualties, n(bs.ownLoss), null, bs.died ? S.killedInParty(n(bs.died)) : null],
              [S.enemyCasualties, n(bs.enemyLoss)],
            ]} />
          ) : null}
          <Box component="section">
            <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block', mb: 0.5 }}>{S.log}</Typography>
            {/* De rijen lopen door tot de rand van het paneel of de dialoog. */}
            <Box sx={{ mx: { xs: -2, sm: -2 } }}><EventLog key={id} s={s} near={near} /></Box>
          </Box>
          {gapsOf(s).map((g) => <Typography key={g} variant="caption" color="text.secondary">{g}</Typography>)}
        </>
      )}
    </Stack>
  );
}
