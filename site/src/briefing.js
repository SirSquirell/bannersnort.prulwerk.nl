// De briefing voor een eigen gesprek met Claude of ChatGPT: platte tekst, zonder React.
// De site praat zelf met geen enkel taalmodel; de speler plakt deze tekst in zijn eigen chat.
// Alles komt uit de upload van de gekozen campagne en wat de app al geladen heeft. Er wordt
// niets extra opgehaald. Gamedata gaat als tekst mee, ook namen van culturen of facties uit mods:
// elke regel met gamedata gaat door item(), de tabellen door cell() en de rest zit in de JSON. Alleen
// de notities van de speler zelf mogen meerdere regels houden.
import { T } from './text.js';
import { obj, arr, str, isNum, plot, yes, plural } from './format.js';
import { alerts, advice, warInfo, eventText, eventDetail, explainView, warStatusView, bankInterest } from './model.js';
import { bestRoleSkill } from './companions.js';
import { kingdomPolitics } from './politics.js';
import { recruitTargets, whereText } from './recruit.js';
import { recruitTour } from './tour.js';
import { warTargets } from './wartargets.js';
import { flat, lordsMarkdown, notablesMarkdown, tradeMarkdown, routeMarkdown, marriageMarkdown, issuesMarkdown } from './tables.js';
import { marriageView, captivesView, heldText, tournamentsView, issuesView, townsView, mentorsView } from './extras.js';
import { tradeView } from './trade.js';
import { tradeRoute, routeNotes } from './route.js';

// Doel: onder ~120.000 tekens. Sinds 5 december gaan alle heren en notabelen mee (Mathijs wil dat het
// model de volledige tabel ziet); als Markdown-tabel kost een echt spel met 600 heren zo'n 45.000
// tekens, een derde van dezelfde lijst als JSON. Dat past nog in Claude en ChatGPT.
const MAX = 120000;
// Laatste 30 events, altijd: een sessie kan er 400 hebben, en het verloop van eerdere sessies
// staat al in de sessiesamenvattingen.
const EVENTS = 30;
const SESSIONS = 5;
// relations.lords (tot 600 in de mod) en relations.notables (tot 200) gaan nooit meer ingekort mee:
// ze staan als Markdown-tabel in een eigen sectie (zie relationsSection) en niet in de JSON.
// Vangnet, alleen als de briefing dan nog te lang is: world.clans (tot 200) inkorten tot de relevantste.
const TRIMS = [null, { clans: 40 }, { clans: 15 }];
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
// spel), dus samen onder 9.000 tekens, ook bij 200 clans in world.clans. De volledige lijst staat nog in de JSON (world.clans), die TRIMS inkort.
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

// Sorteert op een rang (laag eerst) en daarbinnen op een maat (hoog eerst), en houdt de eerste max.
function keep(list, max, rank, measure) {
  if (!Array.isArray(list) || list.length <= max) return list;
  return list
    .map((x, i) => ({ x, i, r: rank(obj(x)), m: measure(obj(x)) }))
    .sort((a, b) => a.r - b.r || b.m - a.m || a.i - b.i)
    .slice(0, max)
    .map((e) => e.x);
}

// Relevant: de eigen clan, dan clans van het eigen rijk, dan van rijken in oorlog met je rijk, dan de
// rest. Daarbinnen de sterkste clan.
function trim(snap, limits) {
  if (!limits) return snap;
  const c = obj(snap.clan);
  const myKid = str(c.kingdomId);
  const myKname = str(obj(snap.kingdom).name) || str(c.kingdom);
  const mine = (x) => (myKid && str(x.kingdomId) ? x.kingdomId === myKid : Boolean(myKname) && x.kingdom === myKname);
  const warNames = new Set(warInfo(snap).mine.map((w) => w.name));
  const myK = arr(obj(snap.world).kingdoms).find((k) => myKid && k.id === myKid);
  const warIds = new Set(myK && Array.isArray(myK.wars) ? myK.wars.filter((x) => typeof x === 'string') : []);
  const atWar = (x) => yes(x.atWarWithYou) || (str(x.kingdom) && warNames.has(x.kingdom)) || (str(x.kingdomId) && warIds.has(x.kingdomId));

  const clanRank = (x) => (yes(x.isPlayer) ? 0 : mine(x) ? 1 : atWar(x) ? 2 : 3);

  const out = { ...snap };
  const world = obj(snap.world);
  if (Array.isArray(world.clans)) {
    out.world = { ...world, clans: keep(world.clans, limits.clans, clanRank, (x) => (isNum(x.strength) ? x.strength : -1)) };
  }
  return out;
}

const B = () => T.plans.brief;

// Eén regel met gamedata als lijstpunt. flat (tables.js) haalt regeleinden en codeblokken weg; een #
// vooraan krijgt een \, want "- # x" leest in Markdown nog als kop binnen het lijstpunt.
const item = (text) => `- ${flat(text).replace(/^#/, '\\#')}`;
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

