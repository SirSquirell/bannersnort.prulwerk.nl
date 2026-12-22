// Tab Sessions: totalen, lijst van sessies en per sessie voortgang, gevechten en logboek.
import { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';
import Paper from '@mui/material/Paper';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import { useTheme } from '@mui/material/styles';
import { SectionCard, KV, Delta, Empty, NUM, SmallButton } from '../components/bits.jsx';
import EventLog from '../components/EventLog.jsx';
import LoadMore from '../components/LoadMore.jsx';
import { GoldIcon, TroopsIcon, RenownIcon, InfluenceIcon, RealmIcon, TradeIcon, ForwardIcon, BackIcon, VictoryIcon, PlansIcon, ShieldIcon, ShipIcon, RetryIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, str, sum, n, signed, plural, about, realDate, dayLabel, pct } from '../format.js';
import { goldSpan, battleStats, ratio, winShare, battleKind, isNaval } from '../model.js';
import { AuthError, messageOf } from '../api.js';

export default function Sessions({ mobile }) {
  const { sessions, sessionData, loadSession, currentSessionId } = useApp();
  const [sel, setSel] = useState(() => (sessions.some((s) => s.id === currentSessionId) ? currentSessionId : sessions[0]?.id));
  const [open, setOpen] = useState(false);
  const id = sessions.some((s) => s.id === sel) ? sel : sessions[0]?.id;
  const summary = sessions.find((s) => s.id === id);
  const data = id ? sessionData[id] : null;
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    if (id && !sessionData[id]) loadSession(id).catch((e) => { if (!(e instanceof AuthError)) setError(messageOf(e)); });
  }, [id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sessions.length) return <Paper variant="outlined" sx={{ p: 3 }}><Empty>{T.sessions.none}</Empty></Paper>;

  const detail = data
    ? <SessionDetail key={id} data={data} summary={summary} onBack={mobile ? () => setOpen(false) : null} />
    : (
      <Stack alignItems="center" sx={{ py: 6 }} role="status">
        {error ? (
          <>
            <Typography variant="body2" color="error.main" role="alert" sx={{ textAlign: 'center' }}>{T.sessions.sessionFailed(error)}</Typography>
            <SmallButton onClick={() => setAttempt((a) => a + 1)} startIcon={<RetryIcon sx={{ fontSize: 18 }} />} sx={{ mt: 1.5 }}>{T.retry}</SmallButton>
          </>
        ) : <><CircularProgress size={28} /><Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{T.loading}</Typography></>}
      </Stack>
    );

  const left = (
    <Stack spacing={2}>
      <Totals />
      <SessionList selected={id} onSelect={(sid) => { setSel(sid); if (mobile) { setOpen(true); window.scrollTo(0, 0); } }} />
      <LoadMore what={T.sessions.whatCasualties} />
    </Stack>
  );

  if (mobile) return open ? detail : left;
  return (
    <Grid container spacing={3} alignItems="flex-start">
      <Grid item xs={12} md={5} lg={4} xl={3.5}>{left}</Grid>
      <Grid item xs={12} md={7} lg={8} xl={8.5}>{detail}</Grid>
    </Grid>
  );
}

function Totals() {
  const { sessions, sessionData } = useApp();
  const tw = sum(sessions, (s) => s.won);
  const tl = sum(sessions, (s) => s.lost);
  const tb = sum(sessions, (s) => s.battles);
  const played = sum(sessions, (s) => (isNum(s.updatedAt) && isNum(s.startedAt) ? s.updatedAt - s.startedAt : null));
  const firsts = sessions.map((s) => obj(s.start).day).filter(isNum);
  const lasts = sessions.map((s) => obj(s.end).day).filter(isNum);
  const firstDay = firsts.length ? Math.min(...firsts) : null;
  const lastDay = lasts.length ? Math.max(...lasts) : null;
  const loaded = sessions.filter((s) => sessionData[s.id]);
  const all = battleStats(loaded.flatMap((s) => arr(obj(obj(sessionData[s.id]).session).events)));
  return (
    <SectionCard title={T.sessions.all} titleId="card-totals">
      <KV rows={[
        [T.sessions.count, n(sessions.length)],
        isNum(firstDay) && isNum(lastDay) ? [T.sessions.campaignDays, n(lastDay - firstDay), null, T.sessions.dayToDay(n(firstDay), n(lastDay))] : null,
        [T.sessions.timePlayed, about(played) || T.dash],
        [T.sessions.battles, n(tb), null, T.sessions.wonLost(n(tw), n(tl))],
        [T.sessions.ratio, ratio(tw, tl), null, winShare(tw, tl)],
        [T.sessions.ownCasualties, n(all.ownLoss), null, loaded.length < sessions.length ? T.sessions.partOf(n(loaded.length), n(sessions.length)) : null],
      ]} />
    </SectionCard>
  );
}

