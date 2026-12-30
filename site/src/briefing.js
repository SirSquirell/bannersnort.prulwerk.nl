// De briefing voor een eigen gesprek met Claude of ChatGPT: platte tekst, zonder React.
// De site praat zelf met geen enkel taalmodel; de speler plakt deze tekst in zijn eigen chat.
// Alles komt uit de upload van de gekozen campagne en wat de app al geladen heeft. Er wordt
// niets extra opgehaald. Gamedata gaat als tekst mee, ook namen van culturen of facties uit mods:
// elke regel met gamedata gaat door item() of tok() (tables.js), de tabellen door cell() en de rest zit in de
// JSON. Alleen de notities van de speler zelf mogen meerdere regels houden.
import { T } from './text.js';
import { obj, arr, str, plot, yes, plural } from './format.js';
import { alerts, advice, eventText, eventDetail, explainView, warStatusView, bankInterest } from './model.js';
import { bestRoleSkill, governorPlan } from './companions.js';
import { kingdomPolitics } from './politics.js';
import { recruitTargets, dealText, whereText } from './recruit.js';
import { recruitTour } from './tour.js';
import { warPeace } from './warpeace.js';
import { fiefsAtRisk, foeText, CLOSE } from './risk.js';
import { vassalView } from './vassals.js';
import { fiefDoctor, doctorLine, besieger, insideBits, FOOD_SOON } from './doctor.js';
import { siegesView, armiesView } from './armies.js';
import { workshopsView, causeText, tillText } from './workshops.js';
import { costsView } from './money.js';
import { peopleView } from './people.js';
import { flat, tok, notablesMarkdown, tradeMarkdown, routeMarkdown, marriageMarkdown, issuesMarkdown } from './tables.js';
import { marriageView, captivesView, heldText, tournamentsView, issuesView, townsView, mentorsView } from './extras.js';
import { tradeView } from './trade.js';
import { tradeRoute, routeNotes } from './route.js';
import { clanGroups, clansSection } from './briefingClans.js';
import { compact } from './briefingJson.js';

// Harde grens in tekens: dat past in Claude en ChatGPT. Een echt spel met 600 heren komt op ±100.000 uit, met alle
// heren, clans en notabelen erin (Mathijs wil dat het model de volledige lijst ziet). Wordt het meer, dan kort STEPS
// onderaan dit bestand in vaste volgorde in, en de briefing zegt wat er weg is.
const MAX = 120000;
// Laatste 30 events: een sessie kan er 400 hebben, en het verloop van eerdere sessies
// staat al in de sessiesamenvattingen.
const EVENTS = 30;
const SESSIONS = 5;
// world.wanderers (alle nog niet geworven wanderers in de wereld, ~150 in een echt spel, elk met zes
// skills) gaat altijd terug naar de 20 relevantste, ook als de briefing kort genoeg is: relevant is
// de hoogste waarde in een van de rolskills (Steward, Medicine, Engineering, Scouting, Leadership,
// Tactics; zie ROLE_SKILL_IDS in companions.js). Meer dan 20 helpt het model niet bij de vraag wie
// je moet werven, en zo blijft er ruimte voor de rest.
const WANDERERS = 20;
// world.trade (tot 60 steden met elk 40 goederen, 15-100 kB) gaat nooit mee in de JSON; alleen de
// beste marges als tabel (zie tradeSection).
const TRADES = 10;
// Clans to invite (recruit.js): per groep hooguit 15 regels van ~190 tekens (met de controle van het
// spel), dus samen onder 9.000 tekens, ook bij 200 clans in world.clans.
// Alle clans staan in de sectie van briefingClans.js.
const RECRUITS = 15;

// Velden die nooit mee mogen: het portret, en voor de zekerheid alles wat naar een login riekt.
// De dienst bewaart de paginacode niet in de upload, maar een latere wijziging mag hier niet lekken.
const DROP = new Set(['portrait', 'page', 'pageId', 'password', 'token', 'viewHash']);
const looksLikeImage = (s) => /^data:/i.test(s.trim()) || (s.length >= 200 && /^[A-Za-z0-9+/]+={0,2}$/.test(s));

// Kopie zonder lege velden (null, lege tekst, lege lijst of object), zonder beelden en zonder DROP.
function clean(v, depth = 0) {
  if (depth > 12 || v === null || v === undefined) return undefined;
  if (typeof v === 'string') return v.trim() && !looksLikeImage(v) ? v : undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) {
    const out = v.map((x) => clean(x, depth + 1)).filter((x) => x !== undefined);
    return out.length ? out : undefined;
  }
  if (typeof v === 'object') {
    const out = {};
    Object.entries(v).forEach(([k, x]) => {
      if (DROP.has(k)) return;
      const c = clean(x, depth + 1);
      if (c !== undefined) out[k] = c;
    });
    return Object.keys(out).length ? out : undefined;
  }
  return undefined;
}

// Getal zonder opmaak van de browser: "171650" leest voor een model eenduidiger dan "171.650".
const num = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));

// Sorteert op een maat (hoog eerst) en houdt de eerste max.
function keep(list, max, measure) {
  if (!Array.isArray(list) || list.length <= max) return list;
  return list
    .map((x, i) => ({ x, i, m: measure(obj(x)) }))
    .sort((a, b) => b.m - a.m || a.i - b.i)
    .slice(0, max)
    .map((e) => e.x);
}

const B = () => T.plans.brief;

