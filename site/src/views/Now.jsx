// Tab Now: de sfeerband en daaronder vier onderdelen (zie Sections.jsx). Overview: waarschuwingen, kerncijfers,
// leengoederen, notabelen waar je bent, quests en clan; Money: financiën, werkplaatsen en karavanen; People:
// de clanleden; Party: party en vloot.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemText from '@mui/material/ListItemText';
import LinearProgress from '@mui/material/LinearProgress';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import ButtonBase from '@mui/material/ButtonBase';
import Collapse from '@mui/material/Collapse';
import Tooltip from '@mui/material/Tooltip';
import SceneBand from '../components/SceneBand.jsx';
import Sections from '../components/Sections.jsx';
import ShowAll from '../components/ShowAll.jsx';
import DetailDialog from '../components/DetailDialog.jsx';
import FiefExplain from '../components/FiefExplain.jsx';
import { HereNowCard } from '../components/Recruits.jsx';
import { SectionCard, KV, Row, Line, Lines, Delta, Sparkline, Metric, FocusBlocks, SmallButton, Empty, NUM, DENSE, TOUCH, toneColor } from '../components/bits.jsx';
import {
  GoldIcon, InfluenceIcon, TroopsIcon, FoodIcon, MoraleIcon, HealthIcon, NoGovernorIcon, WarnIcon, ErrorIcon, FlagshipIcon,
} from '../components/icons.js';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, str, yes, n, signed, plural, pct, plot } from '../format.js';
import { alerts, tierInfo, where, memberRole, memberWhere, tone, warInfo, bankInterest, kingdomLine } from '../model.js';
import { traitText } from '../traits.js';
import { mentorsView } from '../extras.js';

// Alleen een echt getal kan te laag zijn; null < 25 is in JavaScript waar.
const below = (v, limit) => isNum(v) && v < limit;
const fiefType = (f) => (f.type === 'town' ? T.fief.town : f.type === 'castle' ? T.fief.castle : null);

// Initialen uit een naam in elk schrift; namen komen uit het spel.
function initials(name) {
  const words = String(name || '').split(/\s+/).filter(Boolean);
  const caps = words.filter((w) => /^\p{Lu}/u.test(w)).slice(0, 2);
  const pick = caps.length ? caps : words.slice(0, 1);
  return pick.map((w) => Array.from(w)[0]).join('') || '?';
}

export function cultureLine(snap, look) {
  const hero = obj(snap.hero);
  const name = typeof hero.culture === 'string' && hero.culture ? hero.culture : look.kit.label && look.key !== 'generic' ? look.kit.label : null;
  return name ? T.clan.culture(name) : null;
}

function AlertGrid({ items, sx }) {
  return (
    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, ...sx }}>
      {items.map((a, i) => (
        <Alert key={i} role="note" severity={a.level === 'bad' ? 'error' : 'warning'} sx={{ py: 0.25, alignItems: 'center' }}
          icon={a.level === 'bad' ? <ErrorIcon fontSize="inherit" aria-label={T.alert.urgent} /> : <WarnIcon fontSize="inherit" aria-label={T.alert.warning} />}>
          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{a.text}</Typography>
        </Alert>
      ))}
    </Box>
  );
}

// Dringend staat vooraan; de rest klapt uit, zodat de kerncijfers niet onder de meldingen verdwijnen.
function Alerts({ list, mobile }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const limit = Math.max(mobile ? 3 : 6, list.filter((a) => a.level === 'bad').length);
  return (
    <Box component="section" aria-label={T.alert.heading} sx={TOUCH}>
      <AlertGrid items={list.slice(0, limit)} />
      {list.length > limit ? (
        <>
          {/* De rest klapt uit in een eigen raster, zodat wat eronder staat niet verspringt. */}
          <Collapse in={all} id="more-alerts" timeout={theme.transitions.duration.standard} easing={theme.transitions.easing.easeOut}>
            <AlertGrid items={list.slice(limit)} sx={{ pt: 1 }} />
          </Collapse>
          <Box sx={{ mt: 1 }}>
            <SmallButton onClick={() => setAll((v) => !v)} aria-expanded={all} aria-controls="more-alerts">
              {all ? T.alert.showFewer : T.alert.showMore(n(list.length - limit))}
            </SmallButton>
          </Box>
        </>
      ) : null}
    </Box>
  );
}

// Een onderdeel waar deze speler niets te zien heeft (oude mod, lege campagne) staat niet in de schakelaar.
// Het goud in de buidel telt niet mee voor Money: dat staat al bij de kerncijfers.
function hasMoney(snap) {
  return isNum(obj(snap.finance).dailyChange) || isNum(obj(snap.key).bank) || isNum(obj(snap.party).wage)
    || arr(snap.workshops).length > 0 || arr(snap.caravans).length > 0;
}
const PARTY_KEYS = ['troops', 'healthy', 'wounded', 'prisoners', 'food', 'foodDays', 'morale', 'wage', 'speed'];
const hasParty = (snap) => PARTY_KEYS.some((k) => isNum(obj(snap.party)[k])) || arr(obj(snap.party).roster).length > 0 || isObj(snap.fleet);

