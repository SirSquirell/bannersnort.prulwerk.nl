// Afgeleide gegevens: waarschuwingen, oorlogen, gevechten, logboek, campagnes.
// Alles hier leest onbetrouwbare data en geeft platte tekst terug; React zet die als tekst neer.
import { T } from './text.js';
import { isNum, has, obj, arr, strs, txt, str, yes, sum, ev, n, signed, plural, plot, short, perDay } from './format.js';
import { ratePolicy, ROLES } from './policyRatings.js';
import { LOYALTY_REBEL, LOYALTY_LOW, inTrouble, governorPlan } from './companions.js';
import { FOOD_SOON, loyaltyCross, crossText, foodShortage, fiefDoctor, doctorAdvice, doctorSteps, raidedVillages, siegeFacts, besieger, and } from './doctor.js';
import { siegesView } from './armies.js';
import { captivesView, heldText, marriagePick, workshopPick, tournamentsView } from './extras.js';
import { tradeRoute, RESERVE_DAYS } from './route.js';
import { workshopsView } from './workshops.js';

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

// Vijanden met sterkte, leengoederen en legers; wat in snapshot.wars ontbreekt, uit world.kingdoms (op naam).
// `own`: de sterkte van je eigen rijk (kingdom.strength, anders world.kingdoms). Ontbrekend is null.
export function enemyInfo(snap) {
  const wi = warInfo(snap);
  const byName = new Map();
  const byId = new Map();
  arr(obj(snap.world).kingdoms).forEach((k) => {
    if (str(k.name) && !byName.has(k.name)) byName.set(k.name, k);
    if (str(k.id) && !byId.has(k.id)) byId.set(k.id, k);
  });
  const pick = (a, b, f) => (isNum(a[f]) ? a[f] : isNum(b[f]) ? b[f] : null);
  const enemies = wi.mine.map((w) => {
    const k = obj(byName.get(w.name));
    return { name: w.name, strength: pick(w, k, 'strength'), fiefs: pick(w, k, 'fiefs'), armies: pick(w, k, 'armies') };
  });
  const ownK = obj(byId.get(str(obj(snap.clan).kingdomId)) || byName.get(wi.kname));
  const own = isNum(wi.kingdom.strength) ? wi.kingdom.strength : isNum(ownK.strength) ? ownK.strength : null;
  const known = enemies.filter((e) => e.strength !== null);
  const total = known.reduce((a, e) => a + e.strength, 0);
  // Overtroefd: minstens twee vijanden met bekende sterkte, samen sterker dan jouw rijk.
  const outnumbered = own !== null && known.length >= 2 && total > own;
  return { enemies, known, own, total, outnumbered };
}

// Goud, bank, kosten en saldo per dag. Kosten: finance.expenses (alle uitgaven per dag), anders het loon
// van je party. Ontbrekend is null.
export function moneyInfo(snap) {
  const key = obj(snap.key);
  const fin = obj(snap.finance);
  const p = obj(snap.party);
  const g = isNum(key.gold) ? key.gold : obj(snap.hero).gold;
  const gold = isNum(g) && g >= 0 ? g : null;
  const bank = isNum(key.bank) && key.bank > 0 ? key.bank : 0;
  const cost = isNum(fin.expenses) && fin.expenses < 0 ? -fin.expenses : isNum(p.wage) && p.wage > 0 ? p.wage : null;
  const daily = isNum(fin.dailyChange) ? fin.dailyChange : null;
  return { gold, bank, cost, daily };
}