function SessionList({ selected, onSelect }) {
  const { sessions } = useApp();
  return (
    <Card component="section" aria-labelledby="card-sessionlist">
      <CardHeader title={T.sessions.heading} subheader={plural(sessions.length, 'session')} titleTypographyProps={{ component: 'h2', id: 'card-sessionlist' }} />
      <List disablePadding sx={{ px: 1, pb: 1 }}>
        {sessions.map((s, i) => {
          const st = obj(s.start);
          const en = obj(s.end);
          const days = isNum(st.day) && isNum(en.day) ? plural(Math.round(en.day - st.day), 'day') : null;
          const g = goldSpan(st, en);
          const gold = g.from !== null && g.to !== null ? (g.purse ? T.sessions.purseDelta : T.sessions.goldDelta)(signed(g.to - g.from)) : null;
          return (
            <ListItemButton key={s.id} selected={s.id === selected} onClick={() => onSelect(s.id)} aria-current={s.id === selected ? 'true' : undefined}
              sx={{ borderRadius: 1, mb: 0.5, alignItems: 'flex-start', py: 1.25, display: 'block' }}>
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Typography variant="body2" sx={{ fontWeight: 500 }}>{realDate(s.startedAt)}{i === 0 ? ` · ${T.sessions.latest}` : ''}</Typography>
                {isNum(s.battles) ? <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{`${n(s.won || 0)}–${n(s.lost || 0)}`}</Typography> : null}
              </Stack>
              <Stack direction="row" justifyContent="space-between" spacing={1}>
                <Typography variant="caption" component="span" color="text.secondary">
                  {[about(isNum(s.updatedAt) && isNum(s.startedAt) ? s.updatedAt - s.startedAt : null), days].filter(Boolean).join(' · ')}
                </Typography>
                {gold ? <Typography variant="caption" color="text.secondary" sx={NUM} component="span">{gold}</Typography> : null}
              </Stack>
            </ListItemButton>
          );
        })}
      </List>
    </Card>
  );
}

function FromTo({ label, Icon, from, to, digits = 0, note }) {
  const d = isNum(from) && isNum(to) ? Math.round((to - from) * 10) / 10 : null;
  return (
    <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ color: 'text.secondary', mb: 1 }}>
        <Icon sx={{ fontSize: 18 }} aria-hidden="true" />
        <Typography variant="body2" component="h3" sx={{ fontWeight: 500 }}>{label}</Typography>
      </Stack>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ flexWrap: 'wrap', ...NUM }}>
        <Typography variant="body1" color="text.secondary" sx={NUM}>{n(from, digits)}</Typography>
        <ForwardIcon sx={{ fontSize: 16, color: 'text.secondary' }} aria-hidden="true" />
        <Typography variant="h6" component="p" sx={NUM}>{n(to, digits)}</Typography>
      </Stack>
      <Delta value={d} digits={digits} />
      {note ? <Typography variant="caption" color="text.secondary" component="div">{note}</Typography> : null}
    </Paper>
  );
}

