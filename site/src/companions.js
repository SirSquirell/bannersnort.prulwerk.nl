// Wie past bij welke rol: rangschikken op skills, voor de tab Companions en de briefing.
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
    value: first.value,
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
function rank(pool, ids, top) {
  const k0 = norm(ids[0]);
  return pool
    .map((p, i) => ({ ...p, i }))
    .filter((p) => p.map.has(k0))
    .map((p) => ({ c: candidate(p.x, p.map, ids, p.focus, p.source), i: p.i }))
    .sort((a, b) => b.c.value - a.c.value || (isNum(b.c.second) ? b.c.second : -1) - (isNum(a.c.second) ? a.c.second : -1) || a.i - b.i)
    .slice(0, top)
    .map((e) => e.c);
}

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

// Regels uit de tooltip voor loyaliteit: negatieve eerst (de ergste bovenaan), dan de positieve.
export function loyaltyWhy(f) {
  const list = arr(f.loyaltyWhy).filter((r) => str(r.name) && isNum(r.value));
  const neg = list.filter((r) => r.value < 0).sort((a, b) => a.value - b.value);
  const rest = list.filter((r) => r.value >= 0).sort((a, b) => b.value - a.value);
  return [...neg, ...rest].map((r) => ({ name: r.name, value: r.value }));
}

// Per eigen leengoed: loyaliteit, huidige governor en de beste kandidaat op Steward, uit de clan en
// uit de wanderers. Uit de clan: geen kinderen, niet gevangen, niet al governor van een ander
// leengoed, en niet de hoofdheld (het spel laat de speler geen governor zijn).
// Cultuur: alleen een markering. Het effect van de cultuur van de governor op de loyaliteit staat
// niet in de data, dus rangschikken we er niet op.
export function governorView(snap) {
  const ids = ['Steward'];
  const wand = rank(wandererPool(snap), ids, 1);
  const members = arr(snap.members);
  return arr(snap.fiefs).map((f) => {
    const name = str(f.name);
    const gov = str(f.governor);
    const free = clanPool(snap, (m) => !yes(m.isMain) && !yes(m.prisoner) && (!str(m.governorOf) || (name && m.governorOf === name)));
    const same = (c) => Boolean(c && c.cultureId && str(f.cultureId) && c.cultureId === f.cultureId);
    const tag = (c) => (c ? { ...c, sameCulture: same(c), current: Boolean(gov && c.name === gov) || Boolean(name && c.governorOf === name) } : null);
    const govMember = gov ? members.find((m) => m.name === gov) : null;
    const govSkill = govMember ? memberSkills(govMember, snap).get(norm('Steward')) : null;
    return {
      name: name || T.dash,
      type: f.type === 'town' ? T.fief.town : f.type === 'castle' ? T.fief.castle : null,
      culture: str(f.culture),
      cultureId: str(f.cultureId),
      loyalty: isNum(f.loyalty) ? f.loyalty : null,
      loyaltyChange: isNum(f.loyaltyChange) ? f.loyaltyChange : null,
      governor: gov,
      governorSteward: govSkill ? govSkill.value : null,
      why: loyaltyWhy(f),
      clanBest: tag(rank(free, ids, 1)[0] || null),
      wandererBest: tag(wand[0] || null),
    };
  });
}