// Rente van een bankmod (zoals Simple Bank) die de rente direct op het saldo bijschrijft: die staat
// niet in finance.lines en telt niet mee in finance.dailyChange. Geschat uit de dagpunten van deze
// sessie (series, plus key als nieuwste punt). Een bruikbare stap: 0,5 tot 1,5 dag verder en een saldo
// dat 0 tot 1% per dag steeg; al het andere (storting, opname, gat in de reeks) valt weg. Voet: mediaan
// van de laatste INTEREST_STEPS bruikbare stappen. Rente per dag: huidig saldo (key.bank) maal de voet.
// null zonder bank, bij een saldo van 0 of lager, zonder bruikbare stap of bij minder dan 1 goud per dag.
const INTEREST_STEPS = 5;
export function bankInterest(snap, series) {
  const key = obj(obj(snap).key);
  const bank = key.bank;
  if (!plot(bank) || bank <= 0) return null;
  const pts = arr(series).map(obj).filter((p) => plot(p.day) && plot(p.bank)).sort((x, y) => x.day - y.day);
  if (plot(key.day) && (!pts.length || key.day > pts[pts.length - 1].day)) pts.push({ day: key.day, bank });
  const rates = [];
  for (let i = pts.length - 1; i > 0 && rates.length < INTEREST_STEPS; i--) {
    const a = pts[i - 1];
    const b = pts[i];
    const dt = b.day - a.day;
    if (dt < 0.5 || dt > 1.5 || a.bank <= 0) continue;
    const rate = (b.bank / a.bank - 1) / dt;
    if (rate > 0 && rate < 0.01) rates.push(rate);
  }
  if (!rates.length) return null;
  rates.sort((x, y) => x - y);
  const mid = Math.floor(rates.length / 2);
  const rate = rates.length % 2 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;
  const perDay = Math.round(bank * rate);
  return perDay > 0 ? { rate, perDay } : null;
}

// Goud als kerncijfer, overal hetzelfde: buidel plus bank (mag negatief) als de bank bekend is, anders de buidel.
export function goldInfo(snap) {
  const key = obj(snap.key);
  const g = obj(snap.hero).gold;
  const purse = isNum(g) ? g : isNum(key.gold) ? key.gold : null;
  const bank = isNum(key.bank) && purse !== null ? key.bank : null;
  return { purse, bank, total: bank === null ? purse : purse + bank };
}

// Goud aan het begin en eind van een sessie. Kennen beide de bank, dan het totaal; kent maar één kant hem, dan
// telt alleen de buidel (`purse`), anders lijkt de hele bank winst of verlies.
export function goldSpan(start, end) {
  const a = obj(start);
  const b = obj(end);
  const both = isNum(a.bank) && isNum(b.bank);
  const of = (x) => (!isNum(x.gold) ? null : both ? x.gold + x.bank : x.gold);
  return { from: of(a), to: of(b), bank: both, purse: !both && (isNum(a.bank) || isNum(b.bank)) };
}

