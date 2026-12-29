// Wie past bij welke rol: rangschikken op skills, voor Clan (Governors en Roles) en de briefing.
// Pure functies zonder React. Alles leest onbetrouwbare data en geeft platte waarden of tekst terug.
//
// Skills komen als [{ id, name, value }]. `id` is de vaste SkillObject.StringId uit het spel
// (bijvoorbeeld "Steward"); `name` is vertaald in de taal van de speler. We matchen op `id`. Een
// oude mod stuurt geen `id`: dan matchen we op `name`, wat alleen werkt als het spel in het Engels
// staat. Beide worden genormaliseerd (kleine letters, alleen letters en cijfers), zodat "One Handed"
// en "OneHanded" dezelfde sleutel geven. Een onbekende id (skill uit een mod) matcht niets en valt
// stil weg.
import { T } from './text.js';
import { isNum, plot, obj, arr, str, yes } from './format.js';

// Rollen en de skill waarop ze rangschikken; bij Party leader beslist Tactics bij gelijke Leadership.
export const ROLE_SKILLS = [
  { key: 'steward', skills: ['Steward'] },
  { key: 'surgeon', skills: ['Medicine'] },
  { key: 'engineer', skills: ['Engineering'] },
  { key: 'scout', skills: ['Scouting'] },
  { key: 'leader', skills: ['Leadership', 'Tactics'] },
];
// Alle skills die voor een rol tellen; de briefing kort de wanderers hierop in.
export const ROLE_SKILL_IDS = ['Steward', 'Medicine', 'Engineering', 'Scouting', 'Leadership', 'Tactics'];
const TOP = 3;

const norm = (v) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9]/g, '') : '');
const skillKey = (s) => norm(str(s.id) || str(s.name));

// Sleutel → { value, name }. Bij een dubbele sleutel telt de hoogste waarde.
function skillMap(...lists) {
  const map = new Map();
  lists.forEach((list) => arr(list).forEach((s) => {
    const k = skillKey(s);
    if (!k || !plot(s.value)) return;
    const cur = map.get(k);
    if (!cur || s.value > cur.value) map.set(k, { value: s.value, name: str(s.name) });
  }));
  return map;
}

// Skills van een clanlid. Voor de hoofdheld ook hero.skills: die lijst kan vollediger zijn.
function memberSkills(m, snap) {
  return skillMap(m.skills, yes(m.isMain) ? obj(snap.hero).skills : null);
}

// Naam van een skill zoals het spel hem noemt (uit de data), anders de Engelse naam van de site.
export function skillLabel(snap, id) {
  const k = norm(id);
  const lists = [obj(snap.hero).skills, ...arr(snap.members).map((m) => m.skills), ...arr(obj(snap.world).wanderers).map((w) => w.skills)];
  for (const list of lists) {
    const hit = arr(list).find((s) => skillKey(s) === k && str(s.name));
    if (hit) return hit.name;
  }
  return Object.hasOwn(T.companions.skills, id) ? T.companions.skills[id] : id;
}

// Hoogste waarde in een van de rolskills; -1 als er geen is. Voor de briefing.
export function bestRoleSkill(x) {
  const map = skillMap(obj(x).skills);
  let best = -1;
  ROLE_SKILL_IDS.forEach((id) => { const s = map.get(norm(id)); if (s && s.value > best) best = s.value; });
  return best;
}

// Wat een clanlid nu doet, als korte tekst. Gevangen gaat voor alles.
export function doing(m) {
  if (yes(m.prisoner)) return { text: T.companions.prisoner, tone: 'down' };
  if (str(m.governorOf)) return { text: T.companions.governorOf(m.governorOf) };
  if (yes(m.leadsParty) && str(m.party)) return { text: T.companions.leads(m.party) };
  if (str(m.party)) return { text: T.companions.inParty(m.party) };
  if (str(m.settlement)) return { text: T.companions.inSettlement(m.settlement) };
  return null;
}

