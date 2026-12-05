// De briefing voor een eigen gesprek met Claude of ChatGPT: platte tekst, zonder React.
// De site praat zelf met geen enkel taalmodel; de speler plakt deze tekst in zijn eigen chat.
// Alles komt uit de upload van de gekozen campagne en wat de app al geladen heeft. Er wordt
// niets extra opgehaald. Gamedata gaat als tekst mee, ook namen van culturen of facties uit mods.
import { T } from './text.js';
import { obj, arr, str, isNum, plot, yes } from './format.js';
import { alerts, advice, warInfo, eventText, eventDetail } from './model.js';
import { bestRoleSkill } from './companions.js';

// Doel: onder ~40.000 tekens, zodat de briefing in elke chat past en het model hem helemaal leest.
const MAX = 40000;
// Laatste 30 events, altijd: een sessie kan er 400 hebben, en het verloop van eerdere sessies
// staat al in de sessiesamenvattingen.
const EVENTS = 30;
const SESSIONS = 5;
// Daarna, alleen als de briefing te lang is: relations.lords (tot 600 in de mod),
// relations.notables (tot 200) en world.clans (tot 200) inkorten tot de relevantste. Die lijsten
// zijn in een echt spel verreweg het grootst; de rest van de snapshot is klein of al begrensd.
const TRIMS = [null, { lords: 60, clans: 40, notables: 30 }, { lords: 25, clans: 15, notables: 10 }];
// world.wanderers (alle nog niet geworven wanderers in de wereld, ~150 in een echt spel, elk met zes
// skills) gaat altijd terug naar de 20 relevantste, ook als de briefing kort genoeg is: relevant is
// de hoogste waarde in een van de rolskills (Steward, Medicine, Engineering, Scouting, Leadership,
// Tactics; zie ROLE_SKILL_IDS in companions.js). Meer dan 20 helpt het model niet bij de vraag wie
// je moet werven, en zo blijft er ruimte voor de rest.
const WANDERERS = 20;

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
const absRel = (x) => (isNum(x.relation) ? Math.abs(x.relation) : -1);

// Sorteert op een rang (laag eerst) en daarbinnen op een maat (hoog eerst), en houdt de eerste max.
function keep(list, max, rank, measure) {
  if (!Array.isArray(list) || list.length <= max) return list;
  return list
    .map((x, i) => ({ x, i, r: rank(obj(x)), m: measure(obj(x)) }))
    .sort((a, b) => a.r - b.r || b.m - a.m || a.i - b.i)
    .slice(0, max)
    .map((e) => e.x);
}

// Relevant: vorsten en clanleiders van het eigen rijk, dan clanleiders van rijken in oorlog met je
// rijk, dan de rest van het eigen rijk, dan andere clanleiders. Daarbinnen de sterkste relatie.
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

  const lordRank = (x) => {
    if (yes(x.isRuler) || (yes(x.isClanLeader) && mine(x))) return 0;
    if (yes(x.isClanLeader) && atWar(x)) return 1;
    if (mine(x)) return 2;
    if (yes(x.isClanLeader)) return 3;
    return 4;
  };
  const clanRank = (x) => (yes(x.isPlayer) ? 0 : mine(x) ? 1 : atWar(x) ? 2 : 3);

  const out = { ...snap };
  const rel = obj(snap.relations);
  const world = obj(snap.world);
  if (Array.isArray(rel.lords) || Array.isArray(rel.notables)) {
    out.relations = { ...rel, lords: keep(rel.lords, limits.lords, lordRank, absRel), notables: keep(rel.notables, limits.notables, () => 0, absRel) };
  }
  if (Array.isArray(world.clans)) {
    out.world = { ...world, clans: keep(world.clans, limits.clans, clanRank, (x) => (isNum(x.strength) ? x.strength : -1)) };
  }
  return out;
}

const B = () => T.plans.brief;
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
  return line ? `- ${line}` : null;
}

function eventLine(e) {
  const when = [plot(e.day) ? B().day(num(Math.floor(e.day))) : null, str(e.date)].filter(Boolean);
  const what = [eventText(e), eventDetail(e)].filter((x) => typeof x === 'string' && x && !looksLikeImage(x)).join(' · ');
  return `- ${when.length ? `${when.join(', ')}: ` : ''}${what}`;
}

// snap: de snapshot van de gekozen campagne. notes: de tekst uit het notitieveld (ook niet-opgeslagen).
// extra.sessions: de sessiesamenvattingen van deze campagne (nieuwste eerst, zoals de app ze heeft).
// extra.events: de events van de huidige sessie.
export function briefing(snap, notes, extra = {}) {
  const s = obj(snap);
  const goal = typeof notes === 'string' && notes.trim() ? notes.trim() : B().noGoal;

  const al = alerts(s).map((a) => `- [${a.level === 'bad' ? B().urgent : B().warning}] ${a.text}`);
  const adv = advice(s).map((a) => `- ${a.text}${a.basis ? ` (${B().basis(a.basis)})` : ''}`);
  const sess = arr(extra.sessions).slice(0, SESSIONS).reverse().map(sessionLine).filter(Boolean);
  const events = arr(extra.events).slice(-EVENTS).map(eventLine);

  const head = [
    B().intro.join('\n'),
    `## ${B().goal}\n${goal}`,
    `## ${B().attention}\n${al.length ? al.join('\n') : B().noAttention}`,
    `## ${B().advice}\n${adv.length ? `${B().adviceNote}\n${adv.join('\n')}` : B().noAdvice}`,
    `## ${B().sessions(sess.length || SESSIONS)}\n${sess.length ? sess.join('\n') : B().noSessions}`,
    `## ${B().events}\n${events.length ? events.join('\n') : B().noEvents}`,
  ].join('\n\n');

  const cleaned = obj(clean(s));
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
    out = `${head}\n\n## ${B().state}\n${remarks}\`\`\`json\n${json}\n\`\`\`\n`;
    if (out.length <= MAX) break;
  }
  return out;
}
