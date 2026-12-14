// Afgeleide gegevens: waarschuwingen, oorlogen, gevechten, logboek, grafiekpunten, campagnes.
// Alles hier leest onbetrouwbare data en geeft platte tekst terug; React zet die als tekst neer.
import { T } from './text.js';
import { isNum, has, obj, arr, strs, txt, str, yes, sum, ev, n, signed, plural, plot } from './format.js';
import { ratePolicy, ROLES } from './policyRatings.js';
import { loyaltyWhy } from './companions.js';
import { captivesView, heldText, marriagePick, workshopPick } from './extras.js';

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

// Oorlogsstand uit snapshot.warStatus: per oorlog duur, verliezen, belegeringen en tribute (per dag).
// `wars`: lopende oorlogen; `peaces`: vrede met nog lopende tribute. null zonder het veld (oude mod).
// Vrede zonder tribute valt weg. Een veld dat ontbreekt is null.
export function warStatusView(snap) {
  if (!Array.isArray(snap.warStatus)) return null;
  const num = (v) => (plot(v) ? v : null);
  const money = (v) => (plot(v) && v > 0 ? v : null);
  const list = arr(snap.warStatus).filter((w) => str(w.name)).slice(0, 60).map((w) => ({
    name: w.name,
    atWar: yes(w.atWar),
    days: num(w.days),
    peaceDays: num(w.peaceDays),
    losses: [num(w.ourLosses), num(w.theirLosses)],
    ships: [num(w.ourShipLosses), num(w.theirShipLosses)],
    sieges: [num(w.ourSieges), num(w.theirSieges)],
    townSieges: [num(w.ourTownSieges), num(w.theirTownSieges)],
    theyPay: money(w.tributeTheyPay),
    wePay: money(w.tributeWePay),
    daysLeft: num(w.tributeDaysLeft),
  }));
  return { wars: list.filter((w) => w.atWar), peaces: list.filter((w) => !w.atWar && (w.theyPay || w.wePay)) };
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

/* ---------------------------------------------------------------- positie en beleid */

// Rol van de speler: uit clan.role (nieuwe mod), anders afgeleid zoals de Realm-tab altijd deed.
export function playerRole(snap) {
  const c = obj(snap.clan);
  if (typeof c.role === 'string' && ROLES.includes(c.role)) return c.role;
  const k = obj(snap.kingdom);
  if (k.isRuler === true) return 'ruler';
  if (!str(k.name) && !str(c.kingdom)) return 'none';
  return yes(c.isMercenary) ? 'mercenary' : 'vassal';
}

// Invloed van de speler en de kosten van een beleidsvoorstel (of intrekking: in 1.5.7 hetzelfde).
export function influenceInfo(snap) {
  const k = obj(snap.kingdom);
  const c = obj(snap.clan);
  const have = isNum(k.playerInfluence) ? k.playerInfluence : isNum(c.influence) ? c.influence : obj(snap.key).influence;
  return { have: isNum(have) ? have : null, cost: isNum(k.policyProposalCost) ? k.policyProposalCost : null };
}

// Speltekst in regels; het spel scheidt ze met {newline}, een regeleinde of <br>.
export const effectLines = (v) => (typeof v === 'string' ? v.split(/\r?\n|<br\s*\/?>|\{newline\}/i).map((x) => x.trim()).filter(Boolean) : []);

// Beleid met oordeel voor jouw rol. Zonder policyInfo (oude mod): null.
export function policyView(snap) {
  if (!Array.isArray(snap.policyInfo)) return null;
  const role = playerRole(snap);
  const ti = tierInfo(snap);
  const list = arr(snap.policyInfo).filter((p) => str(p.name)).map((p) => ({
    id: str(p.id),
    name: p.name,
    effects: effectLines(p.secondaryEffects),
    active: yes(p.active),
    rating: role === 'none' ? null : ratePolicy(p.id, role, ti ? ti.tier : null, T.policy.tooLow),
  }));
  // Slechtst eerst; beleid zonder oordeel (mods) achteraan.
  const key = (x) => (x.rating ? x.rating.score : 99);
  const active = list.filter((x) => x.active).sort((a, b) => key(a) - key(b));
  const worth = list.filter((x) => !x.active && x.rating && x.rating.score >= 1).sort((a, b) => b.rating.score - a.rating.score);
  return { role, active, worth };
}

/* ---------------------------------------------------------------- relaties */

// Vriend, neutraal of vijand volgens de drempels uit het spel (vriend: boven friendAbove,
// vijand: onder enemyBelow, zoals Hero.IsFriend en IsEnemy). Zonder drempels: null.
export function relLimits(snap) {
  const l = obj(obj(snap.relations).limits);
  return isNum(l.friendAbove) && isNum(l.enemyBelow) ? l : null;
}
export function standing(rel, limits) {
  if (!limits || !isNum(rel)) return null;
  return rel > limits.friendAbove ? 'friend' : rel < limits.enemyBelow ? 'enemy' : 'neutral';
}

/* ---------------------------------------------------------------- opbouw van een leengoed */

// De onderdelen uit snapshot.fiefs[].explain, in vaste volgorde. Elk onderdeel is een lijst
// {name, value}; het totaal is de som en is de verandering per dag (klopt met loyaltyChange e.d.).
export const EXPLAIN_KEYS = ['loyalty', 'security', 'food', 'prosperity', 'militia'];
const MAX_EXPLAIN_LINES = 40;

export function explainView(f) {
  const ex = obj(obj(f).explain);
  const out = [];
  EXPLAIN_KEYS.forEach((key) => {
    const lines = arr(ex[key]).filter((r) => str(r.name) && plot(r.value)).slice(0, MAX_EXPLAIN_LINES).map((r) => ({ name: r.name, value: r.value }));
    if (lines.length) out.push({ key, lines, total: lines.reduce((a, r) => a + r.value, 0) });
  });
  return out;
}

// Rekruten van een notable (recruits + canRecruit): slot `index` mag je nemen als index < canRecruit.
// Zonder canRecruit weten we niet wat open is (open: null). Open slots staan voorop.
export function recruitInfo(x) {
  const o = obj(x);
  const can = isNum(o.canRecruit) ? o.canRecruit : null;
  const rows = arr(o.recruits).filter((r) => str(r.name)).slice(0, 12).map((r, i) => {
    const index = isNum(r.index) ? r.index : i;
    return { name: r.name, tier: plot(r.tier) ? r.tier : null, index, open: can === null ? null : index < can };
  });
  rows.sort((a, b) => (b.open === true) - (a.open === true) || a.index - b.index);
  return { rows, total: rows.length, open: can === null ? null : rows.filter((r) => r.open).length };
}

/* ---------------------------------------------------------------- advies */

// De grootste negatieve post van de loyaliteit van een leengoed: uit explain.loyalty, bij een oudere
// upload uit loyaltyWhy. null als er geen negatieve post is.
function worstLoyaltyPost(f) {
  const ex = explainView(f).find((e) => e.key === 'loyalty');
  const lines = ex ? ex.lines : loyaltyWhy(f);
  let worst = null;
  lines.forEach((r) => { if (r.value < 0 && (!worst || r.value < worst.value)) worst = r; });
  return worst;
}

// Korte tip bij een post, op trefwoord in de naam (de namen komen uit het spel, in de taal van de speler;
// een onbekende naam krijgt de algemene tip).
function loyaltyTip(post, f) {
  const k = post.name.toLowerCase();
  const A = T.advice;
  if (/cultur/.test(k)) return A.tipCulture(str(f.culture));
  if (/polic/.test(k)) return A.tipPolicy;
  if (/secur/.test(k)) return A.tipSecurity;
  if (/food|starv|hunger/.test(k)) return A.tipFood;
  return A.tipGeneric;
}

// Het leengoed met dalende loyaliteit onder 50 en de laagste loyaliteit, met de grootste negatieve post.
export function loyaltyAdvice(snap) {
  const list = arr(snap.fiefs)
    .filter((f) => str(f.name) && isNum(f.loyalty) && isNum(f.loyaltyChange) && f.loyaltyChange < 0 && f.loyalty < 50)
    .sort((a, b) => a.loyalty - b.loyalty);
  for (const f of list) {
    const post = worstLoyaltyPost(f);
    if (post) {
      return {
        text: T.advice.loyaltyDrop(f.name, n(f.loyalty), signed(f.loyaltyChange, 1), post.name, signed(post.value, 1), loyaltyTip(post, f)),
        basis: T.advice.basisLoyalty,
      };
    }
  }
  return null;
}

const joinNames = (list) => list.join(', ');

// Drie tot acht stappen om je positie te verbeteren, op volgorde van urgentie. Rekenregels op de
// data; een regel zonder de data die hij nodig heeft valt stil weg.
export function advice(snap) {
  const out = [];
  const role = playerRole(snap);
  const c = obj(snap.clan);
  const p = obj(snap.party);
  const rel = obj(snap.relations);
  const world = obj(snap.world);
  const myKid = str(c.kingdomId);
  const myKname = str(obj(snap.kingdom).name) || str(c.kingdom);
  const inMyKingdom = (x) => (myKid && str(x.kingdomId) ? x.kingdomId === myKid : Boolean(myKname) && x.kingdom === myKname);
  const voter = role === 'ruler' || role === 'vassal';
  const inf = influenceInfo(snap);

  // 1. Openstaande besluiten.
  const decisions = strs(snap.decisions);
  if (voter && decisions.length) out.push({ text: T.advice.decisions(joinNames(decisions.slice(0, 3))), basis: T.advice.basisDecisions });

  // 1b. Een leengoed waarvan de loyaliteit daalt: de grootste post en een tip.
  const drop = loyaltyAdvice(snap);
  if (drop) out.push(drop);

  // 1c. Een eigen clanlid in gevangenschap: waar, en het losgeld als dat bekend is.
  const cv = captivesView(snap);
  if (cv && cv.own.length) {
    const list = cv.own.slice(0, 2).map((r) => T.advice.captiveItem(r.name, heldText(r), isNum(r.ransom) ? n(r.ransom) : null));
    if (cv.own.length > 2) list.push(T.advice.captiveMore(n(cv.own.length - 2)));
    out.push({ text: T.advice.captive(joinNames(list)), basis: T.advice.basisCaptive });
  }

  // 2. Het slechtste actieve beleid intrekken.
  const pv = policyView(snap);
  if (voter && pv) {
    const bad = pv.active.find((x) => x.rating && x.rating.score <= -1);
    if (bad) {
      let text;
      if (isNum(inf.cost) && isNum(inf.have)) text = inf.have >= inf.cost ? T.advice.abolish(bad.name, n(inf.cost), n(inf.have)) : T.advice.abolishShort(bad.name, n(inf.cost), n(inf.have));
      else text = T.advice.abolishNoCost(bad.name);
      out.push({ text, basis: T.advice.basisPolicy(bad.rating.why) });
    }
  }

  // 3. Vorst: clans in je rijk waarvan de leider jou niet mag; die kunnen overlopen.
  if (role === 'ruler') {
    const unhappy = arr(world.clans)
      .filter((x) => myKid && x.kingdomId === myKid && !yes(x.isPlayer) && isNum(x.leaderRelationWithRuler) && x.leaderRelationWithRuler < 0)
      .sort((a, b) => a.leaderRelationWithRuler - b.leaderRelationWithRuler)
      .slice(0, 3)
      .map((x) => `${txt(x.name)} (${signed(x.leaderRelationWithRuler)})`);
    if (unhappy.length) out.push({ text: T.advice.unhappy(joinNames(unhappy)), basis: T.advice.basisUnhappy });
  }

  // 4. Vazal: clanleiders in je rijk met een negatieve relatie, voor de volgende stemming.
  if (role === 'vassal') {
    const cold = arr(rel.lords)
      .filter((x) => yes(x.isClanLeader) && inMyKingdom(x) && isNum(x.relation) && x.relation < 0)
      .sort((a, b) => a.relation - b.relation)
      .slice(0, 3)
      .map((x) => `${txt(x.name)} (${signed(x.relation)})`);
    if (cold.length) out.push({ text: T.advice.befriend(joinNames(cold)), basis: T.advice.basisBefriend });
  }

  // 5. Vazal of losse clan: hoe ver je bent van een eigen rijk (drempels uit het spel).
  //    Troepen: de grootte van je eigen party (aanname: zo telt KingdomCreationModel ze).
  if (role === 'vassal' || role === 'none') {
    const rules = obj(world.rules);
    const ti = tierInfo(snap);
    const fiefs = Array.isArray(snap.fiefs) ? arr(snap.fiefs).length : obj(snap.key).fiefs;
    const troops = isNum(p.troops) ? p.troops : obj(snap.key).troops;
    const checks = [
      [rules.kingdomMinTier, ti ? ti.tier : null, T.advice.needTier],
      [rules.kingdomMinFiefs, fiefs, T.advice.needFiefs],
      [rules.kingdomMinTroops, troops, T.advice.needTroops],
    ].filter(([need, have]) => isNum(need) && isNum(have));
    if (checks.length) {
      const missing = checks.filter(([need, have]) => have < need).map(([need, have, f]) => f(n(have), n(need)));
      const text = missing.length ? T.advice.ownKingdom(joinNames(missing)) : role === 'vassal' ? T.advice.canFoundVassal : T.advice.canFound;
      out.push({ text, basis: T.advice.basisRules });
    }
  }

  // 6. Huurling of losse clan: de vorsten die je het meest mogen.
  if (role === 'mercenary' || role === 'none') {
    const best = arr(rel.lords)
      .filter((x) => yes(x.isRuler) && isNum(x.relation) && x.relation > 0 && str(x.kingdom) && !(role === 'mercenary' && inMyKingdom(x)))
      .sort((a, b) => b.relation - a.relation)
      .slice(0, 2)
      .map((x) => T.advice.rulerItem(txt(x.name), x.kingdom, signed(x.relation)));
    if (best.length) out.push({ text: T.advice.rulers(joinNames(best)), basis: T.advice.basisRulers });
  }

  // 6b. Niet getrouwd en een kandidaat uit een clan van tier 4+ in je eigen of een sterk rijk: de beste noemen.
  const mate = marriagePick(snap);
  if (mate) {
    const who = T.advice.marriageWho(str(mate.clan), str(mate.kingdom), n(mate.tier), mate.relation === null ? null : signed(mate.relation));
    out.push({ text: T.advice.marriage(mate.name, who), basis: T.advice.basisMarriage });
  }

  // 6c. Een vrij werkplaatsslot en een werkplaats die te koop staat.
  const shop = workshopPick(snap);
  if (shop) out.push({ text: T.advice.workshop(shop.free, n(shop.free), shop.type, shop.town, shop.price === null ? null : n(shop.price)), basis: T.advice.basisWorkshop });

  // 7. Een goed beleid voorstellen als je de invloed hebt.
  if (voter && pv && isNum(inf.cost) && isNum(inf.have) && inf.have >= inf.cost) {
    const good = pv.worth[0];
    if (good) out.push({ text: T.advice.propose(good.name, n(inf.cost), n(inf.have)), basis: T.advice.basisPropose(good.rating.why) });
  }

  // Acht in plaats van vijf (sinds a0.5.0): de nieuwe regels (gevangen clanlid, huwelijk, werkplaats)
  // zouden anders vrijwel altijd wegvallen achter beleid en loyaliteit. De volgorde blijft die van urgentie.
  return out.slice(0, 8);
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