// Eén regel met gamedata als lijstpunt. flat (tables.js) haalt regeleinden en codeblokken weg; een teken vooraan
// dat in Markdown binnen het lijstpunt nog een kop, citaat of lijst begint ("- # x", "- - x", "- 1. x") krijgt een \.
const item = (text) => `- ${flat(text).replace(/^([#>*+-])/, '\\$1').replace(/^(\d+)([.)])/, '$1\\$2')}`;
const ORDER = Object.keys(T.plans.brief.metrics);

// Eén sessie als regel: dagen, de getallen van begin naar eind, gevechten, handel en events.
function sessionLine(s) {
  const a = obj(s.start);
  const z = obj(s.end);
  const days = [a.day, z.day].filter(plot).map((d) => num(Math.floor(d)));
  const dates = [str(a.date), str(z.date)].filter(Boolean);
  let head = days.length ? B().days(days[0], days[days.length - 1]) : '';
  if (dates.length) head += `${head ? ' ' : ''}(${dates[0] === dates[dates.length - 1] ? dates[0] : dates.join(' – ')})`;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(z)])].filter((k) => k !== 'day' && (plot(a[k]) || plot(z[k])));
  keys.sort((x, y) => (ORDER.includes(x) ? ORDER.indexOf(x) : 99) - (ORDER.includes(y) ? ORDER.indexOf(y) : 99));
  const bits = keys.map((k) => {
    const label = Object.hasOwn(B().metrics, k) ? B().metrics[k] : k;
    if (plot(a[k]) && plot(z[k]) && a[k] !== z[k]) return `${label} ${num(a[k])} → ${num(z[k])}`;
    return `${label} ${num(plot(z[k]) ? z[k] : a[k])}`;
  });
  const more = [];
  if (plot(s.battles) && s.battles) more.push(B().battles(num(s.battles), num(plot(s.won) ? s.won : 0), num(plot(s.lost) ? s.lost : 0)));
  if (plot(s.trades) && s.trades) more.push(B().trades(num(s.trades), plot(s.tradeBalance) ? `${s.tradeBalance > 0 ? '+' : ''}${num(s.tradeBalance)}` : '?'));
  if (plot(s.events) && s.events) more.push(B().eventCount(num(s.events)));
  const body = [bits.join(', '), more.join('; ')].filter(Boolean).join('; ');
  const line = [head, body].filter(Boolean).join(': ');
  return line ? item(line) : null;
}

// Notabelen als tabel: die in mijn fiefs, en die in de nederzetting waar de speler nu is (met hun rekruten).
// null zonder lijsten (oude mod).
function notablesSection(rel) {
  const pick = (list) => arr(list).filter((x) => str(x.name));
  const notables = pick(rel.notables);
  const local = pick(rel.localNotables);
  if (!notables.length && !local.length) return null;
  const parts = [`## ${B().notablesHead}`, B().notablesNote];
  if ([...notables, ...local].some((x) => Array.isArray(x.recruits) && x.recruits.length)) parts.push(B().recruitsNote);
  if (notables.length) parts.push(`### ${B().notables(notables.length)}\n${notablesMarkdown(notables)}`);
  if (local.length) parts.push(`### ${B().localNotables(local.length)}\n${notablesMarkdown(local)}`);
  return parts.join('\n\n');
}

// Beleid van het rijk: eerst wat actief is, dan de rest, met de effecten op één regel. null zonder policyInfo.
function policiesSection(snap) {
  const list = arr(snap.policyInfo).filter((p) => str(p.name));
  if (!list.length) return null;
  const line = (p) => item(`${tok(p.name)}${str(p.secondaryEffects) ? `: ${p.secondaryEffects.trim().replace(/\s*[\r\n]+\s*/g, '; ')}` : ''}`);
  const part = (head, rows) => (rows.length ? `${head}\n${rows.map(line).join('\n')}` : null);
  return [`## ${B().policies}`, part(B().policiesActive, list.filter((p) => yes(p.active))), part(B().policiesRest, list.filter((p) => !yes(p.active)))].filter(Boolean).join('\n\n');
}

// Getal met teken voor de opbouw van een leengoed: "+0.4", "-1", "0".
const sg = (v) => `${v > 0 ? '+' : ''}${num(v)}`;

// Opbouw van loyaliteit, veiligheid, voedsel, welvaart en militie per leengoed, als platte regels
// (de tooltips uit het spel), en bij een probleem wat de fief doctor zegt. null zonder explain (oude mod). Elke regel gaat door item().
function fiefSection(snap) {
  const lines = [];
  const plan = governorPlan(snap);
  arr(snap.fiefs).filter((f) => str(f.name)).forEach((f) => {
    const parts = explainView(f);
    parts.forEach((e) => {
      lines.push(item(B().fiefLine(f.name, T.fief.explainKinds[e.key], sg(e.total), e.lines.map((r) => `${r.name} ${sg(r.value)}`).join(', '))));
    });
    const d = parts.length ? fiefDoctor(snap, f, plan) : null;
    if (d) lines.push(item(B().fiefDoctor(f.name, doctorLine(d))));
  });
  return lines.length ? [`## ${B().fiefs}`, B().fiefsNote, lines.join('\n')].join('\n\n') : null;
}