function SessionDetail({ data, summary, onBack }) {
  const theme = useTheme();
  const [showAll, setShowAll] = useState(false);
  const ses = obj(data.session);
  const st = obj(ses.start);
  const en = obj(obj(data.snapshot).key);
  const events = arr(ses.events);
  const bs = battleStats(events);
  const trades = events.filter((e) => e.type === 'trade');
  const balance = sum(trades, (t) => (isNum(t.earned) ? t.earned : 0) - (isNum(t.spent) ? t.spent : 0));
  const end = isNum(data.receivedAt) ? data.receivedAt : obj(summary).updatedAt;
  const days = isNum(st.day) && isNum(en.day) ? en.day - st.day : null;
  const played = isNum(end) && isNum(ses.startedAt) ? about(end - ses.startedAt) : null;
  const sub = [
    isNum(st.day) && isNum(en.day) ? T.sessions.dayRange(n(Math.floor(st.day)), n(Math.floor(en.day))) : null,
    isNum(days) ? plural(Math.round(days), 'campaignDay') : null,
    played ? T.sessions.played(played) : null,
  ].filter(Boolean).join(' · ');
  const gold = goldSpan(st, en);
  const tiles = [
    ['gold', gold.purse ? T.sessions.goldPurse : T.sessions.gold, GoldIcon, 0],
    ['troops', T.sessions.troops, TroopsIcon, 0],
    ['renown', T.sessions.renown, RenownIcon, 1],
    ['influence', T.sessions.influence, InfluenceIcon, 1],
    ['fiefs', T.sessions.fiefs, RealmIcon, 0],
  ].filter(([k]) => isNum(st[k]) || isNum(en[k]));
  const battles = events.filter((e) => e.type === 'battle').reverse();
  const first = battles.slice(0, 3);
  const rest = battles.slice(3);

  return (
    <Stack spacing={2}>
      <Stack direction="row" alignItems="center" spacing={1}>
        {onBack ? <IconButton onClick={onBack} aria-label={T.sessions.back} edge="start"><BackIcon /></IconButton> : null}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h5" component="h2" sx={{ fontSize: { xs: '1.25rem', md: '1.5rem' } }}>{realDate(ses.startedAt)}</Typography>
          {sub ? <Typography variant="body2" color="text.secondary">{sub}</Typography> : null}
        </Box>
      </Stack>

      <Box>
        <Grid container spacing={2}>
          {tiles.map(([k, label, Icon, digits]) => (
            <Grid item xs={6} sm={4} key={k}><FromTo label={label} Icon={Icon} from={k === 'gold' ? gold.from : st[k]} to={k === 'gold' ? gold.to : en[k]} digits={digits} note={k === 'gold' && gold.bank ? T.sessions.goldWithBank : null} /></Grid>
          ))}
          {trades.length ? (
            <Grid item xs={6} sm={4}>
              <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ color: 'text.secondary', mb: 1 }}>
                  <TradeIcon sx={{ fontSize: 18 }} aria-hidden="true" />
                  <Typography variant="body2" component="h3" sx={{ fontWeight: 500 }}>{T.sessions.trade}</Typography>
                </Stack>
                <Typography variant="h6" component="p" sx={NUM}>{signed(balance)}</Typography>
                <Typography variant="caption" color="text.secondary">{plural(trades.length, 'trade')}</Typography>
              </Paper>
            </Grid>
          ) : null}
        </Grid>
      </Box>

      <SectionCard title={T.sessions.battles} titleId="card-battles">
        <Box sx={{ display: 'grid', columnGap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          <KV rows={[
            [T.sessions.fought, n(bs.count)],
            [T.sessions.won, n(bs.won), bs.won ? 'up' : null],
            [T.sessions.lost, n(bs.lost), bs.lost ? 'down' : null],
          ]} />
          <KV rows={[
            [T.sessions.ratio, ratio(bs.won, bs.lost), null, winShare(bs.won, bs.lost)],
            [T.sessions.ownCasualties, n(bs.ownLoss), null, bs.died ? T.sessions.killedInParty(n(bs.died)) : null],
            [T.sessions.enemyCasualties, n(bs.enemyLoss)],
          ]} />
        </Box>
      </SectionCard>

      {battles.length ? (
        <Box component="section" aria-labelledby="h-results">
          <Typography variant="h6" component="h2" id="h-results" sx={{ mb: 1.5 }}>{T.sessions.battleResults}</Typography>
          <Grid container spacing={2}>
            {first.map((b, i) => <Grid item xs={12} md={6} xl={4} key={i}><BattleCard b={b} /></Grid>)}
          </Grid>
          {rest.length ? (
            <>
              {/* De overige gevechten in een eigen raster dat openklapt; het logboek eronder schuift mee in plaats van te springen. */}
              <Collapse in={showAll} id="more-battles" timeout={theme.transitions.duration.standard} easing={theme.transitions.easing.easeOut}>
                <Grid container spacing={2} sx={{ pt: 2 }}>
                  {rest.map((b, i) => <Grid item xs={12} md={6} xl={4} key={i}><BattleCard b={b} /></Grid>)}
                </Grid>
              </Collapse>
              {showAll ? null : (
                <Box sx={{ mt: 2 }}>
                  <SmallButton onClick={() => setShowAll(true)} aria-expanded={showAll} aria-controls="more-battles">{T.sessions.showAll(n(battles.length))}</SmallButton>
                </Box>
              )}
            </>
          ) : null}
        </Box>
      ) : (
        <Paper variant="outlined" sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
          <ShieldIcon sx={{ fontSize: 28 }} aria-hidden="true" />
          <Typography variant="body2" sx={{ mt: 1 }}>{T.sessions.noBattles}</Typography>
        </Paper>
      )}

      <Card component="section" aria-labelledby="card-log">
        <CardHeader title={T.sessions.log} subheader={plural(events.length, 'event')} titleTypographyProps={{ component: 'h2', id: 'card-log' }} />
        <EventLog events={events} />
      </Card>
    </Stack>
  );
}

function Side({ title, side, align }) {
  const start = isNum(side.remaining) && isNum(side.casualties) ? side.remaining + side.casualties : null;
  const parties = Array.isArray(side.parties) ? side.parties.length : isNum(side.parties) ? side.parties : null;
  return (
    <Box sx={{ textAlign: align, minWidth: 0, flex: 1 }}>
      <Typography variant="caption" color="text.secondary" component="div">{title}</Typography>
      <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{txt(side.leader, title)}</Typography>
      {isNum(start) ? (
        <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>
          {(parties > 1 ? plural(parties, 'party') + ' · ' : '') + plural(start, 'man')}
        </Typography>
      ) : null}
    </Box>
  );
}