// Kandidaat in een vaste vorm, voor clanleden en wanderers.
function candidate(x, map, ids, focus, source) {
  const k = ids.map(norm);
  const first = map.get(k[0]);
  const second = k[1] ? map.get(k[1]) : null;
  return {
    name: str(x.name) || T.dash,
    value: first ? first.value : null,
    second: second ? second.value : null,
    focus: focus ? focus.get(k[0]) : undefined,
    you: source === 'clan' && yes(x.isMain),
    doing: source === 'clan' ? doing(x) : null,
    culture: str(x.culture),
    cultureId: str(x.cultureId),
    settlement: str(x.settlement),
    price: isNum(x.price) && x.price >= 0 ? x.price : null,
    level: isNum(x.level) ? x.level : null,
    governorOf: str(x.governorOf),
    leads: yes(x.leadsParty),
    source,
  };
}

function focusMap(m) {
  if (!Array.isArray(m.focus)) return null;
  const map = new Map();
  arr(m.focus).forEach((f) => { const k = skillKey(f); if (k && plot(f.value)) map.set(k, f.value); });
  return map;
}

// Sorteert op de eerste skill (hoog eerst), dan de tweede, dan de volgorde uit de data.
// Wie de eerste skill niet heeft staan, telt niet mee: de mod stuurt soms alleen de hoogste skills,
// dus een ontbrekende waarde is onbekend en geen nul.
function ranked(pool, ids, top) {
  const k0 = norm(ids[0]);
  return pool
    .filter((p) => p.map.has(k0))
    .map((p, i) => ({ p, c: candidate(p.x, p.map, ids, p.focus, p.source), i }))
    .sort((a, b) => b.c.value - a.c.value || (isNum(b.c.second) ? b.c.second : -1) - (isNum(a.c.second) ? a.c.second : -1) || a.i - b.i)
    .slice(0, top);
}
const rank = (pool, ids, top) => ranked(pool, ids, top).map((e) => e.c);

function clanPool(snap, filter) {
  return arr(snap.members)
    .filter((m) => !yes(m.isChild) && str(m.name) && filter(m))
    .map((m) => ({ x: m, map: memberSkills(m, snap), focus: focusMap(m), source: 'clan' }));
}

function wandererPool(snap) {
  return arr(obj(snap.world).wanderers)
    .filter((w) => str(w.name))
    .map((w) => ({ x: w, map: skillMap(w.skills), focus: null, source: 'wanderer' }));
}

// Heeft de upload een lijst wanderers? Een oude mod stuurt het veld niet.
export const hasWanderers = (snap) => Array.isArray(obj(snap.world).wanderers);

// Per rol de top 3 uit de clan (geen kinderen; jijzelf telt mee, gevangenen ook, gemarkeerd) en
// de top 3 wanderers. Een rol waarin de party-leider zelf kan staan, dus de speler hoort erbij.
export function roleView(snap) {
  const clan = clanPool(snap, () => true);
  const wand = wandererPool(snap);
  return ROLE_SKILLS.map((r) => ({
    key: r.key,
    skills: r.skills.map((id) => skillLabel(snap, id)),
    clan: rank(clan, r.skills, TOP),
    wanderers: rank(wand, r.skills, TOP),
  }));
}

// Per clanlid de rol waar hij het dichtst bij zit, voor Clan > People: Map van lid naar { key, skill, value, best, behind, focus, room }. Dezelfde top 3
// als Roles, en alleen wie minder dan CLEARLY achter de beste zit. Wie niets meer mist (de beste, met alle focus) staat er niet in.
// Met focus te verdelen gaat een skill waar nog focus bij kan voor; daarna het kleinste verschil, dan de hoogste waarde.
// Verder gaat het advies niet: de waarde van de attributen, wat een perk doet en hoe snel iemand leert staan niet in de data.
export const FOCUS_MAX = 5;
export function closestRoles(snap) {
  const pool = clanPool(snap, () => true);
  const all = new Map();
  ROLE_SKILLS.forEach((r) => {
    const list = ranked(pool, r.skills, TOP);
    list.forEach(({ p, c }) => {
      const behind = list[0].c.value - c.value;
      const focus = p.focus ? c.focus || 0 : null;
      const room = focus === null ? null : Math.max(0, FOCUS_MAX - focus);
      if (behind >= CLEARLY || (!behind && !room) || p.x.state === 'Dead') return;
      const best = c === list[0].c ? null : list[0].c.name;
      if (!all.has(p.x)) all.set(p.x, []);
      all.get(p.x).push({ key: r.key, skill: skillLabel(snap, r.skills[0]), value: c.value, best, behind, focus, room });
    });
  });
  return new Map([...all].map(([m, list]) => {
    const fits = (o) => Boolean(plot(m.unspentFocus) && m.unspentFocus >= 1 && o.room);
    return [m, list.sort((a, b) => fits(b) - fits(a) || a.behind - b.behind || b.value - a.value)[0]];
  }));
}