// Belegeringen en legers van mijn rijk (armies.js). null zonder de velden van mod 0.9.0; een beleg dat alleen uit fiefs[].underSiege
// blijkt staat al bij Attention.
function armiesSection(snap) {
  const armies = armiesView(snap);
  const sieges = Array.isArray(snap.sieges) ? siegesView(snap) : [];
  if (!sieges.length && !(armies && armies.length)) return null;
  const lines = [
    ...sieges.map((s) => item(B().siegeLine[s.kind](s.name, besieger(s)))),
    ...(armies || []).map((a) => item(B().armyLine(a.name, a.mine, a.men === null ? null : num(a.men), a.parties === null ? null : num(a.parties), a.objective, a.near))),
  ];
  return `## ${B().armies}\n${B().armiesNote}\n\n${lines.join('\n')}`;
}

// Per leengoed wat er onder de streep overblijft, en de lonen van parties en karavanen (money.js). null zonder de velden.
const PAID = 15;
function moneySection(snap) {
  const v = costsView(snap);
  if (!v) return null;
  const val = (x) => (x === null ? '?' : num(x));
  const fiefs = v.rows.filter((r) => r.fief);
  const others = v.rows.filter((r) => !r.fief && r.kind !== 'you');
  const lines = [
    ...fiefs.map((r) => item(B().fiefMoney(r.name || '?', val(r.income), ['tax', 'tariffs', 'projects', 'villages'].filter((k) => r.money[k] !== null).map((k) => `${k} ${num(r.money[k])}`).join(', '), val(r.wage), val(r.net)))),
    ...others.slice(0, PAID).map((r) => item(B().wageLine[r.kind](r.name || '?', val(r.wage), r.men === null ? null : num(r.men)))),
    others.length > PAID ? item(B().wagesMore(others.length - PAID, num(others.slice(PAID).reduce((t, r) => t + r.wage, 0)))) : null,
  ].filter(Boolean);
  return `## ${B().money}\n${B().moneyNote}\n\n${lines.join('\n')}`;
}

// Per werkplaats wat hij uitbetaalt, of waarom niet (workshops.js). Een voorstel om om te zetten staat al bij het advies.
function workshopSection(snap) {
  const v = workshopsView(snap);
  if (!v) return null;
  const lines = v.rows.map((r) => item(B().workshopLine(r.type || '?', r.town || '?',
    r.profit === 0 ? B().workshopNothing(tillText(r)) : B().workshopPays(r.profit === null ? '?' : num(r.profit), r.perDay === null ? '?' : num(r.perDay)), r.cause ? causeText(r) : null)));
  return `## ${B().workshops}\n${B().workshopsNote}\n\n${lines.join('\n')}`;
}

// Wie iets te verdelen heeft, in één regel. null als niemand iets heeft.
function unspentSection(snap) {
  const rows = peopleView(snap).filter((r) => r.unspent && str(r.m.name));
  if (!rows.length) return null;
  const bits = ({ focus, attributes, perks }) => [focus ? `${num(focus)} focus` : null, attributes ? `${num(attributes)} attribute` : null, perks ? `${num(perks)} ${perks === 1 ? 'perk' : 'perks'}` : null].filter(Boolean).join(', ');
  return `## ${B().unspent}\n${item(rows.map((r) => `${tok(r.m.name)} ${bits(r.unspent)}`).join('; '))}`;
}

// Oorlogsstand (snapshot.warStatus): lopende oorlogen en vrede met lopende tribute, elk een regel.
// null zonder het veld of zonder lopende oorlog of tribute.
function warSection(snap) {
  const v = warStatusView(snap);
  if (!v || (!v.wars.length && !v.peaces.length)) return null;
  // Twee kanten als "mijn / hun"; niets als beide onbekend zijn, en bij skipZero ook als beide 0 zijn.
  const pair = ([a, b], skipZero) => {
    if (a === null && b === null) return '';
    if (skipZero && !a && !b) return '';
    return `${a === null ? '?' : num(a)} / ${b === null ? '?' : num(b)}`;
  };
  const left = (w) => (w.daysLeft ? num(w.daysLeft) : null);
  const tribute = (w) => [w.theyPay ? B().tributeThey(num(w.theyPay), left(w)) : null, w.wePay ? B().tributeWe(num(w.wePay), left(w)) : null].filter(Boolean).join('; ');
  const lines = [
    ...v.wars.map((w) => item(B().warLine(w.name, w.days === null ? null : num(w.days), pair(w.losses), pair(w.ships, true), pair(w.sieges, true), pair(w.townSieges, true), tribute(w)))),
    ...v.peaces.map((w) => item(B().peaceLine(w.name, w.peaceDays === null ? null : num(w.peaceDays), tribute(w)))),
  ];
  return [`## ${B().wars}`, B().warsNote, lines.join('\n')].join('\n\n');
}

