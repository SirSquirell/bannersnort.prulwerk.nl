// Tab Now: de sfeerband en daaronder vier onderdelen (zie Sections.jsx). Overview: meldingen met de volgende
// stappen, kerncijfers, leengoederen, oorlogen, notabelen waar je bent, quests en clan; Money: financiën,
// werkplaatsen en karavanen; People: de clanleden; Party: party en vloot.
import { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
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
import WelcomeBack from '../components/WelcomeBack.jsx';
import { NextSteps } from '../components/Advice.jsx';
import Sections from '../components/Sections.jsx';
import ShowAll from '../components/ShowAll.jsx';
import DetailDialog from '../components/DetailDialog.jsx';
import FiefExplain from '../components/FiefExplain.jsx';
import FiefDoctor from '../components/FiefDoctor.jsx';
import LoyaltyNow from '../components/LoyaltyNow.jsx';
import { HereNowCard } from '../components/Recruits.jsx';
import { SectionCard, KV, Row, Line, Lines, Delta, Metric, FocusBlocks, SmallButton, Empty, NUM, DENSE, TOUCH, WIDE_UP, COLUMNS, SIDE, toneColor } from '../components/bits.jsx';
import {
  GoldIcon, InfluenceIcon, TroopsIcon, FoodIcon, MoraleIcon, HealthIcon, NoGovernorIcon, WarnIcon, ErrorIcon, FlagshipIcon, GoIcon,
} from '../components/icons.js';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, str, yes, n, signed, plural, pct, plot, short } from '../format.js';
import { alerts, alertRows, nextSteps, tierInfo, where, memberRole, memberWhere, tone, warInfo, enemyInfo, goldInfo, bankInterest, kingdomLine } from '../model.js';
import { NOW_PARTS, canOpen } from '../parts.js';
import { openPart } from '../navigate.js';
import { mentorsView } from '../extras.js';
import { fiefDoctor } from '../doctor.js';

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

