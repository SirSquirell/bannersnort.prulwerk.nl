// Afgeleide gegevens: waarschuwingen, oorlogen, gevechten, logboek, grafiekpunten, campagnes.
// Alles hier leest onbetrouwbare data en geeft platte tekst terug; React zet die als tekst neer.
import { T } from './text.js';
import { isNum, has, obj, arr, txt, str, yes, sum, ev, n, signed, plural, plot } from './format.js';

// Renown waarop een clantier begint (spelregel, niet uit de upload).
export const TIER_RENOWN = [0, 50, 150, 350, 900, 2350, 4900];

export function tierInfo(snap) {
  const key = obj(snap.key);
  const c = obj(snap.clan);
  const tier = isNum(c.tier) ? c.tier : key.tier;
  const renown = isNum(c.renown) ? c.renown : key.renown;
  if (!isNum(tier)) return null;
  const lo = TIER_RENOWN[tier];
  const hi = TIER_RENOWN[tier + 1];
  const frac = isNum(renown) && isNum(lo) && isNum(hi) ? Math.max(0, Math.min(1, (renown - lo) / (hi - lo))) : null;
  return { tier, renown, next: isNum(hi) ? hi : null, frac };
}

export const where = (p) => (str(p.inSettlement) ? T.party.inSettlement(p.inSettlement) : str(p.lastSettlement) ? T.party.lastIn(p.lastSettlement) : null);

export function memberRole(m) {
  const bits = [];
  if (yes(m.isMain)) bits.push(T.member.you);
  else if (yes(m.isCompanion)) bits.push(T.member.companion);
  else bits.push(yes(m.isChild) ? T.member.child : T.member.family);
  if (str(m.governorOf)) bits.push(T.member.governorOf(m.governorOf));
  else if (yes(m.leadsParty) && !yes(m.isMain)) bits.push(T.member.leadsParty);
  return bits.join(' · ');
}

export const memberWhere = (m, fallback) => (yes(m.prisoner) ? T.member.prisonerLower : txt(m.settlement, txt(m.party, fallback)));

// Toon van een waarde: 'down' onder `bad`, 'warn' onder `warn`.
export const tone = (v, bad, warn) => (!isNum(v) ? '' : v < bad ? 'down' : v < warn ? 'warn' : '');

/* ---------------------------------------------------------------- oorlogen */

// `wars`: oorlogen van jouw koninkrijk, met sterkte. `warPairs`: alle oorlogen tussen
// koninkrijken. Beide zijn optioneel.
export function warInfo(snap) {
  const k = obj(snap.kingdom);
  const kname = str(k.name);
  const mine = arr(snap.wars).filter((w) => str(w.name));
  const pairs = arr(snap.warPairs).filter((w) => str(w.a) && str(w.b));
  const known = new Set(mine.map((w) => w.name));
  const others = [];
  pairs.forEach((w) => {
    if (kname && (w.a === kname || w.b === kname)) {
      const foe = w.a === kname ? w.b : w.a;
      if (!known.has(foe)) { known.add(foe); mine.push({ name: foe }); }
    } else others.push(w);
  });
  return { kingdom: k, kname, mine, others, hasPairs: has(snap.warPairs) };
}

/* ---------------------------------------------------------------- waarschuwingen */

export function alerts(snap) {
  const out = [];
  const p = obj(snap.party);
  const add = (level, text) => out.push({ level, text });
  if (isNum(p.foodDays) && p.foodDays <= 3) add('bad', T.alert.food(plural(p.foodDays, 'day')));
  else if (isNum(p.foodDays) && p.foodDays <= 7) add('warn', T.alert.food(plural(p.foodDays, 'day')));
  if (isNum(p.morale) && p.morale < 30) add('bad', T.alert.morale(n(p.morale)));
  if (isNum(p.wounded) && isNum(p.troops) && p.troops > 0 && p.wounded / p.troops > 0.3) add('warn', T.alert.wounded(n(p.wounded), n(p.troops)));
  arr(snap.fiefs).forEach((f) => {
    const name = txt(f.name);
    if (yes(f.underSiege)) add('bad', T.alert.siege(name));
    if (isNum(f.loyalty) && f.loyalty < 25) add('bad', T.alert.loyaltyLow(name, n(f.loyalty), signed(f.loyaltyChange, 1)));
    else if (isNum(f.loyalty) && f.loyalty < 50 && f.loyaltyChange < 0) add('warn', T.alert.loyaltyFalling(name, n(f.loyalty), signed(f.loyaltyChange, 1)));
    if (isNum(f.food) && isNum(f.foodChange) && f.foodChange < 0) {
      const days = f.food / -f.foodChange;
      if (days < 10) add(days < 4 ? 'bad' : 'warn', T.alert.fiefFood(name, plural(Math.round(days), 'day')));
    }
    if (isNum(f.security) && f.security < 30) add('warn', T.alert.security(name, n(f.security)));
    if ('governor' in f && !f.governor) add('warn', T.alert.governor(name));
    if ('building' in f && !f.building) add('warn', T.alert.building(name));
  });
  arr(snap.members).forEach((m) => { if (yes(m.prisoner)) add('bad', T.alert.prisoner(txt(m.name))); });
  arr(snap.quests).forEach((q) => {
    if (isNum(q.daysLeft) && q.daysLeft < 5) add('warn', T.alert.quest(txt(q.title), n(q.daysLeft, 1)));
  });
  const wi = warInfo(snap);
  wi.mine.forEach((w) => {
    if (isNum(w.strength) && isNum(wi.kingdom.strength) && w.strength > wi.kingdom.strength * 1.25) {
      add('warn', T.alert.stronger(txt(w.name), n(w.strength), n(wi.kingdom.strength)));
    }
  });
  out.sort((a, b) => (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1));
  return out;
}