// Rijkspolitiek (politics.js), dezelfde groepen als de kaart op Realm. null zonder rijk of zonder world-blok.
// Elke regel met een clannaam gaat door item(); koppen en uitleg zijn eigen tekst.
function politicsSection(snap) {
  const p = kingdomPolitics(snap);
  if (!p) return null;
  const P = T.politics;
  const val = (v) => (plot(v) ? num(v) : '');
  const sgn = (v) => (plot(v) ? `${v > 0 ? '+' : ''}${num(v)}` : '');
  const f = p.limits ? p.limits.friendAbove : 0;
  const rule = p.mode === 'ruler' ? P.ruleRuler(f, p.limits ? p.limits.enemyBelow : 0) : P.rule(f);
  const parts = [`## ${B().politics}`, `${B().politicsNote}\n${rule}`, [
    item(B().politicsMine(val(p.me.tier), val(p.me.strength))),
    p.rulerRel ? item(B().politicsRuler(p.rulerRel.name, sgn(p.rulerRel.relation), p.rulerRel.standing ? P.standing[p.rulerRel.standing] : null)) : null,
  ].filter(Boolean).join('\n')];
  const groups = p.mercs.count ? [...p.groups, p.mercs] : p.groups;
  groups.forEach((g) => {
    const lines = g.clans.map((c) => item(B().politicsClan(c.name, val(c.tier), val(c.strength), sgn(c.leaderRelation),
      p.mode === 'ruler' ? null : sgn(c.leaderRelationWithRuler), c.name === p.rulingClan)));
    const head = `### ${B().politicsGroup(P.groups[g.key], g.count, num(g.strength))}`;
    parts.push(`${head}\n${g.key === 'mercs' ? `${P.mercNote}\n` : ''}${lines.length ? lines.join('\n') : B().noEvents}`);
  });
  return parts.join('\n\n');
}

// Vazallen (vassals.js), alleen voor de vorst: de twee antwoorden van de kaart op Realm. Tier, sterkte en relatie van elke clan
// staan al onder Kingdom politics, dus hier alleen de eersten.
const VASSALS = 5;
function vassalsSection(snap) {
  const v = vassalView(snap);
  if (!v || !v.vassals.length) return null;
  const sgn = (x) => `${x > 0 ? '+' : ''}${num(x)}`;
  const lines = [
    v.next.length ? item(B().vassalsNext(v.next.slice(0, VASSALS).map((c) => B().vassalFacts(tok(c.name), num(c.tier), plural(c.fiefs, 'fief'), c.strength === null ? null : num(c.strength))).join(', '))) : null,
    v.low ? item(B().vassalsLow(v.low.clans.slice(0, 3).map((c) => `${tok(c.name)} ${sgn(c.relation)}`).join(', '), v.low.level === 'calm' && v.low.all)) : null,
  ].filter(Boolean);
  return lines.length ? `## ${B().vassals}\n${B().vassalsNote}\n\n${lines.join('\n')}` : null;
}

// Clans to invite (recruit.js), alleen voor de vorst: dezelfde groepen en volgorde als de kaart op Realm.
// null als de kaart er niet is; ook geen sectie als er geen enkele kandidaat is.
function recruitSection(snap) {
  const r = recruitTargets(snap);
  if (!r || !r.count) return null;
  const R = T.recruit;
  const val = (v) => (plot(v) ? num(v) : '');
  const sgn = (v) => (plot(v) ? `${v > 0 ? '+' : ''}${num(v)}` : '');
  const parts = [`## ${B().recruit}`, [B().recruitNote, r.hasPrice ? B().recruitPriceNote : B().recruitNoPrice, r.hasDefect ? B().recruitDefectNote : null].filter(Boolean).join(' ')];
  r.groups.forEach((g) => {
    const rows = g.clans.slice(0, RECRUITS);
    const lines = rows.map((c) => item(B().recruitClan(c.name, c.kingdom, val(c.tier), plot(c.fiefs) ? plural(c.fiefs, 'fief') : '', val(c.strength), c.leader, sgn(c.leaderRelation),
      g.key === 'vassals' ? sgn(c.withRuler) : '', c.atWar, whereText(c), dealText(c))));
    parts.push(`### ${B().recruitGroup(R.groups[g.key], rows.length, g.clans.length)}\n${g.key === 'mercs' ? `${R.mercNote}\n` : ''}${lines.join('\n')}`);
  });
  return parts.join('\n\n');
}

// Recruiting tour (tour.js), dezelfde stops als het blok op Realm. null als er geen tour is.
function tourSection(snap) {
  const t = recruitTour(snap);
  if (!t) return null;
  const lines = t.stops.map((c, i) => `${i + 1}. ${flat(B().tourStop(c.leader, c.name, c.kingdom, `+${num(c.leaderRelation)}`, whereText(c), c.days === null ? null : num(Math.round(c.days * 10) / 10)))}`);
  return `## ${B().tour}\n${B().tourNote}\n\n${lines.join('\n')}`;
}

// De andere rijken (warpeace.js), dezelfde volgorde als de kaart op Realm; alleen voor wie over oorlog en vrede beslist of stemt. Verliezen
// en tribute staan al in warSection.
function targetsSection(snap) {
  const v = warPeace(snap);
  if (!v || (v.role !== 'ruler' && v.role !== 'vassal')) return null;
  const W = T.war;
  const val = (x) => (x === null ? '' : num(x));
  const lines = v.rows.map((k) => {
    const names = [...k.enemies, k.unknown ? W.unknownN(k.unknown, String(k.unknown)) : null].filter(Boolean).join(' and ');
    const force = k.enemyStrength === null ? '' : ` (${k.partial ? W.togetherSome(num(k.enemyStrength)) : W.together(num(k.enemyStrength))})`;
    return item(B().targetLine(k.name, k.atWar, val(k.strength), val(k.share), val(k.withWars), k.fiefs === null ? '' : plural(k.fiefs, 'fief'), names ? names + force : ''));
  });
  return `## ${B().targets}\n${B().targetsNote(v.role === 'ruler', val(v.strength))}\n\n${lines.join('\n')}`;
}