function BattleCard({ b }) {
  const won = b.result === 'won';
  const lost = b.result === 'lost';
  const own = obj(b.own);
  const foe = obj(b.enemy);
  const ownStart = isNum(own.remaining) && isNum(own.casualties) ? own.remaining + own.casualties : null;
  const foeStart = isNum(foe.remaining) && isNum(foe.casualties) ? foe.remaining + foe.casualties : null;
  const total = (ownStart || 0) + (foeStart || 0);
  const opp = txt(foe.leader, txt(b.text, T.battle.theEnemy));
  const naval = isNaval(b);
  const meta = [naval ? null : battleKind(b.kind), str(b.settlement) ? T.battle.at(b.settlement) : null, txt(b.date, dayLabel(b))].filter(Boolean).join(' · ');
  const shipLoss = isNum(own.shipCasualties) || isNum(foe.shipCasualties);
  const gains = [];
  if (isNum(b.renown) && b.renown) gains.push(T.battle.renown(n(b.renown, 1)));
  if (isNum(b.influence) && b.influence) gains.push(T.battle.influence(n(b.influence, 1)));
  if (isNum(b.plunder) && b.plunder) gains.push(T.battle.loot(n(b.plunder)));
  if (isNum(b.died) && b.died) gains.push(T.battle.died(plural(b.died, 'man'), isNum(b.woundedInBattle) && b.woundedInBattle ? n(b.woundedInBattle) : null));
  return (
    <Card component="article">
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
          <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Chip size="small" label={won ? T.battle.victory : lost ? T.battle.defeat : T.battle.draw}
              color={won ? 'primary' : lost ? 'error' : 'default'} variant={won ? 'filled' : 'outlined'}
              icon={won ? <VictoryIcon sx={{ fontSize: 16 }} /> : <PlansIcon sx={{ fontSize: 16 }} />} />
            {naval ? <Chip size="small" variant="outlined" label={T.battle.naval} icon={<ShipIcon sx={{ fontSize: 16 }} />} /> : null}
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>{meta}</Typography>
        </Stack>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500, mb: 2, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
          {won || lost ? T.battle.against(opp) : opp}
        </Typography>
        <Stack direction="row" justifyContent="space-between" spacing={2} sx={{ mb: 1 }}>
          <Side title={T.battle.yourSide} side={own} align="left" />
          <Side title={T.battle.enemy} side={foe} align="right" />
        </Stack>
        {total > 0 && (ownStart || 0) >= 0 && (foeStart || 0) >= 0 ? (
          <Box sx={{ display: 'flex', height: 8, borderRadius: '4px', overflow: 'hidden', mb: 1.5, gap: '2px' }} aria-hidden="true">
            <Box sx={{ width: pct(((ownStart || 0) / total) * 100) + '%', bgcolor: 'primary.main' }} />
            <Box sx={{ flex: 1, bgcolor: 'chart.muted' }} />
          </Box>
        ) : null}
        <Table size="small" sx={{ '& td': { px: 0, py: 0.75 } }}>
          <TableBody>
            <TableRow>
              <TableCell><Typography variant="caption" color="text.secondary">{T.battle.casualties}</Typography></TableCell>
              <TableCell align="left"><Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(own.casualties)}</Typography></TableCell>
              <TableCell align="right"><Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(foe.casualties)}</Typography></TableCell>
            </TableRow>
            <TableRow sx={shipLoss ? undefined : { '& td': { borderBottom: 0 } }}>
              <TableCell><Typography variant="caption" color="text.secondary">{T.battle.remaining}</Typography></TableCell>
              <TableCell align="left"><Typography variant="body2" sx={NUM}>{n(own.remaining)}</Typography></TableCell>
              <TableCell align="right"><Typography variant="body2" sx={NUM}>{n(foe.remaining)}</Typography></TableCell>
            </TableRow>
            {shipLoss ? (
              <TableRow sx={{ '& td': { borderBottom: 0 } }}>
                <TableCell><Typography variant="caption" color="text.secondary">{T.battle.shipsLost}</Typography></TableCell>
                <TableCell align="left"><Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(own.shipCasualties)}</Typography></TableCell>
                <TableCell align="right"><Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(foe.shipCasualties)}</Typography></TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        {gains.length ? (
          <>
            <Divider sx={{ my: 1.5 }} />
            {gains.map((g, i) => <Typography key={i} variant="caption" color="text.secondary" component="p" sx={{ m: 0, ...NUM }}>{g}</Typography>)}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