export default function Now({ mobile }) {
  const { snap, data, look, portrait } = useApp();
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const [detail, setDetail] = useState(null);
  const members = arr(snap.members).filter((m) => !yes(m.isChild));
  const heroName = str(hero.name);
  const sub = [kingdomLine(snap), heroName ? `${heroName}${isNum(hero.level) ? ', ' + T.clan.level(n(hero.level)) : ''}` : null].filter(Boolean).join(' · ');
  const P = T.now.parts;

  return (
    <Stack spacing={{ xs: 2, md: 3 }}>
      <SceneBand mobile={mobile} title={txt(c.name, txt(hero.name, T.clan.yourClan))} overline={cultureLine(snap, look)} sub={sub} tier={tierInfo(snap)} portrait={portrait} heroName={heroName} traits={traitText(hero.traits)} />

      <Sections id="now" label={P.label} sections={[
        { key: 'overview', label: P.overview, content: <OverviewPart snap={snap} data={data} mobile={mobile} onFief={(f) => setDetail({ kind: 'fief', item: f })} /> },
        hasMoney(snap) ? { key: 'money', label: P.money, content: <MoneyPart snap={snap} data={data} /> } : null,
        members.length ? { key: 'people', label: P.people, content: <MembersCard members={members} onOpen={(m) => setDetail({ kind: 'member', item: m })} /> } : null,
        hasParty(snap) ? { key: 'party', label: P.party, content: <PartyPart snap={snap} /> } : null,
      ]} />

      <MemberDialog open={detail?.kind === 'member'} m={detail?.kind === 'member' ? detail.item : null} snap={snap} onClose={() => setDetail(null)} />
      <FiefDialog open={detail?.kind === 'fief'} f={detail?.kind === 'fief' ? detail.item : null} onClose={() => setDetail(null)} />
    </Stack>
  );
}

// Twee kolommen pas vanaf lg, en kaarten zo hoog als hun inhoud (alignItems), zoals op Realm.
function OverviewPart({ snap, data, mobile, onFief }) {
  const list = alerts(snap);
  const fiefs = arr(snap.fiefs);
  // Notabelen in de nederzetting waar de speler nu is, met hun rekruten (mod a0.4.0).
  const here = arr(obj(snap.relations).localNotables).filter((x) => str(x.name));
  return (
    <Stack spacing={2} useFlexGap>
      {list.length ? <Alerts list={list} mobile={mobile} /> : null}
      <Kpis snap={snap} data={data} />
      {fiefs.length ? <FiefsCard fiefs={fiefs} mobile={mobile} onOpen={onFief} /> : null}
      <Grid container spacing={2} alignItems="flex-start">
        {here.length ? <Grid item xs={12} lg={6}><HereNowCard list={here} /></Grid> : null}
        <Grid item xs={12} lg={6}>
          {here.length ? <Stack spacing={2}><QuestsCard snap={snap} /><ClanCard snap={snap} /></Stack> : <QuestsCard snap={snap} />}
        </Grid>
        {here.length ? null : <Grid item xs={12} lg={6}><ClanCard snap={snap} /></Grid>}
      </Grid>
    </Stack>
  );
}

function MoneyPart({ snap, data }) {
  const ws = arr(snap.workshops);
  const cv = arr(snap.caravans);
  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} lg={6}><FinanceCard snap={snap} data={data} /></Grid>
      {ws.length || cv.length ? (
        <Grid item xs={12} lg={6}>
          <Stack spacing={2}>
            {ws.length ? <WorkshopsCard ws={ws} /> : null}
            {cv.length ? <CaravansCard cv={cv} /> : null}
          </Stack>
        </Grid>
      ) : null}
    </Grid>
  );
}

// De vloot (War Sails) staat naast de party, alleen als de mod hem meestuurt.
function PartyPart({ snap }) {
  const fleet = isObj(snap.fleet) ? snap.fleet : null;
  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} lg={fleet ? 6 : 12}><PartyCard snap={snap} /></Grid>
      {fleet ? <Grid item xs={12} lg={6}><FleetCard fleet={fleet} /></Grid> : null}
    </Grid>
  );
}

/* ---------------------------------------------------------------- kerncijfers */