// Oorlogsstand uit snapshot.warStatus: per oorlog duur, verliezen, belegeringen en tribute (per dag).
// `wars`: lopende oorlogen; `peaces`: vrede met nog lopende tribute. null zonder het veld (oude mod).
// Vrede zonder tribute valt weg. Een veld dat ontbreekt is null.
export function warStatusView(snap) {
  if (!Array.isArray(snap.warStatus)) return null;
  const num = (v) => (plot(v) ? v : null);
  const money = (v) => (plot(v) && v > 0 ? v : null);
  const list = arr(snap.warStatus).filter((w) => str(w.name)).slice(0, 60).map((w) => ({
    id: str(w.id),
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
  return { all: list, wars: list.filter((w) => w.atWar), peaces: list.filter((w) => !w.atWar && (w.theyPay || w.wePay)) };
}

// De rijken in oorlog met jou, als ids: uit de oorlogsstand en uit de lijst met vijanden (op naam). Alleen zonder die lijsten uit de oorlogen
// in world.kingdoms, van twee kanten: dat blok komt niet met elke upload mee en kan tien minuten ouder zijn.
export function enemyIds(snap, ownId) {
  const s = obj(snap);
  const kingdoms = arr(obj(s.world).kingdoms).filter((k) => str(k.id));
  const status = warStatusView(s);
  const ids = new Set((status ? status.wars : []).map((w) => w.id));
  // Wie al met een id in de oorlogsstand staat niet nog eens op naam: een ander rijk kan net zo heten.
  const known = new Set((status ? status.wars : []).filter((w) => w.id).map((w) => w.name));
  const names = new Set(warInfo(s).mine.map((w) => w.name).filter((x) => !known.has(x)));
  kingdoms.forEach((k) => { if (names.has(k.name)) ids.add(k.id); });
  if (ownId && !status && !Array.isArray(s.wars)) {
    kingdoms.forEach((k) => {
      if (k.id === ownId) strs(k.wars).forEach((id) => ids.add(id));
      else if (strs(k.wars).includes(ownId)) ids.add(k.id);
    });
  }
  ids.delete(null);
  ids.delete(ownId);
  return ids;
}

/* ---------------------------------------------------------------- waarschuwingen */

// Drempels (vastgelegd 15 december; spelregels of keuzes van de site, niets uit één spel):
//   - loyaliteit onder LOYALTY_REBEL: opstand dreigt (spel). Dalend en onder LOYALTY_LOW: waarschuwing
//     als het tempo de opstandsgrens binnen LOYALTY_DAYS dagen haalt (loyaltyCross in doctor.js); een trage drift telt niet;
//   - goud: op binnen een week bij een negatief saldo, of minder dan een week kosten zonder bekend saldo;
//   - oorlog: twee of meer vijanden samen sterker dan je rijk, anders elke vijand boven 1,25 keer.
export const WEEK = 7;

// Naast level en text (voor Plans en de briefing) heeft een melding soms:
//   - go: waar het antwoord staat (zie canOpen in parts.js). Een melding zonder `go` blijft tekst: van een quest
//     of een leeg bouwplan weet de site niet meer dan wat de melding al zegt;
//   - fief en part: het leengoed zelf en de korte vorm, voor de samengevoegde regel (alertRows);
//   - siege: een eigen leengoed wordt belegerd: { title, facts }. Gaat boven alles, en staat er met de feiten bij;
//   - told: iets wat bij een beleg al in de feiten staat;
//   - same: een melding zonder getal, die voor elk leengoed hetzelfde zegt. Die gaan over leengoederen heen in één regel.
export function alerts(snap) {
  const out = [];
  const p = obj(snap.party);
  const add = (level, text, more) => out.push({ level, text, ...more });
  const party = { go: { page: 'now', part: 'party' } };
  const money = { go: { page: 'now', part: 'money' } };
  if (isNum(p.foodDays) && p.foodDays <= 3) add('bad', T.alert.food(plural(Math.max(0, p.foodDays), 'day')), party);
  else if (isNum(p.foodDays) && p.foodDays <= 7) add('warn', T.alert.food(plural(p.foodDays, 'day')), party);
  if (isNum(p.morale) && p.morale < 30) add('bad', T.alert.morale(n(p.morale)), party);
  if (isNum(p.wounded) && isNum(p.troops) && p.troops > 0 && p.wounded / p.troops > 0.3) add('warn', T.alert.wounded(n(p.wounded), n(p.troops)), party);

  // Geld: een negatief saldo dat het goud binnen een week opmaakt, of (zonder saldo) minder dan een week kosten.
  const m = moneyInfo(snap);
  if (m.gold !== null && m.daily !== null && m.daily < 0 && m.gold / -m.daily < WEEK) {
    add('bad', T.alert.goldOut(plural(Math.max(1, Math.ceil(m.gold / -m.daily)), 'day'), signed(m.daily)), money);
  } else if (m.gold !== null && m.cost !== null && (m.daily === null || m.daily < 0) && m.gold < WEEK * m.cost) {
    add('warn', T.alert.goldLow(n(m.gold), n(m.cost)), money);
  }

  const sieges = siegesView(snap).filter((s) => s.kind === 'mine');
  sieges.forEach((s) => {
    const title = T.siege.title(s.name, besieger(s));
    const facts = Object.values(siegeFacts(snap, s)).filter(Boolean).join(' ');
    // Naar de War-kaart als de plek daarop staat, anders het leengoed zelf.
    const go = s.place ? { page: 'realm', part: 'war', focus: 'card-map', pick: s.place.key } : s.fief ? { dialog: 'fief', item: s.fief } : null;
    add('bad', [title, facts].filter(Boolean).join(' '), { siege: { title, facts }, fief: s.fief, go });
  });

  arr(snap.fiefs).forEach((f, i) => {
    const name = txt(f.name);
    const S = T.alert.part;
    const detail = (part) => ({ fief: f, part, go: { dialog: 'fief', item: f } });
    const governor = (part) => ({ fief: f, part, go: governorPlace(i) });
    const besieged = sieges.some((s) => s.fief === f);
    const cross = loyaltyCross(f);
    const loyalty = [n(f.loyalty), perDay(f.loyaltyChange), crossText(cross)];
    if (isNum(f.loyalty) && f.loyalty < LOYALTY_REBEL) add('bad', T.alert.loyaltyLow(name, ...loyalty), governor(S.loyalty(...loyalty)));
    else if (cross && f.loyalty < LOYALTY_LOW) add('warn', T.alert.loyaltyFalling(name, ...loyalty), governor(S.loyalty(...loyalty)));
    const food = foodShortage(f);
    if (food && food.days === 0) add('bad', T.alert.fiefStarving(name), { ...detail(S.starving), told: true });
    else if (food && food.days < FOOD_SOON) {
      const left = plural(food.left, 'day');
      add(food.days < 4 ? 'bad' : 'warn', T.alert.fiefFood(name, left), { ...detail(S.food(left)), told: true });
    }
    const raided = besieged ? [] : raidedVillages(f);
    if (raided.length) add('warn', T.alert.raid(name, and(raided), raided.length), detail(S.raid(and(raided))));
    if (isNum(f.security) && f.security < 30) add('warn', T.alert.security(name, n(f.security)), detail(S.security(n(f.security))));
    if ('governor' in f && !f.governor) add('warn', T.alert.governor(name), { ...governor(S.governor), same: 'governor' });
    if ('building' in f && !f.building) add('warn', T.alert.building(name), { fief: f, part: S.building, same: 'building' });
  });
  arr(snap.members).forEach((x) => { if (yes(x.prisoner)) add('bad', T.alert.prisoner(txt(x.name)), { go: { dialog: 'member', item: x } }); });
  arr(snap.quests).forEach((q) => {
    if (isNum(q.daysLeft) && q.daysLeft < 5) add('warn', T.alert.quest(txt(q.title), q.daysLeft < 1 ? null : n(q.daysLeft, 1)));
  });
  const ei = enemyInfo(snap);
  const wars = { go: { page: 'realm', part: 'overview', focus: 'card-wars' } };
  if (ei.outnumbered) add('warn', T.alert.outnumbered(plural(ei.known.length, 'kingdom'), n(ei.total), n(ei.own)), wars);
  else if (ei.own !== null) {
    ei.enemies.forEach((w) => {
      if (w.strength !== null && w.strength > ei.own * 1.25) add('warn', T.alert.stronger(txt(w.name), n(w.strength), n(ei.own)), wars);
    });
  }
  const rank = (a) => (a.siege ? 0 : a.level === 'bad' ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

// Het leengoed op Clan > Governors (governorView geeft de plek in de upload als `index`). Een nummer, nooit een naam uit de data.
export const fiefAnchor = (i) => `governor-fief-${i}`;
const governorPlace = (i) => ({ page: 'clan', part: 'governors', focus: fiefAnchor(i) });

// De meldingen voor Now en Plans. Alles over één leengoed staat in één regel, op de plek en met het doel van de ernstigste.
// Zeggen twee of meer leengoederen alleen hetzelfde (`same`: geen governor, niets in aanbouw), dan is dat samen één regel;
// een leengoed met nog een andere melding houdt zijn eigen regel. De briefing gebruikt alerts en houdt dus alles.
// fiefs: over welke leengoederen de regel gaat; detail: de feiten bij een beleg, met wat er verder aan dat leengoed mankeert.
export function alertRows(list) {
  const own = [];
  const byFief = new Map();
  list.forEach((a) => {
    const row = a.fief ? byFief.get(a.fief) : null;
    if (row) { row.push(a); return; }
    const fresh = [a];
    own.push(fresh);
    if (a.fief) byFief.set(a.fief, fresh);
  });
  const rows = [];
  const bySame = new Map();
  own.forEach((l) => {
    const same = l.every((a) => a.same) ? l.map((a) => a.same).join() : null;
    const row = same ? bySame.get(same) : null;
    if (row) { row.fiefs.push(l[0].fief); return; }
    const fresh = { list: l, fiefs: l[0].fief ? [l[0].fief] : [] };
    rows.push(fresh);
    if (same) bySame.set(same, fresh);
  });
  return rows.map(({ list: l, fiefs }) => {
    const go = (l.find((a) => a.go) || {}).go || null;
    if (l[0].siege) {
      const also = l.slice(1).filter((a) => !a.told && !a.same).map((a) => a.part); // geen governor of bouwproject: dat wacht
      return { level: 'bad', fiefs, text: l[0].siege.title, detail: [l[0].siege.facts, also.length ? T.siege.also(also.join(', ')) : null].filter(Boolean).join(' '), go };
    }
    if (fiefs.length > 1) {
      const names = fiefs.slice(0, SAME_NAMES).map((f) => txt(f.name));
      // Hier is het antwoord de hele tabel, niet één leengoed.
      return { level: l[0].level, fiefs, text: T.alert.sameLine(names, fiefs.length - names.length, l.map((a) => T.alert.same[a.same])), go: go && { ...go, focus: 'card-governors' } };
    }
    return { level: l[0].level, fiefs, text: l.length > 1 ? T.alert.fiefLine(txt(l[0].fief.name), l.map((a) => a.part)) : l[0].text, go };
  });
}
const SAME_NAMES = 3;

// De bovenste adviezen voor Now, zonder die over een leengoed dat al in de meldingen staat.
export const NEXT_STEPS = 3;
export function nextSteps(snap, rows) {
  const seen = new Set(rows.flatMap((r) => r.fiefs));
  const tips = advice(snap).filter((t) => !t.fief || !seen.has(t.fief));
  // Een werkplaats omzetten staat er altijd bij: daar vroeg de speler om, en op Now is het verder niet te zien.
  const late = tips.slice(NEXT_STEPS).find((t) => t.always);
  return late ? [...tips.slice(0, NEXT_STEPS - 1), late] : tips.slice(0, NEXT_STEPS);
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

// "ruler of X", "vassal of X" of "mercenary for X"; null zonder rijk. Een oude mod stuurt niet of je vorst bent,
// en playerRole gokt dan op vazal: dan alleen de naam van het rijk.
export function kingdomLine(snap) {
  const c = obj(snap.clan);
  const name = str(c.kingdom);
  if (!name) return null;
  const role = playerRole(snap);
  if (role === 'ruler') return T.clan.rulerOf(name);
  if (role === 'mercenary') return T.clan.mercenaryFor(name);
  return role === 'vassal' && (c.role === 'vassal' || obj(snap.kingdom).isRuler === false) ? T.clan.vassalOf(name) : name;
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

// Voor een vorst: wat de leider van een clan in zijn rijk van hem vindt. null als het onbekend is.
export const relationToRuler = (c) => (plot(c.leaderRelation) ? c.leaderRelation : plot(c.leaderRelationWithRuler) ? c.leaderRelationWithRuler : null);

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

// Het leengoed met de laagste loyaliteit onder LOYALTY_LOW dat daalt of onder LOYALTY_REBEL staat: wat er eerst moet, volgens
// de fief doctor (doctor.js).
export function loyaltyAdvice(snap) {
  const plan = governorPlan(snap);
  const list = arr(snap.fiefs)
    .filter((f) => str(f.name) && inTrouble(f) && !yes(f.underSiege)) // een beleg gaat voor, en dat is al een melding
    .sort((a, b) => a.loyalty - b.loyalty);
  for (const f of list) {
    const d = fiefDoctor(snap, f, plan);
    const text = d && doctorAdvice(d);
    if (text) return { text, plan: doctorSteps(d).map((s) => s.plan).find(Boolean), basis: T.advice.basisLoyalty, fief: f, go: governorPlace(arr(snap.fiefs).indexOf(f)) };
  }
  return null;
}

// Oorlog: vrede met de sterkste vijand als de vijanden samen sterker zijn (alleen wie stemt), en de
// zwakste vijand met leengoederen als doel als die zwakker is dan je rijk. Hoe hij heet ("only", "weakest") hangt af van
// wat we van de andere vijanden weten.
function warAdvice(snap, voter) {
  const ei = enemyInfo(snap);
  if (ei.own === null || !ei.known.length) return null;
  const A = T.advice;
  const weak = ei.known
    .filter((e) => e.strength < ei.own && (e.fiefs === null || e.fiefs > 0))
    .sort((a, b) => a.strength - b.strength)[0] || null;
  const strong = ei.outnumbered && voter ? ei.known.slice().sort((a, b) => b.strength - a.strength)[0] : null;
  const bits = (e) => A.warBits(n(e.strength), e.fiefs === null ? null : plural(e.fiefs, 'fief'), e.armies === null ? null : A.armies(e.armies, n(e.armies)));
  const count = A.enemies(ei.known.length, n(ei.known.length));
  let text = null;
  let plan = null;
  if (strong && weak && weak !== strong) {
    plan = todo().peaceAndTarget(strong.name, weak.name);
    text = A.warBoth(strong.name, n(strong.strength), weak.name, bits(weak), count, n(ei.total), n(ei.own));
  } else if (strong) {
    plan = todo().peace(strong.name);
    text = A.warPeace(strong.name, n(strong.strength), count, n(ei.total), n(ei.own));
  } else if (weak) {
    const others = ei.enemies.filter((e) => e !== weak);
    const kind = !others.length ? 'only' : others.some((e) => e.strength === null) ? 'weaker' : others.some((e) => e.strength < weak.strength) ? 'weakestFiefs' : 'weakest';
    plan = todo().target(weak.name);
    text = A.warTarget(weak.name, A.warKind[kind], bits(weak), n(ei.own));
  }
  return text ? { text, plan, basis: A.basisWar, go: { page: 'realm', part: 'war' } } : null;
}

// Meer parties: vrije plaatsen, een positief saldo en goud plus bank voor minstens PARTY_RESERVE_DAYS dagen
// kosten. Noemt wie vrij is om te leiden (niet wie al het voorstel voor een governor is), en hoeveel companions er nog bij
// moeten.
export const PARTY_RESERVE_DAYS = 30;
function partyAdvice(snap) {
  const c = obj(snap.clan);
  if (!isNum(c.parties) || !isNum(c.partyLimit)) return null;
  const free = c.partyLimit - c.parties;
  const m = moneyInfo(snap);
  if (free < 1 || m.gold === null || m.cost === null || m.daily === null) return null;
  const money = m.gold + m.bank;
  if (m.daily <= 0 || money < PARTY_RESERVE_DAYS * m.cost) return null;
  const A = T.advice;
  // Wie de site al als governor voorstelt (governorPlan), kan niet ook een party leiden.
  const governors = new Set([...governorPlan(snap).values()].map((g) => obj(g.clan).name));
  const idle = arr(snap.members)
    .filter((x) => str(x.name) && !governors.has(x.name) && !yes(x.isMain) && !yes(x.isChild) && !yes(x.prisoner) && !yes(x.leadsParty) && !str(x.governorOf) && x.state !== 'Dead')
    .map((x) => x.name);
  const parts = [A.parties(free, n(free), n(c.parties), n(c.partyLimit), short(money), signed(m.daily))];
  if (idle.length) parts.push(A.partyLeaders(joinNames(idle.slice(0, 3))));
  const need = free - idle.length;
  if (need > 0 && isNum(c.companions) && isNum(c.companionLimit) && c.companionLimit > c.companions) {
    const k = Math.min(need, c.companionLimit - c.companions);
    parts.push(A.partyRecruit(k, n(k), n(c.companions), n(c.companionLimit)));
  }
  return { text: parts.join(' '), plan: todo().parties, basis: A.basisParties };
}

// Handelsroute (tab Trade): alleen als de winst groter is dan een week loon van je party.
function routeAdvice(snap) {
  const r = tradeRoute(snap);
  if (!r || !r.stages.length || r.wage === null || r.gain < RESERVE_DAYS * r.wage) return null;
  const first = r.stages[0];
  const A = T.advice;
  const days = r.days === null ? null : plural(Math.max(1, Math.round(r.days)), 'day');
  // De winst telt alle etappes en de lading die je al hebt, dus dat staat erbij.
  const many = r.stages.length > 1;
  const cargo = r.stages.some((p) => p.sellA.length || p.sellB.some((l) => l.cargo));
  const text = first.sellTown || many ? A.route(first.buyTown, first.sellTown, n(r.gain), days, many ? n(r.stages.length) : null, cargo) : A.routeSell(first.buyTown, n(r.gain));
  return { text, plan: todo().trade(first.buyTown, first.sellTown), basis: A.basisRoute, go: { page: 'trade', part: 'route' } };
}

// Toernooi: in de stad waar je bent, of binnen TOURNAMENT_DAYS dagen rijden (hemelsbreed, zoals de route).
// Posities uit world.trade.towns (zelfde townId); zonder positie of snelheid alleen "hier".
export const TOURNAMENT_DAYS = 2;
function tournamentAdvice(snap) {
  const list = (tournamentsView(snap) || []).filter((t) => !t.hostile);
  if (!list.length) return null;
  const p = obj(snap.party);
  const here = str(p.inSettlement);
  const at = new Map();
  arr(obj(obj(snap.world).trade).towns).forEach((t) => { if (str(t.id) && plot(t.x) && plot(t.y) && !at.has(t.id)) at.set(t.id, t); });
  const speed = plot(p.speed) && p.speed > 0 ? p.speed : null;
  const away = (t) => {
    if (here && t.town === here) return 0;
    const pos = t.townId ? at.get(t.townId) : null;
    if (!pos || !plot(p.x) || !plot(p.y) || speed === null) return null;
    return Math.hypot(pos.x - p.x, pos.y - p.y) / (speed * 24);
  };
  const near = list.map((t) => ({ t, d: away(t) })).filter((x) => x.d !== null && x.d <= TOURNAMENT_DAYS)
    .sort((a, b) => a.d - b.d || (b.t.prizeValue || 0) - (a.t.prizeValue || 0))[0];
  if (!near) return null;
  const A = T.advice;
  const prize = near.t.prize ? A.prize(near.t.prize, near.t.prizeValue ? n(near.t.prizeValue) : null) : null;
  const text = near.d === 0 ? A.tournamentHere(near.t.town, prize) : A.tournamentNear(near.t.town, plural(Math.max(1, Math.round(near.d)), 'day'), prize);
  return { text, plan: todo().tournament(near.t.town), basis: A.basisTournament, go: { page: 'trade', part: 'towns' } };
}

const joinNames = (list) => list.join(', ');
// Naast de tekst heeft elk advies een `plan`: dezelfde stap in een paar woorden zonder getallen, voor de knop "Add to plan" (plan.js).
const todo = () => T.plans.todo;

// Hooguit MAX_ADVICE stappen om je positie te verbeteren, op volgorde van belang. Rekenregels op de
// data; een regel zonder de data die hij nodig heeft valt stil weg. `go` staat er alleen als de site ergens meer
// laat zien dan de zin zelf (zie canOpen in parts.js).
export const MAX_ADVICE = 6;
export function advice(snap) {
  const out = [];
  const push = (x) => { if (x) out.push(x); };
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

  // 1. Een eigen clanlid in gevangenschap: waar, en het losgeld als dat bekend is.
  const cv = captivesView(snap);
  if (cv && cv.own.length) {
    const list = cv.own.slice(0, 2).map((r) => T.advice.captiveItem(r.name, heldText(r), isNum(r.ransom) ? n(r.ransom) : null));
    if (cv.own.length > 2) list.push(T.advice.captiveMore(n(cv.own.length - 2)));
    out.push({ text: T.advice.captive(joinNames(list)), plan: todo().captives(joinNames(cv.own.slice(0, 3).map((r) => r.name))), basis: T.advice.basisCaptive, go: { page: 'realm', part: 'war', focus: 'card-captives' } });
  }

  // 2. Openstaande besluiten.
  const decisions = strs(snap.decisions);
  if (voter && decisions.length) out.push({ text: T.advice.decisions(joinNames(decisions.slice(0, 3))), plan: todo().decisions(joinNames(decisions.slice(0, 3))), basis: T.advice.basisDecisions });

  // 3. Het leengoed met de laagste loyaliteit: de grootste post, een tip en wat elders helpt.
  push(loyaltyAdvice(snap));

  // 4. Oorlog: vrede met de sterkste, de zwakste als doel. Niet voor een clan zonder rijk.
  if (role !== 'none') push(warAdvice(snap, voter));

  // 5. Meer parties als je ze kunt betalen.
  push(partyAdvice(snap));

  // 5b. Een werkplaats die niets oplevert en met een ander bedrijf wel zou verdienen (workshops.js).
  const shops = workshopsView(snap);
  if (shops && shops.convert) {
    const x = shops.convert;
    out.push({
      text: T.advice.convert(x.from, x.town, x.to, n(x.then), n(x.now), n(x.cost), plural(x.days, 'day')), plan: todo().convert(x.town, x.from, x.to),
      basis: T.advice.basisConvert, go: { page: 'now', part: 'money', focus: 'card-workshops' }, always: true,
    });
  }

  // 6. Het slechtste actieve beleid intrekken.
  const pv = policyView(snap);
  if (voter && pv) {
    const bad = pv.active.find((x) => x.rating && x.rating.score <= -1);
    if (bad) {
      let text;
      if (isNum(inf.cost) && isNum(inf.have)) text = inf.have >= inf.cost ? T.advice.abolish(bad.name, n(inf.cost), n(inf.have)) : T.advice.abolishShort(bad.name, n(inf.cost), n(inf.have));
      else text = T.advice.abolishNoCost(bad.name);
      out.push({ text, plan: todo().abolish(bad.name), basis: T.advice.basisPolicy(bad.rating.why), go: { page: 'realm', part: 'policies' } });
    }
  }

  // 7. Vorst: vazallen waarvan de leider jou niet mag; die kunnen overlopen. Dezelfde relatie als op Your vassals (vassals.js).
  if (role === 'ruler') {
    const unhappy = arr(world.clans)
      .filter((x) => myKid && x.kingdomId === myKid && !yes(x.isPlayer) && !yes(x.isMercenary) && relationToRuler(x) < 0)
      .sort((a, b) => relationToRuler(a) - relationToRuler(b))
      .slice(0, 3);
    if (unhappy.length) out.push({ text: T.advice.unhappy(joinNames(unhappy.map((x) => `${txt(x.name)} (${signed(relationToRuler(x))})`))), plan: todo().relations(joinNames(unhappy.map((x) => txt(x.name)))), basis: T.advice.basisUnhappy, go: { page: 'realm', part: 'clans', focus: 'card-vassals' } });
  }

  // 8. Vazal: clanleiders in je rijk met een negatieve relatie, voor de volgende stemming.
  if (role === 'vassal') {
    const cold = arr(rel.lords)
      .filter((x) => yes(x.isClanLeader) && inMyKingdom(x) && isNum(x.relation) && x.relation < 0)
      .sort((a, b) => a.relation - b.relation)
      .slice(0, 3);
    if (cold.length) out.push({ text: T.advice.befriend(joinNames(cold.map((x) => `${txt(x.name)} (${signed(x.relation)})`))), plan: todo().relations(joinNames(cold.map((x) => txt(x.name)))), basis: T.advice.basisBefriend, go: { page: 'realm', part: 'clans' } });
  }

  // 9. Een winstgevende handelsroute en 10. een toernooi dichtbij (mod a0.3 en a0.5).
  push(routeAdvice(snap));
  push(tournamentAdvice(snap));

  // 11. Niet getrouwd en een kandidaat uit een clan van tier 4+ in je eigen of een sterk rijk: de beste noemen.
  const mate = marriagePick(snap);
  if (mate) {
    const who = T.advice.marriageWho(str(mate.clan), str(mate.kingdom), n(mate.tier), mate.relation === null ? null : signed(mate.relation));
    out.push({ text: T.advice.marriage(mate.name, who), plan: todo().marriage(mate.name), basis: T.advice.basisMarriage, go: { page: 'realm', part: 'people', focus: 'card-marriage' } });
  }

  // 12. Een vrij werkplaatsslot en een werkplaats die te koop staat.
  //     Niet als zelfs de goedkoopste meer kost dan er in de beurs zit: een nieuwe speler heeft daar niets aan.
  const shop = workshopPick(snap);
  const { purse } = goldInfo(snap);
  if (shop && !(shop.price !== null && purse !== null && shop.price > purse)) out.push({ text: T.advice.workshop(shop.free, n(shop.free), shop.type, shop.town, shop.price === null ? null : n(shop.price)), plan: todo().workshop(shop.type, shop.town), basis: T.advice.basisWorkshop, go: { page: 'trade', part: 'towns', focus: 'card-towns' } });

  // 13. Vazal of losse clan: hoe ver je bent van een eigen rijk (drempels uit het spel).
  //     Troepen: de grootte van je eigen party (aanname: zo telt KingdomCreationModel ze).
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
      out.push({ text, plan: todo().kingdom, basis: T.advice.basisRules });
    }
  }

  // 14. Huurling of losse clan: de vorsten die je het meest mogen.
  if (role === 'mercenary' || role === 'none') {
    const best = arr(rel.lords)
      .filter((x) => yes(x.isRuler) && isNum(x.relation) && x.relation > 0 && str(x.kingdom) && !(role === 'mercenary' && inMyKingdom(x)))
      .sort((a, b) => b.relation - a.relation)
      .slice(0, 2);
    if (best.length) out.push({ text: T.advice.rulers(joinNames(best.map((x) => T.advice.rulerItem(txt(x.name), x.kingdom, signed(x.relation))))), plan: todo().join(joinNames(best.map((x) => x.kingdom))), basis: T.advice.basisRulers });
  }

  // 15. Een goed beleid voorstellen als je de invloed hebt.
  if (voter && pv && isNum(inf.cost) && isNum(inf.have) && inf.have >= inf.cost) {
    const good = pv.worth[0];
    if (good) out.push({ text: T.advice.propose(good.name, n(inf.cost), n(inf.have)), plan: todo().propose(good.name), basis: T.advice.basisPropose(good.rating.why), go: { page: 'realm', part: 'policies' } });
  }

  // Zes (15 december, regisseur): meer leest niemand. Wat daarna komt valt weg; de volgorde is die van belang.
  return out.slice(0, MAX_ADVICE);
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