/* ---------------------------------------------------------------- governors */

// Grenzen van het spel en de site; ook de waarschuwingen in model.js gebruiken ze.
export const LOYALTY_REBEL = 25;
export const LOYALTY_LOW = 50;

// Een leengoed zit in de problemen als het onder LOYALTY_REBEL staat, of onder LOYALTY_LOW en daalt.
export const inTrouble = (f) => isNum(f.loyalty) && f.loyalty < LOYALTY_LOW
  && (f.loyalty < LOYALTY_REBEL || (isNum(f.loyaltyChange) && f.loyaltyChange < 0));

// De posten van de loyaliteit (explain.loyalty, bij een oudere upload loyaltyWhy): negatieve eerst met de
// ergste bovenaan, dan de positieve.
export function loyaltyWhy(f) {
  const good = (v) => arr(v).filter((r) => str(r.name) && plot(r.value));
  const full = good(obj(f.explain).loyalty);
  const list = full.length ? full : good(f.loyaltyWhy);
  const neg = list.filter((r) => r.value < 0).sort((a, b) => a.value - b.value);
  const rest = list.filter((r) => r.value >= 0).sort((a, b) => b.value - a.value);
  return [...neg, ...rest].map((r) => ({ name: r.name, value: r.value }));
}

const STEWARD = norm('Steward');
const stewardOf = (p) => (p.map.has(STEWARD) ? p.map.get(STEWARD).value : null);
export const sameCulture = (x, f) => Boolean(str(x.cultureId)) && x.cultureId === f.cultureId;
// Een oude mod stuurt het veld `governor` niet: dan is onbekend of er iemand zit.
export const noGovernor = (f) => 'governor' in f && !str(f.governor);
const byLoyalty = (a, b) => (isNum(b.loyalty) - isNum(a.loyalty)) || (isNum(a.loyalty) ? a.loyalty - b.loyalty : 0);

// De beste kandidaat uit de pool voor dit leengoed. Onder LOYALTY_LOW gaat de cultuur van het leengoed voor;
// daarna wie niets leidt voor wie een party of karavaan leidt; daarna de hoogste Steward. Zonder bekende Steward
// telt iemand alleen mee op cultuur.
function pickGovernor(pool, f) {
  const low = isNum(f.loyalty) && f.loyalty < LOYALTY_LOW;
  const list = pool
    .map((p) => ({ p, culture: low && sameCulture(p.x, f), free: !yes(p.x.leadsParty), steward: stewardOf(p) }))
    .filter((c) => c.culture || c.steward !== null)
    .sort((a, b) => b.culture - a.culture || b.free - a.free || (b.steward ?? -1) - (a.steward ?? -1));
  if (!list.length) return null;
  const [c] = list;
  return { p: c.p, why: c.culture ? 'culture' : c.free ? 'free' : 'left' };
}

// Alleen een duidelijk betere, vrije kandidaat vervangt een governor: wel de cultuur van het leengoed waar de
// governor die niet heeft, of bij gelijke stand minstens CLEARLY Steward meer. Weten we te weinig, dan niet.
const CLEARLY = 50;
function clearlyBetter(p, gov, f) {
  if (!gov || yes(p.x.leadsParty)) return false;
  const mine = sameCulture(p.x, f);
  if (mine !== sameCulture(gov.x, f)) return mine && Boolean(str(gov.x.cultureId));
  const a = stewardOf(p);
  const b = stewardOf(gov);
  return a !== null && b !== null && a - b >= CLEARLY;
}