// De kwetsbaarste leengoederen (risk.js), dezelfde volgorde als de kaart op Realm > War.
const RISKS = 8;
function riskSection(snap) {
  const v = fiefsAtRisk(snap);
  if (!v) return null;
  const lines = v.rows.slice(0, RISKS).map((r) => item(B().riskLine(r.fief.name, Boolean(r.siege), r.close, insideBits(r.fief).join(', '), foeText(r.foe))));
  return `## ${B().risk}\n${T.risk.rule(CLOSE, FOOD_SOON)} ${v.placed ? B().riskNote : T.risk.noMap}\n\n${lines.join('\n')}`;
}

// De beste marges uit trade.js als Markdown-tabel. null zonder trade-blok (oude mod).
function tradeSection(snap) {
  const tv = tradeView(snap);
  if (!tv) return null;
  const rows = tv.rows.slice(0, TRADES);
  return `## ${B().trade(rows.length || TRADES)}\n${B().tradeNote}\n\n${rows.length ? tradeMarkdown(rows) : B().tradeTooFew}`;
}

// De voorgestelde handelsroute uit route.js: een regel met budget, ruimte en cargo (alleen getallen),
// twee tabellen en de noten die gelden. null zonder trade-blok (oude mod).
function routeSection(snap) {
  const r = tradeRoute(snap);
  if (!r) return null;
  const R = T.route;
  const unknown = B().routeUnknown;
  const budget = r.budget === null ? unknown : B().routeBudget(num(r.budget), num(r.gold), r.reserve === null ? null : num(r.reserve));
  const free = r.free === null ? unknown : R.freeOf(num(r.free), num(r.capacity));
  const parts = [`## ${B().route}`, B().routeNote, B().routeFacts(budget, free, B().routeCargoN(r.cargo))];
  if (!r.stages.length) parts.push(`${B().routeNone} ${B().routeWhy[r.reason] || ''}`.trim());
  else {
    parts.push(routeMarkdown(r));
    parts.push(B().routeTotal(`${r.gain > 0 ? '+' : ''}${num(r.gain)}`, r.days === null ? null : num(Math.round(r.days * 10) / 10)));
  }
  const extra = routeNotes(r, B().routeNotes);
  if (extra.length) parts.push(`${B().routeExtra}\n${extra.map((x) => `- ${x}`).join('\n')}`);
  return parts.join('\n\n');
}

// Nieuw in a0.5.0 (zie extras.js). Elke sectie is null zonder het veld (oude mod) of zonder inhoud; de
// bijbehorende velden gaan dan niet uit de JSON. Gamedata gaat door item() of cell(); ids komen er niet in.
const MARRIAGES = 15;
const QUESTS = 30;

// Huwelijk: getrouwd (alleen de partner) of de beste kandidaten als tabel.
function marriageSection(snap) {
  const v = marriageView(snap);
  if (!v) return null;
  if (v.married) return `## ${B().marriage}\n${B().marriedTo(v.spouse ? flat(v.spouse) : null)}`;
  const rows = v.candidates.slice(0, MARRIAGES);
  return `## ${B().marriage}\n${B().marriageNote}\n\n${rows.length ? marriageMarkdown(rows) : B().marriageNone}`;
}

// Gevangen lords: eigen clanleden eerst (met losgeld), daarna één regel per vasthouder.
function captivesSection(snap) {
  const v = captivesView(snap);
  if (!v || !v.total) return null;
  const who = (r) => `${r.name}${r.clan || r.ransom ? ` (${[r.clan, r.ransom ? `ransom ${num(r.ransom)}` : null].filter(Boolean).join(', ')})` : ''}`;
  const lines = [
    ...v.own.map((r) => item(B().captiveOwn(r.name, heldText(r), r.ransom ? num(r.ransom) : null))),
    ...v.groups.map((g) => item(B().captiveGroup(g.heldBy || B().captiveUnknownHolder, g.faction, g.byYou, g.rows.map(who).join('; ')))),
  ];
  return `## ${B().captives}\n${B().captivesNote}\n\n${lines.join('\n')}`;
}

// Toernooien: één regel per stad.
function tournamentsSection(snap) {
  const v = tournamentsView(snap);
  if (!v || !v.length) return null;
  const lines = v.map((t) => item(B().tournamentLine(t.town, t.prize, t.prizeValue ? num(t.prizeValue) : null, t.hostile)));
  return `## ${B().tournaments}\n${B().tournamentsNote}\n\n${lines.join('\n')}`;
}

// Quests op aanbod als tabel, de eerste QUESTS (de mod stuurt de hoogste relatie eerst).
function issuesSection(snap) {
  const v = issuesView(snap);
  if (!v || !v.length) return null;
  const rows = v.slice(0, QUESTS);
  return `## ${B().issues(rows.length)}\n${B().issuesNote}\n\n${issuesMarkdown(rows)}`;
}

// Mentoren uit de hoofdquest: één regel per held, rol en waar hij is.
function mentorsSection(snap) {
  const v = mentorsView(snap);
  if (!v) return null;
  const lines = v.map((r) => item(`${r.name}${r.role ? ` (${r.role})` : ''}: ${r.state ? r.status : T.mentors.unknown}`));
  return `## ${T.mentors.heading}\n${lines.join('\n')}`;
}

// Aantallen per naam: "Brewery x2, Tannery", in de volgorde waarin ze binnenkomen.
function tally(names) {
  const counts = new Map();
  names.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
  return [...counts.entries()].map(([name, c]) => (c > 1 ? `${name} x${c}` : name)).join(', ');
}