// Een regel met een antwoord ergens in de site is een knop daarheen; een andere blijft tekst.
function AlertRow({ a, onGo }) {
  const Icon = a.level === 'bad' ? ErrorIcon : WarnIcon;
  const props = {
    severity: a.level === 'bad' ? 'error' : 'warning',
    icon: <Icon fontSize="inherit" titleAccess={a.level === 'bad' ? T.alert.urgent : T.alert.warning} />,
  };
  const text = <Typography variant="body2" component="span" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{a.text}</Typography>;
  if (!onGo) return <Alert role={null} {...props} sx={{ py: 0 }}>{text}</Alert>;
  return (
    <Alert component={ButtonBase} role={null} {...props} onClick={() => onGo(a.go)}
      action={<GoIcon sx={{ fontSize: 20 }} aria-hidden="true" />}
      sx={(t) => ({
        py: 0, width: '100%', textAlign: 'left', '@media (pointer: coarse)': { minHeight: 44 },
        '& .MuiAlert-message': { flex: 1 }, '& .MuiAlert-action': { p: 0, mr: 0, alignItems: 'center', color: 'text.secondary' },
        '&:hover .MuiAlert-message': { textDecoration: 'underline' },
        '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}>
      {text}
    </Alert>
  );
}

export function AlertList({ items, snap, onGo, sx }) {
  return (
    <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 0.75, m: 0, p: 0, listStyle: 'none', ...sx }}>
      {items.map((a, i) => <li key={i}><AlertRow a={a} onGo={canOpen(snap, a.go) ? onGo : null} /></li>)}
    </Box>
  );
}

// Dringend staat vooraan en altijd in beeld; de rest klapt uit, zodat de kerncijfers niet onder de meldingen verdwijnen.
function Alerts({ list, snap, mobile, onGo }) {
  const theme = useTheme();
  const [all, setAll] = useState(false);
  const limit = Math.max(mobile ? 3 : 5, list.filter((a) => a.level === 'bad').length);
  // Eén verborgen melding is geen knop waard.
  const more = list.length > limit + 1;
  if (!list.length) return <Typography variant="body2" color="text.secondary">{T.alert.nothing}</Typography>;
  return (
    <Box component="section" aria-label={T.alert.heading} sx={TOUCH}>
      <AlertList items={more ? list.slice(0, limit) : list} snap={snap} onGo={onGo} />
      {more ? (
        <>
          {/* De rest klapt uit in een eigen raster, zodat wat eronder staat niet verspringt. */}
          <Collapse in={all} id="more-alerts" timeout={theme.transitions.duration.standard} easing={theme.transitions.easing.easeOut}>
            <AlertList items={list.slice(limit)} snap={snap} onGo={onGo} sx={{ pt: 0.75 }} />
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

// Hetzelfde lid of leengoed in de nieuwste upload: na een verversing blijft een open dialoog staan, met de nieuwe stand.
export const latestOf = (list, x) => (list.includes(x) ? x : list.find((y) => y.name === x.name) || x);

export default function Now({ mobile }) {
  const { snap, data, portrait, open } = useApp();
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const [detail, setDetail] = useState(null);
  const heroName = str(hero.name);
  const sub = [kingdomLine(snap), heroName ? `${heroName}${isNum(hero.level) ? ', ' + T.clan.level(n(hero.level)) : ''}` : null].filter(Boolean).join(' · ');
  const P = T.now.parts;
  const adults = arr(snap.members).filter((m) => !yes(m.isChild));
  // Vanaf 1400 pixels staan de details van een lid naast de lijst in People; daaronder in een dialoog.
  const wide = useMediaQuery(WIDE_UP, { noSsr: true });
  const [member, setMember] = useState(null);
  const onGo = (go) => {
    if (go.dialog === 'member' && wide) {
      setMember(go.item);
      openPart('now', 'people', MEMBER_ID);
    } else if (go.dialog) setDetail({ kind: go.dialog, item: go.item });
    else open(go);
  };
  const shown = (kind, list) => (detail?.kind === kind ? latestOf(arr(list), detail.item) : null);
  const part = (key, content) => (NOW_PARTS[key](snap) ? { key, label: P[key], content } : null);

  return (
    <Stack spacing={{ xs: 1, md: 1.5 }}>
      <SceneBand mobile={mobile} title={txt(c.name, txt(hero.name, T.clan.yourClan))} sub={sub} tier={tierInfo(snap)} portrait={portrait} heroName={heroName} />

      <Sections id="now" label={P.label} sections={[
        part('overview', (
          <Stack spacing={1.5}>
            <WelcomeBack mobile={mobile} />
            <OverviewPart snap={snap} data={data} mobile={mobile} onGo={onGo} />
          </Stack>
        )),
        part('money', <MoneyPart snap={snap} data={data} />),
        part('people', wide
          ? <MembersPane snap={snap} members={adults} picked={member && latestOf(arr(snap.members), member)} onPick={setMember} />
          : <MembersCard members={adults} onOpen={(m) => setDetail({ kind: 'member', item: m })} />),
        part('party', <PartyPart snap={snap} />),
      ]} />

      <MemberDialog open={detail?.kind === 'member' && !wide} m={shown('member', snap.members)} snap={snap} onClose={() => setDetail(null)} />
      <FiefDialog open={detail?.kind === 'fief'} f={shown('fief', snap.fiefs)} snap={snap} onClose={() => setDetail(null)} />
    </Stack>
  );
}

// De volgorde hier is die op de telefoon en van het toetsenbord. Vanaf 1400 pixels (COLUMNS) staan de kerncijfers over
// de volle breedte bovenaan; daar zit niets in om naartoe te tabben, dus de volgorde van het toetsenbord blijft kloppen.
function OverviewPart({ snap, data, mobile, onGo }) {
  const rows = alertRows(alerts(snap));
  // Notabelen in de nederzetting waar de speler nu is, met hun rekruten (mod a0.4.0).
  const here = arr(obj(snap.relations).localNotables).filter((x) => str(x.name));
  const wars = enemyInfo(snap);
  // Op de telefoon staan de oorlogen als één regel in de clankaart.
  const warCard = !mobile && wars.enemies.length > 0;
  // Leengoederen met een melding eerst, dringend vooraan.
  const rank = new Map(rows.flatMap((r) => r.fiefs.map((f) => [f, r.level === 'bad' ? 0 : 1])));
  const rankOf = (f) => rank.get(f) ?? 2;
  const fiefs = arr(snap.fiefs).slice().sort((a, b) => rankOf(a) - rankOf(b));
  return (
    // De rij van de leengoederen vangt het verschil in hoogte met de zijkolom op, zodat er geen gat boven valt.
    <Box sx={{ ...COLUMNS, [WIDE_UP]: { ...COLUMNS[WIDE_UP], gridTemplateRows: 'auto auto 1fr' } }}>
      <Stack spacing={1.5} sx={{ [WIDE_UP]: { gridColumn: 1, gridRow: 2 } }}>
        <Alerts list={rows} snap={snap} mobile={mobile} onGo={onGo} />
        <NextSteps tips={nextSteps(snap, rows)} />
      </Stack>
      <Box sx={{ [WIDE_UP]: { gridColumn: '1 / -1', gridRow: 1 } }}><Kpis snap={snap} data={data} mobile={mobile} /></Box>
      {fiefs.length ? (
        <Box sx={{ [WIDE_UP]: { gridColumn: 1, gridRow: 3 } }}><FiefsCard fiefs={fiefs} mobile={mobile} onOpen={(f) => onGo({ dialog: 'fief', item: f })} /></Box>
      ) : null}
      <Box sx={{ ...SIDE, [WIDE_UP]: { gridColumn: 2, gridRow: '2 / span 2' } }}>
        {warCard ? <WarCard wars={wars} /> : null}
        {here.length ? <HereNowCard list={here} /> : null}
        <QuestsCard snap={snap} />
        <ClanCard snap={snap} withWars={!warCard} />
      </Box>
    </Box>
  );
}

function WarCard({ wars }) {
  return (
    <SectionCard title={T.clan.atWar} subheader={wars.own === null ? null : T.clan.ownStrength(n(wars.own))} titleId="card-at-war">
      <Lines items={wars.enemies.map((e, i) => ({
        key: i, main: e.name,
        sub: [e.fiefs === null ? null : plural(e.fiefs, 'fief'), e.armies === null ? null : T.advice.armies(e.armies, n(e.armies))].filter(Boolean).join(' · ') || null,
        right: e.strength === null ? null : n(e.strength), rightSub: T.clan.strength,
        tone: e.strength !== null && wars.own !== null && e.strength > wars.own ? 'warn' : null,
      }))} />
    </SectionCard>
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

// Eén kaart met zes vakken: op een rij vanaf 1400 pixels, daaronder drie bij twee. De grafieken staan op History.
// Op de telefoon zijn de vakken smal: grote bedragen kort, een maximum onder het getal in plaats van ernaast.
function Kpis({ snap, data, mobile }) {
  const p = obj(snap.party);
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const key = obj(snap.key);
  const ses = obj(obj(data).session);
  const start = obj(ses.start);
  const series = arr(ses.series);
  const since = (k, now) => {
    const from = isNum(start[k]) ? start[k] : series.length && isNum(series[0][k]) ? series[0][k] : null;
    return isNum(from) && isNum(now) ? Math.round((now - from) * 10) / 10 : null;
  };

  // Met bank telt het verschil alleen vanaf een punt dat zelf een bank heeft, anders telt de hele bank als winst.
  const { purse, bank, total } = goldInfo(snap);
  const totalOf = (x) => (bank === null ? x.gold : isNum(x.gold) && isNum(x.bank) ? x.gold + x.bank : null);
  const goldFrom = [start, ...series].map(totalOf).find(isNum);
  const goldDelta = isNum(goldFrom) && total !== null ? Math.round(total - goldFrom) : null;
  const money = mobile ? short : n;
  const influence = isNum(c.influence) ? c.influence : key.influence;
  const troops = isNum(p.troops) ? p.troops : key.troops;
  const hpShare = isNum(hero.hp) && isNum(hero.maxHp) && hero.maxHp > 0 ? (hero.hp / hero.maxHp) * 100 : null;
  const withMax = (v, max) => n(v) + (isNum(max) && !mobile ? ' / ' + n(max) : '');
  const ofMax = (max) => (isNum(max) ? T.kpi.ofMax(n(max)) : null);

  const items = [
    {
      key: 'gold', label: T.kpi.gold, Icon: GoldIcon, value: money(total), delta: goldDelta,
      sub: bank !== null ? T.kpi.goldPurse(money(purse)) : T.kpi.goldSub, title: bank !== null ? T.kpi.goldBank(n(purse), n(bank)) : null,
    },
    { key: 'influence', label: T.kpi.influence, Icon: InfluenceIcon, value: n(influence, 1), sub: txt(c.kingdom, T.kpi.noKingdom), delta: since('influence', influence), digits: 1 },
    {
      key: 'troops', label: T.kpi.troops, Icon: TroopsIcon, value: withMax(troops, p.sizeLimit), delta: since('troops', troops),
      sub: mobile ? (p.wounded > 0 ? T.kpi.woundedN(n(p.wounded)) : ofMax(p.sizeLimit)) : isNum(p.healthy) || isNum(p.wounded) ? T.kpi.troopsSub(n(p.healthy), n(p.wounded)) : null,
    },
    {
      key: 'food', label: T.kpi.food, Icon: FoodIcon, value: isNum(p.foodDays) ? plural(p.foodDays, 'day') : T.dash, valueTone: tone(p.foodDays, 4, 8),
      sub: isNum(p.food) ? (isNum(p.foodChange) && !mobile ? T.kpi.foodSub(n(p.food, 1), signed(p.foodChange, 1)) : T.kpi.foodOnly(n(p.food))) : null,
    },
    { key: 'morale', label: T.kpi.morale, Icon: MoraleIcon, value: n(p.morale, 1), valueTone: tone(p.morale, 30, 50), sub: isNum(p.morale) ? T.kpi.moraleSub : null, delta: since('morale', p.morale), digits: 1 },
    { key: 'health', label: T.kpi.health, Icon: HealthIcon, value: withMax(hero.hp, hero.maxHp), valueTone: tone(hpShare, 40, 40), sub: mobile ? ofMax(hero.maxHp) : str(hero.name) },
  ];

  return (
    <Card component="section" aria-label={T.keyFigures}>
      {/* De lijnen tussen de vakken zijn de kieren van één pixel. */}
      <Box component="dl" sx={{ m: 0, display: 'grid', gap: '1px', bgcolor: 'divider', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', [WIDE_UP]: { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' } }}>
        {items.map((k) => (
          <Box key={k.key} sx={{ bgcolor: 'background.paper', px: { xs: 1.25, md: 2 }, py: { xs: 1, md: 1.25 }, minWidth: 0 }}>
            <Stack component="dt" direction="row" alignItems="center" sx={{ color: 'text.secondary', gap: 0.75 }}>
              <k.Icon sx={{ fontSize: 16, display: { xs: 'none', md: 'inline-block' } }} aria-hidden="true" />
              <Typography variant={mobile ? 'caption' : 'body2'} component="span" noWrap sx={{ fontWeight: 500, flex: 1 }}>{k.label}</Typography>
              {mobile ? null : <Delta value={k.delta} digits={k.digits || 0} label={T.kpi.sinceStart} />}
            </Stack>
            <Typography component="dd" title={k.title || undefined} sx={{ m: 0, ...NUM, fontWeight: 500, lineHeight: 1.35, fontSize: { xs: '1.0625rem', md: '1.25rem' }, color: toneColor(k.valueTone), overflowWrap: 'anywhere' }}>{k.value}</Typography>
            <Typography component="dd" variant="caption" color="text.secondary" noWrap title={k.title || k.sub || undefined} sx={{ m: 0, display: 'block', ...NUM }}>{k.sub || '\u00a0'}</Typography>
          </Box>
        ))}
      </Box>
    </Card>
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

// Alleen wat nergens anders op Overview staat: leider en rijk staan in de sfeerband, invloed bij de kerncijfers en
// tier met roem in de kopbalk (telefoon: in de band). Zonder tier staat roem daar niet.
function ClanCard({ snap, withWars }) {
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
        note={towns || castles ? [towns ? `${n(towns)} × ${T.fief.town}` : null, castles ? `${n(castles)} × ${T.fief.castle}` : null].filter(Boolean).join(', ') : null} last={!withWars} />
      {withWars ? <Row label={T.clan.atWar} value={wars.length ? wars.join(', ') : T.clan.noWars} last /> : null}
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
  const fin = obj(snap.finance);
  const hasFin = isNum(fin.dailyChange);
  const { purse, bank, total } = goldInfo(snap);
  // Rente die een bankmod direct op het saldo bijschrijft; staat los van het totaal per dag van het spel.
  const interest = bankInterest(snap, obj(obj(data).session).series);
  const finLines = arr(fin.lines).filter((l) => str(l.name) && isNum(l.value)).map((l, i) => ({ key: i, main: l.name, right: signed(l.value), tone: signTone(l.value) }));
  return (
    <SectionCard title={T.finance.heading} subheader={T.finance.sub} titleId="card-finance">
      <KV rows={[
        [T.finance.gold, n(purse)],
        bank != null ? [T.finance.bank, n(bank), bank < 0 ? 'down' : null] : null,
        bank != null ? [T.finance.total, n(total)] : null,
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

const membersSub = (members) => {
  const companions = members.filter((m) => yes(m.isCompanion)).length;
  return plural(members.length, 'member') + (companions ? ' · ' + plural(companions, 'companion') : '');
};

// Wat er van een lid in de lijst staat: naam, rol, plek en gezondheid.
function MemberBits({ m }) {
  const hp = isNum(m.hp) && isNum(m.maxHp) && m.maxHp > 0 ? pct(Math.round((m.hp / m.maxHp) * 100)) : null;
  const down = yes(m.prisoner) || m.hp === 0;
  return (
    <>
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
        secondaryTypographyProps={{ variant: 'caption', component: 'div', sx: { color: down ? 'error.main' : 'text.secondary', lineHeight: 1.4, overflowWrap: 'anywhere' } }} />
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
    </>
  );
}

function MembersCard({ members, onOpen }) {
  return (
    <SectionCard title={T.member.heading} subheader={membersSub(members)} noPad titleId="card-members">
      <List disablePadding sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
        {members.map((m, i) => (
          <ListItemButton key={i} onClick={() => onOpen(m)} aria-label={T.member.open(txt(m.name))}
            sx={{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', borderRadius: 0, '&:last-of-type': { borderRadius: 0 } }}>
            <MemberBits m={m} />
          </ListItemButton>
        ))}
      </List>
    </SectionCard>
  );
}

// Breed scherm: de lijst links, de details van het gekozen lid rechts in beeld. Eén tabstop voor de lijst; pijltjes,
// Home en End kiezen een ander lid. `picked` kan iemand zijn die niet in de lijst staat (een gevangen kind).
const MEMBER_ID = 'member-detail';
function MembersPane({ snap, members, picked, onPick }) {
  const listRef = useRef(null);
  const m = picked || members[0];
  const at = members.indexOf(m);
  const onKeyDown = (e) => {
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: members.length - 1 }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(members.length - 1, to));
    onPick(members[i]);
    listRef.current.children[i].focus();
  };
  return (
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
      <SectionCard title={T.member.heading} subheader={membersSub(members)} noPad titleId="card-members">
        <List ref={listRef} disablePadding role="listbox" aria-label={T.member.list} onKeyDown={onKeyDown}>
          {members.map((x, i) => (
            <ListItemButton key={i} component="li" role="option" aria-selected={x === m} selected={x === m} tabIndex={i === Math.max(0, at) ? 0 : -1} disableRipple
              onClick={() => onPick(x)}
              sx={(t) => ({
                px: 2, py: 0.75, borderTop: i ? 1 : 0, borderColor: 'divider', borderRadius: 0, transition: 'none', '& .MuiListItemText-root': { my: 0 }, scrollMarginTop: 'calc(var(--bars, 0px) + 8px)', scrollMarginBottom: 8,
                '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 },
              })}>
              <MemberBits m={x} />
            </ListItemButton>
          ))}
        </List>
      </SectionCard>
      {/* Blijft staan terwijl je door de lijst scrolt; is hij hoger dan het scherm, dan scrolt hij zelf. */}
      <Box sx={{ position: 'sticky', top: 'calc(var(--bars, 0px) + 16px)', '@media (max-height: 640px)': { position: 'static' } }}>
        <SectionCard title={txt(m.name)} subheader={memberRole(m)} titleId={MEMBER_ID}
          sx={{ maxHeight: 'calc(100vh - var(--bars, 0px) - 32px)', overflowY: 'auto', '@media (max-height: 640px)': { maxHeight: 'none' } }}>
          <Box sx={{ display: 'grid', gap: 2 }}><MemberDetail m={m} snap={snap} columns /></Box>
        </SectionCard>
      </Box>
    </Box>
  );
}

export function MemberDialog({ open, m, snap, onClose }) {
  if (!m) return <DetailDialog open={false} onClose={onClose} title="" />;
  return <DetailDialog open={open} onClose={onClose} title={txt(m.name)} sub={memberRole(m)}><MemberDetail m={m} snap={snap} /></DetailDialog>;
}

// columns: de skills in twee kolommen, voor het paneel op een breed scherm.
function MemberDetail({ m, snap, columns }) {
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
    <>
      <Box sx={columns ? { columnCount: 2, columnGap: 4, '& > div > *': { breakInside: 'avoid' } } : undefined}><KV rows={[
        [T.member.level, n(m.level)],
        isNum(m.age) ? [T.member.age, n(m.age)] : null,
        isNum(m.hp) ? [T.member.health, n(m.hp) + (isNum(m.maxHp) ? ' / ' + n(m.maxHp) : ''), isNum(m.maxHp) && m.hp < m.maxHp * 0.5 ? 'warn' : null] : null,
        [T.member.where, status, yes(m.prisoner) ? 'down' : null],
      ]} /></Box>
      <Box>
        <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>
          {T.member.skills}{hasFocus ? ' · ' + T.member.withFocus : ''}
        </Typography>
        {skills.length ? (
          <Box sx={columns ? { columnCount: 2, columnGap: 4 } : undefined}>
            {skills.map((s, i) => {
              const name = txt(s.name);
              return (
                <Stack key={i} direction="row" alignItems="center" spacing={1.5} sx={{ py: columns ? 0.75 : 1, borderTop: i || columns ? 1 : 0, borderColor: 'divider', breakInside: 'avoid' }}>
                  <Typography variant="body2" sx={{ width: { xs: 96, sm: columns ? 96 : 128 }, flexShrink: 0, overflowWrap: 'anywhere' }}>{name}</Typography>
                  <LinearProgress variant="determinate" value={pct((s.value / top) * 100)} sx={{ flex: 1 }} aria-label={name} />
                  <Typography variant="body2" sx={{ ...NUM, width: 36, textAlign: 'right', fontWeight: 500 }}>{n(s.value)}</Typography>
                  {hasFocus ? <FocusBlocks value={focus.get(name) || 0} /> : null}
                </Stack>
              );
            })}
          </Box>
        ) : <Empty />}
        {hasFocus ? null : <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>{T.member.focusNoData}</Typography>}
      </Box>
    </>
  );
}

/* ---------------------------------------------------------------- leengoederen */

// Zonder het veld (oude mod) weet de site het niet; dat is iets anders dan geen governor.
function Governor({ f }) {
  if (str(f.governor)) return <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{f.governor}</Typography>;
  if (!('governor' in f)) return <Typography variant="body2" color="text.secondary">{T.dash}</Typography>;
  return <Chip size="small" variant="outlined" label={T.fief.noGovernor} icon={<NoGovernorIcon sx={{ fontSize: 16 }} />} sx={{ color: 'text.secondary' }} />;
}

function FiefName({ f, onOpen }) {
  const sub = [fiefType(f), isNum(f.garrison) ? T.fief.garrisonN(n(f.garrison)) : null].filter(Boolean).join(' · ');
  return (
    <ButtonBase onClick={() => onOpen(f)} aria-label={T.fief.open(txt(f.name))}
      sx={(t) => ({
        display: 'block', textAlign: 'left', borderRadius: 0.5, '@media (pointer: coarse)': { minHeight: 44, minWidth: 44 },
        '&:hover .fief-name': { textDecoration: 'underline' },
        '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: 2 },
      })}>
      <Typography className="fief-name" variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{txt(f.name)}</Typography>
      {sub ? <Typography variant="caption" color="text.secondary" sx={NUM} component="div">{sub}</Typography> : null}
    </ButtonBase>
  );
}

// Telefoon: één rij per leengoed, als knop naar de details. De rest (veiligheid, welvaart, voedsel) staat daar.
function FiefLine({ f, onOpen }) {
  const none = 'governor' in f && !str(f.governor);
  return (
    <ButtonBase onClick={() => onOpen(f)} sx={(t) => ({
      width: '100%', display: 'flex', textAlign: 'left', gap: 1, px: 2, py: 1, minHeight: 52, borderTop: 1, borderColor: 'divider',
      '&:hover': { bgcolor: 'action.hover' },
      '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 },
    })}>
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="span" variant="body2" sx={{ display: 'block', fontWeight: 500, overflowWrap: 'anywhere' }}>{txt(f.name)}</Typography>
        <Typography component="span" variant="caption" sx={{ display: 'block', color: none ? 'warning.main' : 'text.secondary', overflowWrap: 'anywhere' }}>{none ? T.fief.noGovernor : txt(f.governor)}</Typography>
      </Box>
      <LoyaltyNow value={f.loyalty} change={f.loyaltyChange} />
      <GoIcon sx={{ fontSize: 20, color: 'text.secondary' }} aria-hidden="true" />
    </ButtonBase>
  );
}

function FiefsCard({ fiefs, mobile, onOpen }) {
  if (mobile) {
    return (
      <SectionCard title={T.fief.heading} subheader={plural(fiefs.length, 'holding')} noPad titleId="card-fiefs">
        <Stack direction="row" justifyContent="space-between" aria-hidden="true" sx={{ pl: 2, pr: 5.5, pb: 0.5 }}>
          <Typography variant="caption" color="text.secondary">{T.fief.governor}</Typography>
          <Typography variant="caption" color="text.secondary">{T.fief.loyalty}</Typography>
        </Stack>
        <ShowAll items={fiefs} label={T.fief.heading}>{(f, i) => <FiefLine key={i} f={f} onOpen={onOpen} />}</ShowAll>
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
              <TableCell sx={{ width: '20%' }}>{T.fief.loyalty}</TableCell>
              <TableCell sx={{ width: '20%' }}>{T.fief.security}</TableCell>
              <TableCell sx={{ width: '18%' }}>{T.fief.prosperity}</TableCell>
              <TableCell sx={{ width: '20%' }}>{T.fief.governor}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            <ShowAll items={fiefs} label={T.fief.heading} colSpan={5}>{(f, i) => (
              <TableRow key={i} hover>
                <TableCell component="th" scope="row"><FiefName f={f} onOpen={onOpen} /></TableCell>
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

export function FiefDialog({ open, f, snap, onClose }) {
  if (!f) return <DetailDialog open={false} onClose={onClose} title="" />;
  const perDay = (v) => (plot(v) ? T.fief.perDay(signed(v, 1)) : null);
  const vil = arr(f.villages);
  return (
    <DetailDialog open={open} onClose={onClose} title={txt(f.name)} sub={(fiefType(f) || T.fief.fief) + (f.underSiege === true ? ' · ' + T.fief.underSiege : '')}>
      <FiefDoctor d={fiefDoctor(snap, f)} />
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