// Alle heren en notabelen als Markdown-tabel, dezelfde als "Copy table" op Realm, plus de notabelen in de
// nederzetting waar de speler nu is (met hun rekruten). null zonder lijsten (oude mod: alleen friends en
// enemies, die blijven in de JSON).
function relationsSection(rel) {
  const lords = Array.isArray(rel.lords) ? rel.lords.filter((x) => obj(x) === x && str(x.name)) : null;
  const notables = Array.isArray(rel.notables) ? rel.notables.filter((x) => obj(x) === x && str(x.name)) : null;
  const local = Array.isArray(rel.localNotables) ? rel.localNotables.filter((x) => obj(x) === x && str(x.name)) : null;
  if (!lords && !notables && !local) return null;
  const parts = [`## ${B().relations}`, B().relationsNote];
  if ([notables, local].some((l) => l && l.some((x) => Array.isArray(x.recruits) && x.recruits.length))) parts.push(B().recruitsNote);
  if (lords) parts.push(`### ${B().lords(lords.length)}\n${lordsMarkdown(lords)}`);
  if (notables) parts.push(`### ${B().notables(notables.length)}\n${notablesMarkdown(notables)}`);
  if (local && local.length) parts.push(`### ${B().localNotables(local.length)}\n${notablesMarkdown(local)}`);
  return parts.join('\n\n');
}

// Getal met teken voor de opbouw van een leengoed: "+0.4", "-1", "0".
const sg = (v) => `${v > 0 ? '+' : ''}${num(v)}`;