// Dorpen en werkplaatsen per stad, één regel per stad, met het aantal werkplaatsen dat ik mag hebben. De eigenaar
// staat er niet bij: alleen of hij van mij is of te koop. cut: van zoveel steden (achteraan eerst) laat het
// vangnet de werkplaatsen weg, behalve die van mij.
function townsSection(v, cut) {
  if (!v || !v.rows.length) return null;
  const bare = new Set(cut ? otherShops(v).slice(-cut) : []);
  const lines = v.rows.map((t) => {
    const products = tally(t.villages.filter((x) => x.produces).map((x) => tok(x.produces)));
    const shops = (f) => tally(t.workshops.filter(f).map((w) => `${tok(w.type)}${w.price ? ` ${num(w.price)}` : ''}`));
    const extra = [t.hostile ? B().townAtWar : null, t.tournament ? B().townTournament : null].filter(Boolean).join(', ');
    const gone = bare.has(t);
    return item(B().townLine(tok(t.town), products, gone ? '' : shops((w) => !w.mine && w.forSale), gone ? '' : shops((w) => !w.mine && !w.forSale), shops((w) => w.mine), extra, gone));
  });
  const slots = v.slots ? `${B().slots(num(v.slots.owned), num(v.slots.max))}\n` : '';
  return `## ${B().towns}\n${B().townsNote}\n\n${slots}${lines.join('\n')}`;
}
// Steden met werkplaatsen die niet van mij zijn.
const otherShops = (v) => (v ? v.rows.filter((t) => t.workshops.some((w) => !w.mine)) : []);

// Een rij zonder deze velden; iets anders dan een object blijft zoals het is.
function without(x, keys) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
  return Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k)));
}

// Haalt velden uit world, en world zelf als er niets overblijft.
function dropWorld(cleaned, keys) {
  if (!cleaned.world) return;
  const rest = { ...cleaned.world };
  keys.forEach((k) => delete rest[k]);
  if (Object.keys(rest).length) cleaned.world = rest;
  else delete cleaned.world;
}

function eventLine(e) {
  const when = [plot(e.day) ? B().day(num(Math.floor(e.day))) : null, str(e.date)].filter(Boolean);
  const what = [eventText(e), eventDetail(e)].filter((x) => typeof x === 'string' && x && !looksLikeImage(x)).join(' · ');
  return item(`${when.length ? `${when.join(', ')}: ` : ''}${what}`);
}

// Kapt alle namen in de data af op max tekens; ids blijven heel, want die koppelen. Effecten van beleid mogen langer.
function clip(v, max, key = '') {
  if (typeof v === 'string') {
    if (/^(id|item|wars|date|day)$|Id$/.test(key)) return v;
    const m = key === 'secondaryEffects' ? max * 4 : max;
    return v.length > m ? `${v.slice(0, m).replace(/[\uD800-\uDBFF]$/, '')}…` : v;
  }
  if (Array.isArray(v)) return v.map((x) => clip(x, max, key));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clip(x, max, k)]));
  return v;
}