function Kpis({ snap, data }) {
  const theme = useTheme();
  // Op de telefoon lager: de zes kaarten samen binnen een half scherm.
  const sparkHeight = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true }) ? 24 : 36;
  const p = obj(snap.party);
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const key = obj(snap.key);
  const ses = obj(obj(data).session);
  const start = obj(ses.start);
  const series = arr(ses.series);
  const pick = (k, now) => {
    const s = series.map((x) => x[k]).filter(isNum);
    return isNum(now) ? [...s, now] : s;
  };
  const since = (k, now) => {
    const from = isNum(start[k]) ? start[k] : series.length && isNum(series[0][k]) ? series[0][k] : null;
    return isNum(from) && isNum(now) ? Math.round((now - from) * 10) / 10 : null;
  };

  const purse = isNum(hero.gold) ? hero.gold : key.gold;
  // Met bank (mag negatief): goud in de buidel plus bank. Sparkline en verschil dan alleen uit punten
  // die zelf een bank hebben, anders telt de hele bank als winst deze sessie.
  const bank = isNum(key.bank) ? key.bank : null;
  const gold = bank != null && isNum(purse) ? purse + bank : purse;
  const totalOf = (x) => (bank == null ? x.gold : isNum(x.gold) && isNum(x.bank) ? x.gold + x.bank : null);
  const goldSeries = [...series.map(totalOf).filter(isNum), ...(isNum(gold) ? [gold] : [])];
  const goldFrom = isNum(totalOf(start)) ? totalOf(start) : series.map(totalOf).find(isNum);
  const goldDelta = isNum(goldFrom) && isNum(gold) ? Math.round(gold - goldFrom) : null;
  const influence = isNum(c.influence) ? c.influence : key.influence;
  const troops = isNum(p.troops) ? p.troops : key.troops;
  const hpPct = isNum(hero.hp) && isNum(hero.maxHp) && hero.maxHp > 0 ? pct(Math.round((hero.hp / hero.maxHp) * 100)) : null;

  const items = [
    { key: 'gold', label: T.kpi.gold, Icon: GoldIcon, value: n(gold), sub: bank != null ? T.kpi.goldBank(n(purse), n(bank)) : T.kpi.goldSub, series: goldSeries, delta: goldDelta },
    { key: 'influence', label: T.kpi.influence, Icon: InfluenceIcon, value: n(influence, 1), sub: txt(c.kingdom, T.kpi.noKingdom), series: pick('influence', influence), delta: since('influence', influence), digits: 1 },
    {
      key: 'troops', label: T.kpi.troops, Icon: TroopsIcon,
      value: n(troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : ''),
      sub: isNum(p.healthy) || isNum(p.wounded) ? T.kpi.troopsSub(n(p.healthy), n(p.wounded)) : null,
      series: pick('troops', troops), delta: since('troops', troops),
    },
    {
      key: 'food', label: T.kpi.food, Icon: FoodIcon,
      value: isNum(p.foodDays) ? plural(p.foodDays, 'day') : T.dash,
      valueTone: tone(p.foodDays, 4, 8),
      sub: isNum(p.food) ? (isNum(p.foodChange) ? T.kpi.foodSub(n(p.food, 1), signed(p.foodChange, 1)) : T.kpi.foodOnly(n(p.food, 1))) : null,
      series: pick('food', p.food),
    },
    { key: 'morale', label: T.kpi.morale, Icon: MoraleIcon, value: n(p.morale, 1), valueTone: tone(p.morale, 30, 50), sub: isNum(p.morale) ? T.kpi.moraleSub : null, series: pick('morale', p.morale), delta: since('morale', p.morale), digits: 1 },
    {
      key: 'health', label: T.kpi.health, Icon: HealthIcon,
      value: isNum(hero.hp) ? n(hero.hp) + (isNum(hero.maxHp) ? ' / ' + n(hero.maxHp) : '') : T.dash,
      sub: str(hero.name), bar: hpPct,
    },
  ];

  return (
    <Box component="section" aria-label={T.keyFigures}>
      <Grid container spacing={{ xs: 1.5, sm: 2 }}>
        {items.map((k) => (
          <Grid item xs={6} sm={4} xl={2} key={k.key}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1, sm: 2 } } }}>
                <Stack direction="row" alignItems="center" sx={{ color: 'text.secondary', mb: { xs: 0, sm: 1 }, gap: 1 }}>
                  <k.Icon sx={{ fontSize: 18, display: { xs: 'none', sm: 'inline-block' } }} aria-hidden="true" />
                  <Typography variant="body2" component="h3" sx={{ fontWeight: 500, flex: 1 }}>{k.label}</Typography>
                  <Delta value={k.delta} digits={k.digits || 0} label={T.kpi.sinceStart} />
                </Stack>
                <Typography variant="h5" component="p" sx={{ ...NUM, fontSize: { xs: '1.25rem', md: '1.5rem' }, color: toneColor(k.valueTone), overflowWrap: 'anywhere' }}>{k.value}</Typography>
                <Typography variant="caption" color="text.secondary" component="div" noWrap title={k.sub || undefined} sx={{ mb: { xs: 0.5, sm: 1.5 } }}>{k.sub || ' '}</Typography>
                {k.bar != null ? (
                  <Box sx={{ height: sparkHeight, display: 'flex', alignItems: 'flex-end', pb: 1 }}>
                    <LinearProgress variant="determinate" value={k.bar} color={k.bar < 40 ? 'error' : 'primary'} sx={{ width: '100%' }} aria-label={T.member.healthAria(n(k.bar))} />
                  </Box>
                ) : (
                  <Sparkline data={k.series || []} height={sparkHeight} />
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}

/* ---------------------------------------------------------------- clan */

function Limit({ value, max }) {
  if (!isNum(max) || max <= 0) return <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(value)}</Typography>;
  return (
    <Stack direction="row" alignItems="center" spacing={1.5} justifyContent="flex-end">
      <LinearProgress variant="determinate" value={pct((value / max) * 100)} sx={{ width: 56 }} aria-hidden="true" />
      <Typography variant="body2" sx={{ ...NUM, minWidth: 36, fontWeight: 500 }}>{n(value)} / {n(max)}</Typography>
    </Stack>
  );
}