/* ---------------------------------------------------------------- gevechten */

export function battleStats(events) {
  const b = events.filter((e) => e.type === 'battle');
  return {
    count: b.length,
    won: b.filter((x) => x.result === 'won').length,
    lost: b.filter((x) => x.result === 'lost').length,
    ownLoss: sum(b, (x) => obj(x.own).casualties),
    enemyLoss: sum(b, (x) => obj(x.enemy).casualties),
    died: sum(b, (x) => x.died),
    wounded: sum(b, (x) => x.woundedInBattle),
  };
}
export const ratio = (w, l) => (!w && !l ? T.dash : `${n(w)} : ${n(l)}`);
export const winShare = (w, l) => (w + l ? T.sessions.winShare(n(Math.round((100 * w) / (w + l)))) : null);
export const isNaval = (b) => obj(b).naval === true;
export const battleKind = (k) => (typeof k === 'string' && Object.hasOwn(T.battle.kind, k) ? T.battle.kind[k] : null);

/* ---------------------------------------------------------------- logboek */

export const CATS = [
  ['all', null],
  ['battle', ['battle']],
  ['fleet', ['shipGained', 'shipLost']],
  ['trade', ['trade', 'crafted']],
  ['family', ['birth', 'marriage', 'death', 'captured']],
  ['skills', ['level', 'skill', 'tier']],
  ['realm', ['war', 'peace', 'fiefGained', 'fiefLost']],
  ['other', null],
];
const CAT_TYPES = new Map();
CATS.forEach(([cat, types]) => (types || []).forEach((t) => CAT_TYPES.set(t, cat)));
export const catOf = (e) => CAT_TYPES.get(e.type) || 'other';

export function eventText(e) {
  const t = e.type;
  const L = T.log;
  if (t === 'tournament') {
    const town = txt(ev(e, 'town'), '');
    const at = town ? L.tournamentIn(town) : '';
    if (ev(e, 'won') === false) {
      const winner = ev(e, 'winner');
      return L.tournament + at + (typeof winner === 'string' && winner ? L.tournamentWonBy(winner) : L.tournamentLost);
    }
    return txt(e.text, L.tournamentWon(at));
  }
  if (typeof e.text === 'string' && e.text) return e.text;
  if (t === 'skill') return L.skill(txt(ev(e, 'hero'), L.someone), txt(ev(e, 'skill'), L.skillWord), n(ev(e, 'value')));
  if (t === 'crafted') return L.crafted(txt(ev(e, 'item'), L.anItem));
  if (t === 'birth') return L.born(txt(ev(e, 'hero'), L.aChild));
  if (t === 'marriage') return L.married(txt(ev(e, 'a'), L.someone), txt(ev(e, 'b'), L.someoneLower));
  if (t === 'death') return L.died(txt(ev(e, 'hero'), L.someone));
  if (t === 'shipGained') return L.shipGained(txt(ev(e, 'ship'), L.aShip));
  if (t === 'shipLost') return L.shipLost(txt(ev(e, 'ship'), L.aShip));
  return txt(t, L.event);
}