// Alles wat niet van het vangnet afhangt: de vaste secties en de opgeschoonde snapshot voor de JSON.
function prepare(s, extra) {
  const cleaned = obj(clean(s));
  const groups = clanGroups(cleaned);
  const al = alerts(s).map((a) => item(`[${a.level === 'bad' ? B().urgent : B().warning}] ${a.text}`));
  const adv = advice(s).map((a) => item(`${a.text}${a.basis ? ` (${B().basis(a.basis)})` : ''}`));
  const sess = arr(extra.sessions).slice(0, SESSIONS).reverse().map(sessionLine).filter(Boolean);
  const interest = bankInterest(s, extra.series);
  // Volgorde in de briefing. Clans, steden en events hangen van het vangnet af en staan hier als null.
  const sections = {
    attention: `## ${B().attention}\n${al.length ? al.join('\n') : B().noAttention}`,
    advice: `## ${B().advice}\n${adv.length ? `${B().adviceNote}\n${adv.join('\n')}` : B().noAdvice}`,
    finance: interest ? `## ${B().finance}\n${item(B().interest(num(interest.perDay), String(Math.round(interest.rate * 1e5) / 1e3)))}` : null,
    money: moneySection(s),
    workshops: workshopSection(s),
    unspent: unspentSection(s),
    politics: politicsSection(s),
    vassals: vassalsSection(s),
    policies: policiesSection(cleaned),
    recruit: recruitSection(s),
    tour: tourSection(s),
    targets: targetsSection(s),
    risk: riskSection(s),
    wars: warSection(s),
    armies: armiesSection(s),
    fiefs: fiefSection(s),
    marriage: marriageSection(s),
    captives: captivesSection(s),
    tournaments: tournamentsSection(s),
    issues: issuesSection(s),
    mentors: mentorsSection(s),
    route: routeSection(s),
    trade: tradeSection(s),
    towns: null,
    sessions: `## ${B().sessions(sess.length || SESSIONS)}\n${sess.length ? sess.join('\n') : B().noSessions}`,
    events: null,
    clans: null,
    notables: notablesSection(obj(cleaned.relations)),
  };
  const towns = townsView(s);

  // Wat al in een sectie staat, hoeft niet nog eens in de JSON.
  if (cleaned.relations) {
    const { lords, notables, localNotables, ...rel } = obj(cleaned.relations);
    // friends en enemies zijn de uitersten van lords; alleen wie daar niet in staat blijft.
    if (groups && groups.lords) {
      const known = new Set(arr(lords).map((l) => l.name));
      ['friends', 'enemies'].forEach((k) => {
        if (!Array.isArray(rel[k])) return;
        rel[k] = rel[k].filter((x) => !known.has(obj(x).name));
        if (!rel[k].length) delete rel[k];
      });
    }
    if (Object.keys(rel).length) cleaned.relations = rel;
    else delete cleaned.relations;
  }
  if (sections.wars) delete cleaned.warStatus;
  if (sections.fiefs && Array.isArray(cleaned.fiefs)) {
    cleaned.fiefs = cleaned.fiefs.map((f) => {
      if (!f || typeof f !== 'object' || Array.isArray(f)) return f;
      const { explain, loyaltyWhy, ...rest } = f;
      // loyaltyWhy is dezelfde lijst als explain.loyalty; zonder die opbouw blijft hij staan.
      return loyaltyWhy && !arr(obj(explain).loyalty).length ? { ...rest, loyaltyWhy } : rest;
    });
  }
  // Legers, belegeringen, lonen en punten staan in hun eigen sectie; ook 0 punten en een lege lijst zeggen dan niets meer.
  delete cleaned.armies;
  delete cleaned.sieges;
  if (Array.isArray(cleaned.members)) cleaned.members = cleaned.members.map((m) => without(m, ['unspentFocus', 'unspentAttributes', 'unspentPerks']));
  if (sections.money) {
    delete cleaned.clanParties;
    if (Array.isArray(cleaned.caravans)) cleaned.caravans = cleaned.caravans.map((c) => without(c, ['wage']));
    if (Array.isArray(cleaned.fiefs)) {
      cleaned.fiefs = cleaned.fiefs.map((f) => {
        const rest = without(f, ['income', 'garrisonWage']);
        return Array.isArray(obj(rest).villages) ? { ...rest, villages: rest.villages.map((v) => without(v, ['income'])) } : rest;
      });
    }
  }
  if (sections.workshops) delete cleaned.workshops;
  if (sections.marriage) delete cleaned.marriage;
  if (sections.captives) delete cleaned.captives;
  if (sections.mentors) delete cleaned.storyHeroes;
  if (sections.policies) {
    const active = new Set(arr(cleaned.policyInfo).filter((p) => yes(p.active)).map((p) => p.name));
    delete cleaned.policyInfo;
    if (Array.isArray(cleaned.policies) && cleaned.policies.every((p) => active.has(p))) delete cleaned.policies;
  }
  dropWorld(cleaned, [
    'trade',
    'places', // alleen voor de kaart op de site, duizenden tekens
    'workshopTypes', // alleen om omzetten door te rekenen; het voorstel staat bij het advies
    ...(groups ? ['clans'] : []),
    ...(sections.tournaments ? ['tournaments'] : []),
    ...(sections.issues ? ['issues'] : []),
    ...(towns && towns.rows.length ? ['towns', 'workshopSlots'] : []),
  ]);
  const wanderers = arr(obj(cleaned.world).wanderers);
  const best = keep(wanderers, WANDERERS, bestRoleSkill);
  const events = arr(extra.events).slice(-EVENTS).map(eventLine);

  // Voor het vangnet, minst belangrijk eerst: secties die iets herhalen of uitwerken, dan de JSON die niet over mijn
  // clan of rijk gaat. core: de rest van de JSON, alleen als er echt niets anders over is.
  const inJson = (keep_) => [
    ...Object.keys(obj(cleaned.world)).filter((k) => (k === 'kingdoms') === keep_ && k !== 'wanderers').map((k) => ['world', k]),
    ...(keep_ ? [] : ['cargo', 'roster'].filter((k) => Object.hasOwn(obj(cleaned.party), k)).map((k) => ['party', k])),
    ...Object.keys(cleaned).filter((k) => k !== 'world' && CORE.includes(k) === keep_).map((k) => [k]),
  ];
  return {
    cleaned,
    groups,
    sections,
    towns,
    events,
    wanderers: { best, total: wanderers.length },
    parts: [...SPARE.filter((k) => sections[k] || (k === 'towns' && towns && towns.rows.length)).map((k) => ({ section: k })), ...inJson(false).map((path) => ({ path }))],
    core: inJson(true).map((path) => ({ path })),
  };
}

// Secties die het vangnet als laatste redmiddel in deze volgorde weglaat.
const SPARE = ['trade', 'route', 'issues', 'tournaments', 'tour', 'recruit', 'vassals', 'politics', 'targets', 'marriage', 'captives', 'unspent', 'towns', 'policies', 'armies', 'risk', 'notables', 'workshops', 'money', 'fiefs'];
const CORE = ['key', 'hero', 'clan', 'kingdom', 'wars', 'members', 'fiefs'];
const NAMES = [40, 24];

// Het vangnet, in vaste volgorde, minst belangrijk eerst. size: hoeveel een stap hooguit kan weglaten. Een stap
// begint pas als de vorige op is. De echte upload van december haalt de eerste niet; names en verder zijn er voor een
// spel vol mods. near (eigen rijk en vijanden) en core (mijn clan) pas als al het andere weg is. Mijn doel, de
// waarschuwingen en de regel van elke clan met zijn leider vallen nooit weg.
const STEPS = [
  { key: 'far', size: (d) => (d.groups ? d.groups.far.length : 0) },
  { key: 'shops', size: (d) => otherShops(d.towns).length },
  { key: 'wanderers', size: (d) => d.wanderers.best.length },
  { key: 'events', size: (d) => d.events.length },
  { key: 'names', size: () => NAMES.length },
  { key: 'parts', size: (d) => d.parts.length },
  { key: 'near', size: (d) => (d.groups ? d.groups.near.length : 0) },
  { key: 'core', size: (d) => d.core.length },
];