// Alleen wat nergens anders op Overview staat: leider, rijk en tier staan in de sfeerband, invloed bij de
// kerncijfers en roem bij de tier in de kopbalk (ook op de telefoon). Zonder tier staat roem daar niet.
function ClanCard({ snap }) {
  const c = obj(snap.clan);
  const fiefs = arr(snap.fiefs);
  const towns = fiefs.filter((f) => f.type === 'town').length;
  const castles = fiefs.filter((f) => f.type === 'castle').length;
  const wars = warInfo(snap).mine.map((w) => w.name);
  const renown = isNum(c.renown) ? c.renown : obj(snap.key).renown;
  return (
    <SectionCard title={T.clan.heading} titleId="card-clan">
      {!tierInfo(snap) && isNum(renown) ? <Row label={T.clan.renown} value={n(renown)} /> : null}
      {isNum(c.parties) ? <Row label={T.clan.parties}><Limit value={c.parties} max={c.partyLimit} /></Row> : null}
      {isNum(c.companions) ? <Row label={T.clan.companions}><Limit value={c.companions} max={c.companionLimit} /></Row> : null}
      <Row label={T.clan.fiefs} value={n(fiefs.length)}
        note={towns || castles ? [towns ? `${n(towns)} × ${T.fief.town}` : null, castles ? `${n(castles)} × ${T.fief.castle}` : null].filter(Boolean).join(', ') : null} />
      <Row label={T.clan.atWar} value={wars.length ? wars.join(', ') : T.clan.noWars} last />
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- financiën */

// Toon bij een bedrag: plus is goed, min rustig rood alleen als het geheel daalt.
const signTone = (v) => (!isNum(v) || v === 0 ? null : v > 0 ? 'up' : 'down');

function Overline({ children, note }) {
  return (
    <Box sx={{ mt: 2.5 }}>
      <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block', lineHeight: 1.6 }}>{children}</Typography>
      {note ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{note}</Typography> : null}
    </Box>
  );
}

function FinanceCard({ snap, data }) {
  const p = obj(snap.party);
  const hero = obj(snap.hero);
  const key = obj(snap.key);
  const fin = obj(snap.finance);
  const hasFin = isNum(fin.dailyChange);
  const purse = isNum(hero.gold) ? hero.gold : key.gold;
  const bank = isNum(key.bank) ? key.bank : null;
  // Rente die een bankmod direct op het saldo bijschrijft; staat los van het totaal per dag van het spel.
  const interest = bankInterest(snap, obj(obj(data).session).series);
  const finLines = arr(fin.lines).filter((l) => str(l.name) && isNum(l.value)).map((l, i) => ({ key: i, main: l.name, right: signed(l.value), tone: signTone(l.value) }));
  return (
    <SectionCard title={T.finance.heading} subheader={T.finance.sub} titleId="card-finance">
      <KV rows={[
        [T.finance.gold, n(purse)],
        bank != null ? [T.finance.bank, n(bank), bank < 0 ? 'down' : null] : null,
        bank != null && isNum(purse) ? [T.finance.total, n(purse + bank)] : null,
      ]} />
      {interest ? (
        <Line main={T.finance.interest} sub={T.finance.interestNote} right={T.finance.perDayApprox(signed(interest.perDay))} tone="up" />
      ) : null}

      {hasFin ? (
        <>
          <Overline note={T.finance.perDayNote}>{T.finance.perDay}</Overline>
          <Typography variant="h5" component="p" sx={{ ...NUM, my: 0.5, color: toneColor(signTone(fin.dailyChange)) }}>{signed(fin.dailyChange)}</Typography>
          <KV rows={[
            isNum(fin.income) ? [T.finance.income, signed(fin.income), fin.income > 0 ? 'up' : null] : null,
            isNum(fin.expenses) ? [T.finance.expenses, signed(fin.expenses), fin.expenses < 0 ? 'down' : null] : null,
          ]} />
          {finLines.length ? (
            <>
              <Overline>{T.finance.breakdown}</Overline>
              <Lines items={finLines} />
            </>
          ) : null}
        </>
      ) : isNum(p.wage) ? (
        <Box sx={{ mt: 1 }}><KV rows={[[T.finance.wagesOnly, signed(-p.wage)]]} /></Box>
      ) : null}
    </SectionCard>
  );
}

function WorkshopsCard({ ws }) {
  return (
    <SectionCard title={T.finance.workshops} subheader={`${plural(ws.length, 'workshop')} · ${T.finance.workshopsNote}`} titleId="card-workshops">
      <Lines items={ws.map((w, i) => ({
        key: i, main: txt(w.type), sub: T.finance.workshopIn(txt(w.town)), right: n(w.profit),
        rightSub: isNum(w.profit) ? T.finance.perDayApprox(n(Math.round(w.profit / 5))) : null,
      }))} />
    </SectionCard>
  );
}

function CaravansCard({ cv }) {
  return (
    <SectionCard title={T.finance.caravans} subheader={`${plural(cv.length, 'caravan')} · ${T.finance.caravansNote}`} titleId="card-caravans">
      <Lines items={cv.map((x, i) => ({
        key: i, main: txt(x.name, T.finance.caravan), sub: str(x.target) ? T.finance.headingTo(x.target) : null,
        right: n(x.gold), rightSub: T.finance.tradeCapital,
      }))} />
    </SectionCard>
  );
}

/* ---------------------------------------------------------------- leden */

function MembersCard({ members, onOpen }) {
  const companions = members.filter((m) => yes(m.isCompanion)).length;
  return (
    <SectionCard title={T.member.heading} subheader={plural(members.length, 'member') + (companions ? ' · ' + plural(companions, 'companion') : '')} noPad titleId="card-members">
      <List disablePadding sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
        {members.map((m, i) => {
          const hp = isNum(m.hp) && isNum(m.maxHp) && m.maxHp > 0 ? pct(Math.round((m.hp / m.maxHp) * 100)) : null;
          const down = yes(m.prisoner) || m.hp === 0;
          return (
            <ListItemButton key={i} onClick={() => onOpen(m)} aria-label={T.member.open(txt(m.name))}
              sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', borderRadius: 0, '&:last-of-type': { borderRadius: 0 } }}>
              <ListItemAvatar sx={{ minWidth: 52 }}>
                <Avatar sx={{
                  width: 36, height: 36, fontSize: '0.875rem', fontWeight: 500,
                  bgcolor: yes(m.isMain) ? 'primary.main' : 'tint.bg',
                  color: yes(m.isMain) ? 'primary.contrastText' : 'tint.on',
                }} aria-hidden="true">{initials(txt(m.name, ''))}</Avatar>
              </ListItemAvatar>
              <ListItemText
                primary={txt(m.name)}
                secondary={<><span>{memberRole(m)}</span><br /><span>{memberWhere(m, T.member.travelling)}</span></>}
                primaryTypographyProps={{ variant: 'body2', fontWeight: 500, noWrap: true }}
                secondaryTypographyProps={{ variant: 'caption', component: 'div', sx: { color: down ? 'error.main' : 'text.secondary', lineHeight: 1.4 } }} />
              {hp != null ? (
                <Box sx={{ width: 88, ml: 2, flexShrink: 0 }}>
                  {/* Gezondheid (hp / maxHp): hartje plus tooltip, en een volledige zin voor schermlezers. */}
                  <Tooltip title={T.member.hpTitle}>
                    <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5} role="img" aria-label={T.member.hpAria(n(m.hp), n(m.maxHp))}
                      sx={{ mb: 0.5, color: down ? 'error.main' : 'text.secondary' }}>
                      <HealthIcon sx={{ fontSize: 12 }} aria-hidden="true" />
                      <Typography variant="caption" component="span" aria-hidden="true" sx={NUM}>{n(m.hp)} / {n(m.maxHp)}</Typography>
                    </Stack>
                  </Tooltip>
                  <LinearProgress variant="determinate" value={hp} color={down || hp < 40 ? 'error' : 'primary'} aria-hidden="true" />
                </Box>
              ) : null}
            </ListItemButton>
          );
        })}
      </List>
    </SectionCard>
  );
}

function MemberDialog({ open, m, snap, onClose }) {
  if (!m) return <DetailDialog open={false} onClose={onClose} title="" />;
  let skills = arr(m.skills);
  const heroSkills = yes(m.isMain) ? arr(obj(snap.hero).skills) : [];
  if (heroSkills.length > skills.length) skills = heroSkills;
  skills = skills.filter((s) => isNum(s.value)).slice().sort((a, b) => b.value - a.value);
  const hasFocus = Array.isArray(m.focus);
  const focus = new Map();
  arr(m.focus).forEach((f) => { if (typeof f.name === 'string' && isNum(f.value)) focus.set(f.name, f.value); });
  const top = Math.max(300, skills.length ? skills[0].value : 0);
  const status = yes(m.prisoner) ? T.member.prisoner : txt(m.settlement, txt(m.party, T.member.travelling));
  return (
    <DetailDialog open={open} onClose={onClose} title={txt(m.name)} sub={memberRole(m)}>
      <KV rows={[
        [T.member.level, n(m.level)],
        isNum(m.age) ? [T.member.age, n(m.age)] : null,
        isNum(m.hp) ? [T.member.health, n(m.hp) + (isNum(m.maxHp) ? ' / ' + n(m.maxHp) : ''), isNum(m.maxHp) && m.hp < m.maxHp * 0.5 ? 'warn' : null] : null,
        [T.member.where, status, yes(m.prisoner) ? 'down' : null],
      ]} />
      <Box>
        <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>
          {T.member.skills}{hasFocus ? ' · ' + T.member.withFocus : ''}
        </Typography>
        {skills.length ? skills.map((s, i) => {
          const name = txt(s.name);
          return (
            <Stack key={i} direction="row" alignItems="center" spacing={1.5} sx={{ py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
              <Typography variant="body2" sx={{ width: { xs: 96, sm: 128 }, flexShrink: 0, overflowWrap: 'anywhere' }}>{name}</Typography>
              <LinearProgress variant="determinate" value={pct((s.value / top) * 100)} sx={{ flex: 1 }} aria-label={name} />
              <Typography variant="body2" sx={{ ...NUM, width: 36, textAlign: 'right', fontWeight: 500 }}>{n(s.value)}</Typography>
              {hasFocus ? <FocusBlocks value={focus.get(name) || 0} /> : null}
            </Stack>
          );
        }) : <Empty />}
        {hasFocus ? null : <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>{T.member.focusNoData}</Typography>}
      </Box>
    </DetailDialog>
  );
}

/* ---------------------------------------------------------------- leengoederen */

function Governor({ f }) {
  if (str(f.governor)) return <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{f.governor}</Typography>;
  return <Chip size="small" variant="outlined" label={T.fief.noGovernor} icon={<NoGovernorIcon sx={{ fontSize: 16 }} />} sx={{ color: 'text.secondary' }} />;
}

function FiefName({ f, onOpen }) {
  return (
    <ButtonBase onClick={() => onOpen(f)} aria-label={T.fief.open(txt(f.name))}
      sx={(t) => ({
        display: 'block', textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
        '&:hover .fief-name': { textDecoration: 'underline' },
        '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}>
      <Typography className="fief-name" variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{txt(f.name)}</Typography>
      {isNum(f.garrison) ? <Typography variant="caption" color="text.secondary" sx={NUM} component="div">{T.fief.garrisonN(n(f.garrison))}</Typography> : null}
    </ButtonBase>
  );
}

function FiefsCard({ fiefs, mobile, onOpen }) {
  if (mobile) {
    return (
      <SectionCard title={T.fief.heading} subheader={plural(fiefs.length, 'holding')} noPad titleId="card-fiefs">
        <ShowAll items={fiefs} label={T.fief.heading}>{(f, i) => (
          <Box key={i} sx={{ px: 2, py: 2, borderTop: 1, borderColor: 'divider' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} sx={{ mb: 1.5 }}>
              <Box sx={{ minWidth: 0 }}>
                <FiefName f={f} onOpen={onOpen} />
                {fiefType(f) ? <Typography variant="caption" color="text.secondary">{fiefType(f)}</Typography> : null}
              </Box>
              <Governor f={f} />
            </Stack>
            <Grid container spacing={2}>
              <Grid item xs={4}><Typography variant="caption" color="text.secondary">{T.fief.loyalty}</Typography><Metric value={f.loyalty} label={n(f.loyalty)} danger={below(f.loyalty, 25)} warn={below(f.loyalty, 50)} /></Grid>
              <Grid item xs={4}><Typography variant="caption" color="text.secondary">{T.fief.security}</Typography><Metric value={f.security} label={n(f.security)} danger={below(f.security, 30)} warn={below(f.security, 45)} /></Grid>
              <Grid item xs={4}><Typography variant="caption" color="text.secondary">{T.fief.prosperity}</Typography><Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{n(f.prosperity)}</Typography></Grid>
            </Grid>
          </Box>
        )}</ShowAll>
      </SectionCard>
    );
  }
  return (
    <SectionCard title={T.fief.heading} subheader={T.fief.sub} noPad titleId="card-fiefs">
      <TableContainer>
        <Table size="small" aria-labelledby="card-fiefs" sx={DENSE}>
          <TableHead>
            <TableRow>
              <TableCell>{T.fief.name}</TableCell>
              <TableCell>{T.fief.type}</TableCell>
              <TableCell sx={{ width: 160 }}>{T.fief.loyalty}</TableCell>
              <TableCell sx={{ width: 160 }}>{T.fief.security}</TableCell>
              <TableCell sx={{ width: 140 }}>{T.fief.prosperity}</TableCell>
              <TableCell>{T.fief.governor}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={fiefs} label={T.fief.heading} colSpan={6}>{(f, i) => (
              <TableRow key={i} hover>
                <TableCell component="th" scope="row"><FiefName f={f} onOpen={onOpen} /></TableCell>
                <TableCell><Typography variant="body2" color="text.secondary">{fiefType(f) || T.dash}</Typography></TableCell>
                <TableCell><Metric value={f.loyalty} label={n(f.loyalty)} change={f.loyaltyChange} danger={below(f.loyalty, 25)} warn={below(f.loyalty, 50)} /></TableCell>
                <TableCell><Metric value={f.security} label={n(f.security)} change={f.securityChange} danger={below(f.security, 30)} warn={below(f.security, 45)} /></TableCell>
                <TableCell><Metric label={n(f.prosperity)} change={f.prosperityChange} /></TableCell>
                <TableCell><Governor f={f} /></TableCell>
              </TableRow>
            )}</ShowAll>
          </TableBody>
        </Table>
      </TableContainer>
    </SectionCard>
  );
}

function FiefDialog({ open, f, onClose }) {
  if (!f) return <DetailDialog open={false} onClose={onClose} title="" />;
  const perDay = (v) => (plot(v) ? T.fief.perDay(signed(v, 1)) : null);
  const vil = arr(f.villages);
  return (
    <DetailDialog open={open} onClose={onClose} title={txt(f.name)} sub={(fiefType(f) || T.fief.fief) + (f.underSiege === true ? ' · ' + T.fief.underSiege : '')}>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <KV title={T.fief.state} rows={[
          [T.fief.prosperity, n(f.prosperity), null, perDay(f.prosperityChange)],
          [T.fief.loyalty, n(f.loyalty), tone(f.loyalty, 25, 50), perDay(f.loyaltyChange)],
          [T.fief.security, n(f.security), tone(f.security, 30, 45), perDay(f.securityChange)],
          [T.fief.food, n(f.food), below(f.foodChange, 0) ? 'warn' : null, perDay(f.foodChange)],
        ]} />
        <KV title={T.fief.defence} rows={[
          [T.fief.garrison, n(f.garrison)],
          [T.fief.militia, n(f.militia)],
          [T.fief.governor, txt(f.governor, T.fief.none), str(f.governor) ? null : 'warn'],
          [T.fief.building, txt(f.building, T.fief.nothing), str(f.building) ? null : 'warn'],
        ]} />
      </Box>
      <FiefExplain f={f} />
      {vil.length ? (
        <Box>
          <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.fief.villages}</Typography>
          <Lines items={vil.map((v, i) => ({ key: i, main: txt(v.name), sub: str(v.state) && v.state !== 'Normal' ? v.state : null, right: isNum(v.hearth) ? T.fief.hearth(n(v.hearth)) : '' }))} />
        </Box>
      ) : null}
    </DetailDialog>
  );
}

/* ---------------------------------------------------------------- party en quests */

function PartyCard({ snap }) {
  const theme = useTheme();
  const p = obj(snap.party);
  const [showRoster, setShowRoster] = useState(false);
  const roster = arr(p.roster);
  const army = str(p.army) || str(obj(p.army).name);
  return (
    <SectionCard title={T.party.heading} subheader={where(p)} titleId="card-party" sx={TOUCH}>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <KV title={T.party.troops} rows={[
          [T.party.total, n(p.troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : '')],
          [T.party.healthy, n(p.healthy)],
          [T.party.wounded, n(p.wounded), p.wounded ? 'warn' : null],
          [T.party.prisoners, n(p.prisoners)],
        ]} />
        <KV title={T.party.supplies} rows={[
          [T.party.food, n(p.food, 1), null, isNum(p.foodChange) ? T.party.perDay(signed(p.foodChange, 1)) : null],
          [T.party.foodDays, n(p.foodDays), tone(p.foodDays, 4, 8)],
          [T.party.morale, n(p.morale, 1), tone(p.morale, 30, 50)],
          isNum(p.wage) ? [T.party.wages, n(p.wage)] : null,
          isNum(p.speed) ? [T.party.speed, n(p.speed, 1)] : null,
          army ? [T.party.army, army] : null,
        ]} />
      </Box>
      {roster.length ? (
        <Box sx={{ mt: 2 }}>
          <SmallButton onClick={() => setShowRoster((v) => !v)} aria-expanded={showRoster} aria-controls="party-roster">
            {(showRoster ? T.party.hideRoster : T.party.showRoster) + ` (${n(roster.length)})`}
          </SmallButton>
          <Collapse in={showRoster} id="party-roster" timeout={theme.transitions.duration.standard} easing={theme.transitions.easing.easeOut}>
            <TableContainer sx={{ mt: 1 }}>
              <Table size="small" aria-label={T.party.roster} sx={{
                // Zoals DENSE, maar binnen de marge van de kaart.
                '& th, & td': { px: 1.5, py: 1, height: 40 }, '& tbody tr:last-child > *': { borderBottom: 0 },
                '& tr > th:first-of-type': { pl: 0 }, '& tr > :last-child': { pr: 0 },
              }}>
                <TableHead>
                  <TableRow>
                    <TableCell>{T.party.troop}</TableCell>
                    <TableCell align="right">{T.party.tier}</TableCell>
                    <TableCell align="right">{T.party.count}</TableCell>
                    <TableCell align="right">{T.party.wounded}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {roster.map((r, i) => (
                    <TableRow key={i} hover>
                      <TableCell component="th" scope="row">
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(r.name)}</Typography>
                        <Typography variant="caption" color="text.secondary">{(yes(r.mounted) ? T.party.mounted : T.party.onFoot) + (yes(r.ranged) ? T.party.ranged : '')}</Typography>
                      </TableCell>
                      <TableCell align="right" sx={NUM}>{n(r.tier)}</TableCell>
                      <TableCell align="right" sx={NUM}>{n(r.count)}</TableCell>
                      <TableCell align="right" sx={NUM}>{r.wounded ? n(r.wounded) : T.dash}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Collapse>
        </Box>
      ) : null}
    </SectionCard>
  );
}

export function questItems(snap) {
  return arr(snap.quests).map((q, i) => ({
    key: i, main: txt(q.title), sub: str(q.giver) ? T.quests.from(q.giver) : null,
    right: isNum(q.daysLeft) ? T.quests.days(n(q.daysLeft, 1)) : '', tone: isNum(q.daysLeft) && q.daysLeft < 5 ? 'warn' : null,
  }));
}

// Mentoren uit de hoofdquest (snapshot.storyHeroes), onder de questlijst. Niets zonder het blok.
export function QuestMentors({ snap }) {
  const rows = mentorsView(snap);
  if (!rows) return null;
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{T.mentors.heading}</Typography>
      <Lines items={rows.map((r, i) => ({ key: i, main: r.name, sub: r.role, right: r.status, tone: r.state === 'prisoner' ? 'warn' : null }))} />
    </Box>
  );
}

/* ---------------------------------------------------------------- vloot (War Sails) */

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const shipClass = (c) => (typeof c === 'string' && c ? (Object.hasOwn(T.fleet.classes, c) ? T.fleet.classes[c] : c) : null);

function FleetStat({ label, value }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div">{label}</Typography>
      <Typography variant="body1" sx={{ ...NUM, fontWeight: 500 }}>{value}</Typography>
    </Box>
  );
}

const LOW = 50; // onder deze conditie is een schip beschadigd: vooraan, met een balk in de waarschuwingskleur

// Beschadigde schepen eerst (slechtste bovenaan), dan het vlaggenschip, dan de rest in de volgorde van het spel.
const shipView = (s) => {
  const hp = isNum(s.health) ? pct(s.health) : null;
  return { s, hp, low: hp !== null && hp < LOW, name: txt(s.name, T.log.aShip), kind: [txt(s.hull, ''), shipClass(s.class)].filter(Boolean).join(' · ') };
};
const shipRank = (x) => (x.low ? 0 : yes(x.s.flagship) ? 1 : 2);
const shipOrder = (a, b) => shipRank(a) - shipRank(b) || (a.low ? a.hp - b.hp : 0);

function FleetCard({ fleet }) {
  const ships = arr(fleet.ships).map(shipView).sort(shipOrder);
  const count = isNum(fleet.count) ? fleet.count : ships.length;
  return (
    <SectionCard title={T.fleet.heading} subheader={plural(count, 'ship')} noPad titleId="card-fleet" sx={TOUCH}>
      <Box sx={{ px: 2, pb: 1, pt: 1, display: 'grid', gap: 2, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <FleetStat label={T.fleet.ships} value={n(count)} />
        <FleetStat label={T.fleet.crew} value={n(fleet.crewCapacity)} />
        <FleetStat label={T.fleet.cargo} value={n(fleet.cargoCapacity)} />
      </Box>
      {ships.length ? (
        <Table size="small" aria-labelledby="card-fleet" sx={DENSE}>
          <TableHead>
            <TableRow>
              <TableCell>{T.fleet.cols.ship}</TableCell>
              <TableCell align="right">{T.fleet.cols.crew}</TableCell>
              <TableCell align="right">{T.fleet.cols.cargo}</TableCell>
              <TableCell align="right">{T.fleet.cols.condition}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={ships} label={T.fleet.heading} colSpan={4}>{(x, i) => <ShipRow key={i} x={x} />}</ShowAll>
          </TableBody>
        </Table>
      ) : <Box sx={{ px: 2, pb: 2 }}><Empty>{T.fleet.noShips}</Empty></Box>}
      {count > ships.length && ships.length ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
          {T.fleet.more(n(ships.length), n(count))}
        </Typography>
      ) : null}
    </SectionCard>
  );
}

function ShipRow({ x: { s, hp, low, name, kind } }) {
  return (
    <TableRow hover>
      <TableCell component="th" scope="row">
        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
          {name}
          {yes(s.flagship) ? <FlagshipIcon titleAccess={T.fleet.flagship} sx={{ fontSize: 16, ml: 0.75, verticalAlign: 'text-bottom', color: 'primary.main' }} /> : null}
        </Typography>
        {kind ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{kind}</Typography> : null}
      </TableCell>
      <TableCell align="right" sx={NUM}>{n(s.crew)}</TableCell>
      <TableCell align="right" sx={NUM}>{n(s.cargo)}</TableCell>
      <TableCell align="right" sx={{ ...NUM, color: low ? 'warning.main' : undefined, fontWeight: low ? 600 : 400 }}>
        {hp === null ? T.dash : T.fleet.condition(n(hp))}
        {low ? <LinearProgress variant="determinate" value={hp} color="warning" sx={{ mt: 0.5 }} aria-hidden="true" /> : null}
      </TableCell>
    </TableRow>
  );
}

function QuestsCard({ snap }) {
  return (
    <SectionCard title={T.quests.heading} titleId="card-quests">
      <Lines items={questItems(snap)} empty={T.quests.none} />
      <QuestMentors snap={snap} />
    </SectionCard>
  );
}