export function eventDetail(e) {
  const L = T.log;
  const bits = [];
  if (e.type === 'battle') {
    const own = obj(e.own);
    const en = obj(e.enemy);
    if (e.naval === true) bits.push(T.battle.naval);
    if (str(e.settlement)) bits.push(T.battle.at(e.settlement));
    if (isNum(en.casualties)) bits.push(L.enemyLost(n(en.casualties)));
    if (isNum(own.casualties)) bits.push(L.yourSideLost(n(own.casualties)));
    if (isNum(own.shipCasualties) || isNum(en.shipCasualties)) bits.push(L.shipsLost(n(own.shipCasualties), n(en.shipCasualties)));
    if (isNum(e.renown) && e.renown) bits.push(L.renown(signed(e.renown, 1)));
    if (isNum(e.plunder) && e.plunder) bits.push(L.loot(n(e.plunder)));
  } else if (e.type === 'shipGained' || e.type === 'shipLost') {
    // De romp als tekst; hullId gebruiken we nergens voor.
    const hull = ev(e, 'hull');
    if (typeof hull === 'string' && hull) bits.push(hull);
  } else if (e.type === 'trade') {
    const top = arr(e.sold).slice(0, 3).map((l) => L.times(n(l.count), txt(l.item)));
    if (top.length) bits.push(L.sold(top.join(', ')));
    const buy = arr(e.bought).slice(0, 3).map((l) => L.times(n(l.count), txt(l.item)));
    if (buy.length) bits.push(L.bought(buy.join(', ')));
  } else if (e.type === 'crafted') {
    if (isNum(ev(e, 'value'))) bits.push(L.worth(n(ev(e, 'value'))));
  } else if (e.type === 'birth') {
    const par = [ev(e, 'mother'), ev(e, 'father')].filter((x) => typeof x === 'string' && x);
    if (par.length) bits.push(L.childOf(par.join(L.and)));
  } else if (e.type === 'tournament') {
    const prize = ev(e, 'prize');
    if (ev(e, 'won') !== false && typeof prize === 'string' && prize) bits.push(L.prize(prize));
  } else if (e.type === 'captured') {
    const by = ev(e, 'by');
    if (typeof by === 'string' && by) bits.push(L.by(by));
  }
  return bits.length ? bits.join(' · ') : null;
}

/* ---------------------------------------------------------------- grafieken */

export const METRICS = [
  { id: 'gold', series: ['gold', 'netWorth', 'bank'] },
  { id: 'troops', series: ['troops'] },
  { id: 'renown', series: ['renown'] },
  { id: 'influence', series: ['influence'] },
  { id: 'income', series: ['workshopIncome', 'caravanGold'] },
  { id: 'wage', series: ['wage'] },
  { id: 'food', series: ['food'] },
  { id: 'morale', series: ['morale'] },
  { id: 'prosperity', series: ['prosperity'] },
  { id: 'fiefs', fief: true },
];
export const MAX_EXTRA = 10;

// Alle punten: sessie-eindes uit de lijst, plus reeks en stand van elke geladen sessie.
export function historyPoints(sessions, sessionData) {
  const map = new Map();
  const add = (pt) => {
    const p = obj(pt);
    if (!plot(p.day)) return;
    const k = Math.round(p.day * 10);
    const cur = map.get(k) || {};
    // __proto__ uit de data zou het prototype van cur zetten; die sleutel slaan we over.
    Object.keys(p).forEach((f) => { if (f !== '__proto__' && !has(cur[f])) cur[f] = p[f]; });
    map.set(k, cur);
  };
  sessions.forEach((s) => {
    const d = sessionData[s.id];
    if (!d) return;
    arr(obj(obj(d).session).series).forEach(add);
    add(obj(obj(d).snapshot).key);
  });
  sessions.forEach((s) => { add(s.start); add(s.end); });
  return [...map.values()].sort((a, b) => a.day - b.day);
}

export function extraKeys(points) {
  const keys = [];
  points.forEach((p) => {
    const x = obj(p.extra);
    Object.keys(x).forEach((k) => { if (!keys.includes(k) && keys.length < MAX_EXTRA && isNum(x[k])) keys.push(k); });
  });
  return keys;
}

export function fiefNames(points) {
  const names = [];
  points.forEach((p) => arr(p.fiefStats).forEach((f) => { if (typeof f.name === 'string' && f.name && !names.includes(f.name)) names.push(f.name); }));
  return names;
}

/* ---------------------------------------------------------------- campagnes */

// Sessies zonder campaignId vormen samen één campagne "Earlier sessions".
export const EARLIER = '';
export const campaignKey = (v) => (typeof v === 'string' && v ? v : EARLIER);

// Groepeert de sessielijst (nieuwste eerst) per campagne; de campagne met de laatste upload eerst.
export function groupCampaigns(sessions) {
  const map = new Map();
  sessions.forEach((s) => {
    const k = campaignKey(s.campaignId);
    if (!map.has(k)) map.set(k, { key: k, sessions: [] });
    map.get(k).sessions.push(s);
  });
  const list = [...map.values()];
  list.forEach((c) => {
    c.sessions.sort((a, b) => (isNum(b.startedAt) ? b.startedAt : 0) - (isNum(a.startedAt) ? a.startedAt : 0));
    c.latest = c.sessions[0];
    c.lastPlayed = Math.max(...c.sessions.map((s) => (isNum(s.updatedAt) ? s.updatedAt : 0)));
  });
  list.sort((a, b) => b.lastPlayed - a.lastPlayed);
  return list;
}