// Eén voorstel per leengoed, en iedereen hooguit één keer: Map van leengoed naar { clan, wanderer }. Clan >
// Governors en het advies op Now, Realm en in de briefing lezen allebei deze uitkomst.
// Volgorde: eerst de leengoederen zonder governor, de laagste loyaliteit voorop; daarna die met een governor die in de
// problemen zitten, alleen met een duidelijk betere kandidaat. Uit de clan niet: de speler zelf (het spel staat dat
// niet toe), kinderen, gevangenen, doden en wie al ergens governor is.
export function governorPlan(snap) {
  const fiefs = arr(snap.fiefs);
  const all = clanPool(snap, () => true);
  // Een oude mod zet governorOf niet bij het lid; dan telt de naam bij het leengoed.
  const linked = new Set(all.filter((p) => str(p.x.governorOf)).map((p) => p.x.name));
  const named = new Set(fiefs.map((f) => str(f.governor)).filter((nm) => nm && !linked.has(nm)));
  let clan = all.filter(({ x }) => !yes(x.isMain) && !yes(x.prisoner) && !str(x.governorOf) && !named.has(x.name) && x.state !== 'Dead');
  // Wanderers zonder bekende Steward tellen niet mee: je betaalt voor ze.
  let wanderers = wandererPool(snap).filter((p) => stewardOf(p) !== null);
  const plan = new Map();
  const give = (f, ok) => {
    const c = pickGovernor(clan.filter(ok), f);
    const w = pickGovernor(wanderers.filter(ok), f);
    if (c) clan = clan.filter((p) => p !== c.p);
    if (w) wanderers = wanderers.filter((p) => p !== w.p);
    const shape = (r) => (r ? { ...candidate(r.p.x, r.p.map, ['Steward'], r.p.focus, r.p.source), why: r.why } : null);
    plan.set(f, { clan: shape(c), wanderer: shape(w) });
  };
  fiefs.filter(noGovernor).sort(byLoyalty).forEach((f) => give(f, () => true));
  fiefs.filter((f) => str(f.governor) && inTrouble(f)).sort(byLoyalty).forEach((f) => {
    const gov = governorOf(f, all);
    give(f, (p) => clearlyBetter(p, gov, f));
  });
  return plan;
}

// De governor als clanlid. Bij dubbele namen gaat wie volgens zijn eigen governorOf hier zit voor.
function governorOf(f, all) {
  const here = all.filter((p) => p.x.name === f.governor);
  return here.find((p) => str(p.x.governorOf) && p.x.governorOf === f.name) || here[0] || null;
}

// Per eigen leengoed alles voor Clan > Governors, probleemgevallen eerst: in de problemen, dan zonder governor, dan de
// rest, steeds de laagste loyaliteit voorop. `index` is de plek in de upload (voor fiefAnchor in model.js), `key`
// blijft gelijk na een verversing, ook als de volgorde verandert. plan: de uitkomst van governorPlan.
export function governorView(snap, plan) {
  const all = clanPool(snap, () => true);
  const seen = new Map();
  return arr(snap.fiefs).map((f, index) => {
    const name = str(f.name) || T.dash;
    const nr = seen.get(name) || 0;
    seen.set(name, nr + 1);
    const gov = str(f.governor) ? governorOf(f, all) : null;
    const why = loyaltyWhy(f);
    const open = noGovernor(f);
    return {
      index,
      key: `${name}#${nr}`,
      name,
      type: f.type === 'town' ? T.fief.town : f.type === 'castle' ? T.fief.castle : null,
      culture: str(f.culture),
      loyalty: isNum(f.loyalty) ? f.loyalty : null,
      loyaltyChange: isNum(f.loyaltyChange) ? f.loyaltyChange : null,
      governor: str(f.governor),
      governorSteward: gov ? stewardOf(gov) : null,
      noGovernor: open,
      rank: inTrouble(f) ? 0 : open ? 1 : 2,
      why,
      drain: why.length && why[0].value < 0 ? why[0] : null,
      clan: null,
      wanderer: null,
      ...plan.get(f),
    };
  }).sort((a, b) => a.rank - b.rank || byLoyalty(a, b));
}