const title = (p, d) => (p.path ? B().cutJson(tok(p.path.join('.')).replace(/"/g, '')) : flat((d.sections[p.section] || `## ${B().towns}`).split('\n')[0].slice(3)));

function render(d, goal, cut) {
  const { groups, sections } = d;
  const lords = new Set(groups ? [...groups.far.slice(0, cut.far), ...groups.near.slice(0, cut.near)] : []);
  const gone = [...d.parts.slice(0, cut.parts), ...d.core.slice(0, cut.core)];
  const off = new Set(gone.map((p) => p.section).filter(Boolean));
  const events = d.events.slice(cut.events);
  const shown = {
    ...sections,
    towns: townsSection(d.towns, cut.shops),
    events: `## ${B().events}\n${events.length ? events.join('\n') : B().noEvents}`,
    clans: groups ? clansSection(groups, lords) : null,
  };

  const json = { ...d.cleaned };
  const best = d.wanderers.best.slice(0, d.wanderers.best.length - cut.wanderers);
  if (d.wanderers.total) {
    if (best.length) json.world = { ...json.world, wanderers: best };
    else dropWorld(json, ['wanderers']);
  }
  gone.forEach(({ path }) => {
    if (!path) return;
    if (path.length === 1) { delete json[path[0]]; return; }
    json[path[0]] = { ...json[path[0]] };
    delete json[path[0]][path[1]];
    if (!Object.keys(json[path[0]]).length) delete json[path[0]];
  });

  // Een reeks backticks in een naam wordt \u0060: hetzelfde voor wie de JSON leest, maar nooit een nieuw codeblok.
  const code = JSON.stringify(compact(json)).replace(/`{3,}/g, (m) => '\\u0060'.repeat(m.length));
  const list = (parts) => parts.map((p) => title(p, d)).join(', ');
  const cuts = [
    cut.far ? B().cutFar(cut.far, groups.lords) : null,
    cut.shops ? B().cutShops(cut.shops) : null,
    cut.wanderers ? (best.length ? B().wanderersTrimmed(best.length, d.wanderers.total) : B().cutWanderers(d.wanderers.total)) : null,
    cut.events ? B().cutEvents(cut.events, d.events.length) : null,
    cut.names ? B().cutNames(NAMES[cut.names - 1]) : null,
    cut.parts ? B().cutParts(list(d.parts.slice(0, cut.parts))) : null,
    cut.near ? B().cutLords(cut.near, groups.lords) : null,
    cut.core ? B().cutCore(list(d.core.slice(0, cut.core))) : null,
  ].filter(Boolean).map((x) => `- ${x}`);
  const note = [B().stateNote, !cut.wanderers && best.length < d.wanderers.total ? B().wanderersTrimmed(best.length, d.wanderers.total) : null].filter(Boolean).join('\n');

  return `${[
    B().intro.join('\n'),
    `## ${B().goal}\n${goal}`,
    cuts.length ? `## ${B().cut}\n${cuts.join('\n')}` : null,
    ...Object.keys(shown).filter((k) => !off.has(k)).map((k) => shown[k]),
    `## ${B().state}\n${note}\n\`\`\`json\n${code}\n\`\`\``,
  ].filter(Boolean).join('\n\n')}\n`;
}

// snap: de snapshot van de gekozen campagne. notes: de tekst uit het notitieveld (ook niet-opgeslagen; het veld en
// de dienst nemen hooguit 20.000 tekens, en die gaan altijd heel mee).
// extra.sessions: de sessiesamenvattingen van deze campagne (nieuwste eerst, zoals de app ze heeft).
// extra.events: de events van de huidige sessie.
// extra.series: de dagpunten van de huidige sessie (voor de geschatte bankrente).
export function briefing(snap, notes, extra = {}) {
  const s = obj(snap);
  const goal = typeof notes === 'string' && notes.trim() ? notes.trim() : B().noGoal;
  // Per lengte van de namen één keer voorbereiden; 0 is ongekort.
  const ready = [];
  const data = (names) => {
    if (!ready[names]) ready[names] = names ? prepare(clip(s, NAMES[names - 1]), clip(obj(extra), NAMES[names - 1])) : prepare(s, extra);
    return ready[names];
  };
  const cut = Object.fromEntries(STEPS.map((x) => [x.key, 0]));
  const text = () => render(data(cut.names), goal, cut);

  let out = text();
  if (out.length <= MAX) return out;
  // Eerst hele stappen weg tot het past, dan van achteren naar voren terugzetten wat er nog bij kan: per stap het
  // kleinste aantal dat ook past.
  let last = -1;
  while (out.length > MAX && last < STEPS.length - 1) {
    last += 1;
    cut[STEPS[last].key] = STEPS[last].size(data(cut.names));
    if (cut[STEPS[last].key]) out = text();
  }
  if (out.length > MAX) return out;
  for (let i = last; i >= 0; i -= 1) {
    const { key } = STEPS[i];
    let low = 0;
    let high = cut[key];
    while (low < high) {
      cut[key] = Math.floor((low + high) / 2);
      const next = text();
      if (next.length <= MAX) { high = cut[key]; out = next; } else low = cut[key] + 1;
    }
    cut[key] = high;
  }
  return out;
}