// Opbouw van loyaliteit, veiligheid, voedsel, welvaart en militie per leengoed, als platte regels
// (de tooltips uit het spel). null zonder explain (oude mod). Elke regel gaat door item().
function fiefSection(snap) {
  const lines = [];
  arr(snap.fiefs).filter((f) => str(f.name)).forEach((f) => {
    explainView(f).forEach((e) => {
      lines.push(item(B().fiefLine(f.name, T.fief.explainKinds[e.key], sg(e.total), e.lines.map((r) => `${r.name} ${sg(r.value)}`).join(', '))));
    });
  });
  return lines.length ? [`## ${B().fiefs}`, B().fiefsNote, lines.join('\n')].join('\n\n') : null;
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

// Clans to invite (recruit.js), alleen voor de vorst: dezelfde groepen en volgorde als de kaart op Realm.
// null als de kaart er niet is; ook geen sectie als er geen enkele kandidaat is.
function recruitSection(snap) {
  const r = recruitTargets(snap);
  if (!r || !r.count) return null;
  const R = T.recruit;
  const val = (v) => (plot(v) ? num(v) : '');
  const sgn = (v) => (plot(v) ? `${v > 0 ? '+' : ''}${num(v)}` : '');
  const parts = [`## ${B().recruit}`, r.hasDefect ? `${B().recruitNote} ${B().recruitDefectNote}` : B().recruitNote];
  r.groups.forEach((g) => {
    const rows = g.clans.slice(0, RECRUITS);
    const lines = rows.map((c) => item(B().recruitClan(c.name, c.kingdom, val(c.tier), plot(c.fiefs) ? plural(c.fiefs, 'fief') : '', val(c.strength), c.leader, sgn(c.leaderRelation),
      g.key === 'vassals' ? sgn(c.withRuler) : '', c.atWar, whereText(c), c.canDefect)));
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

// War targets (wartargets.js), dezelfde volgorde als de kaart op Realm. Tribute staat al in warSection.
function targetsSection(snap) {
  const v = warTargets(snap);
  if (!v) return null;
  const W = T.targets;
  const val = (x) => (x === null ? '' : num(x));
  const lines = v.rows.map((k) => {
    const names = [...k.enemies.map((e) => e.name), k.unknown ? W.unknownN(k.unknown, String(k.unknown)) : null].filter(Boolean).join(' and ');
    const force = k.enemyStrength === null ? '' : ` (${k.partial ? W.togetherSome(num(k.enemyStrength)) : W.together(num(k.enemyStrength))})`;
    return item(B().targetLine(k.name, k.atWar, val(k.strength), val(k.share), k.fiefs === null ? '' : plural(k.fiefs, 'fief'), names ? names + force : ''));
  });
  return `## ${B().targets}\n${B().targetsNote(val(v.strength))}\n\n${lines.join('\n')}`;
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

// Dorpen en werkplaatsen per stad, één regel per stad, met het aantal werkplaatsen dat ik mag hebben.
function townsSection(snap) {
  const v = townsView(snap);
  if (!v || !v.rows.length) return null;
  const lines = v.rows.map((t) => {
    const counts = new Map();
    t.villages.forEach((x) => { if (x.produces) counts.set(x.produces, (counts.get(x.produces) || 0) + 1); });
    const products = [...counts.entries()].map(([name, c]) => (c > 1 ? `${name} x${c}` : name)).join(', ');
    const shops = t.workshops.map((w) => B().workshopBit(w.type, w.owner, w.mine, w.forSale, w.price ? num(w.price) : null)).join(', ');
    const extra = [t.hostile ? B().townAtWar : null, t.tournament ? B().townTournament : null].filter(Boolean).join(', ');
    return item(B().townLine(t.town, products, shops, extra));
  });
  const slots = v.slots ? `${B().slots(num(v.slots.owned), num(v.slots.max))}\n` : '';
  return `## ${B().towns}\n${B().townsNote}\n\n${slots}${lines.join('\n')}`;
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

// snap: de snapshot van de gekozen campagne. notes: de tekst uit het notitieveld (ook niet-opgeslagen).
// extra.sessions: de sessiesamenvattingen van deze campagne (nieuwste eerst, zoals de app ze heeft).
// extra.events: de events van de huidige sessie.
// extra.series: de dagpunten van de huidige sessie (voor de geschatte bankrente).
export function briefing(snap, notes, extra = {}) {
  const s = obj(snap);
  const goal = typeof notes === 'string' && notes.trim() ? notes.trim() : B().noGoal;

  const al = alerts(s).map((a) => item(`[${a.level === 'bad' ? B().urgent : B().warning}] ${a.text}`));
  const adv = advice(s).map((a) => item(`${a.text}${a.basis ? ` (${B().basis(a.basis)})` : ''}`));
  const sess = arr(extra.sessions).slice(0, SESSIONS).reverse().map(sessionLine).filter(Boolean);
  const events = arr(extra.events).slice(-EVENTS).map(eventLine);
  const marriage = marriageSection(s);
  const captives = captivesSection(s);
  const tournaments = tournamentsSection(s);
  const issues = issuesSection(s);
  const mentors = mentorsSection(s);
  const towns = townsSection(s);
  const interest = bankInterest(s, extra.series);

  const head = [
    B().intro.join('\n'),
    `## ${B().goal}\n${goal}`,
    `## ${B().attention}\n${al.length ? al.join('\n') : B().noAttention}`,
    `## ${B().advice}\n${adv.length ? `${B().adviceNote}\n${adv.join('\n')}` : B().noAdvice}`,
    interest ? `## ${B().finance}\n${item(B().interest(num(interest.perDay), String(Math.round(interest.rate * 1e5) / 1e3)))}` : null,
    politicsSection(s),
    recruitSection(s),
    tourSection(s),
    targetsSection(s),
    warSection(s),
    fiefSection(s),
    marriage,
    captives,
    tournaments,
    issues,
    mentors,
    routeSection(s),
    tradeSection(s),
    towns,
    `## ${B().sessions(sess.length || SESSIONS)}\n${sess.length ? sess.join('\n') : B().noSessions}`,
    `## ${B().events}\n${events.length ? events.join('\n') : B().noEvents}`,
  ].filter(Boolean).join('\n\n');

  const relSection = relationsSection(obj(s.relations));
  const cleaned = obj(clean(s));
  // De tabellen staan al in relSection; dubbel in de JSON zou de lengte verdubbelen.
  if (relSection && cleaned.relations) {
    const { lords, notables, localNotables, ...restRel } = cleaned.relations;
    if (Object.keys(restRel).length) cleaned.relations = restRel;
    else delete cleaned.relations;
  }
  // Dezelfde regels: de oorlogsstand en de opbouw per leengoed staan al in hun eigen sectie.
  if (warSection(s)) delete cleaned.warStatus;
  if (fiefSection(s) && Array.isArray(cleaned.fiefs)) {
    cleaned.fiefs = cleaned.fiefs.map((f) => {
      if (!f || typeof f !== 'object' || Array.isArray(f)) return f;
      const { explain, ...rest } = f;
      return rest;
    });
  }
  if (cleaned.world && Object.hasOwn(cleaned.world, 'trade')) {
    const { trade, ...restWorld } = cleaned.world;
    if (Object.keys(restWorld).length) cleaned.world = restWorld;
    else delete cleaned.world;
  }
  // Ook de blokken van a0.5.0 staan al in hun eigen sectie.
  if (marriage) delete cleaned.marriage;
  if (captives) delete cleaned.captives;
  if (tournaments) dropWorld(cleaned, ['tournaments']);
  if (issues) dropWorld(cleaned, ['issues']);
  if (mentors) delete cleaned.storyHeroes;
  if (towns) dropWorld(cleaned, ['towns', 'workshopSlots']);
  const allWanderers = obj(cleaned.world).wanderers;
  const wanderersCut = Array.isArray(allWanderers) && allWanderers.length > WANDERERS;
  if (wanderersCut) cleaned.world = { ...cleaned.world, wanderers: keep(allWanderers, WANDERERS, () => 0, bestRoleSkill) };
  const full = JSON.stringify(cleaned);
  let out = '';
  for (let i = 0; i < TRIMS.length; i += 1) {
    const json = i ? JSON.stringify(trim(cleaned, TRIMS[i])) : full;
    const remarks = [
      wanderersCut ? B().wanderersTrimmed(WANDERERS, allWanderers.length) : null,
      json !== full ? B().trimmed : null,
    ].filter(Boolean).map((x) => `${x}\n`).join('');
    out = `${head}\n\n${relSection ? `${relSection}\n\n` : ''}## ${B().state}\n${remarks}\`\`\`json\n${json}\n\`\`\`\n`;
    if (out.length <= MAX) break;
  }
  return out;
}
