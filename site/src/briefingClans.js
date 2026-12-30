// Alle heren en clans voor de briefing, gegroepeerd per rijk en clan. Pure functies zonder React.
//
// In een echt spel zijn relatie, tier, rijk, oorlog en huurling binnen een clan meestal gelijk. Die staan
// daarom één keer op de clanregel; wijkt een heer af (mods, andere versies), dan staat zijn eigen waarde bij hem.
// Koppeling heer → clan: op clanId/id als die er is, anders op naam. Een clan zonder heren krijgt alleen zijn
// clanregel, een heer zonder clan een eigen regel. De knop "Copy table" op Realm houdt zijn eigen tabel (tables.js).
import { T } from './text.js';
import { obj, arr, str, isNum, plot, yes } from './format.js';
import { tok } from './tables.js';
import { traitList } from './traits.js';
import { warInfo } from './model.js';
import { ownKingdom, dealOf } from './recruit.js';

const B = () => T.plans.brief;
const W = () => T.plans.brief.bit;
const int = (v) => String(Math.round(v));
const sgn = (v) => (plot(v) ? `${v > 0 ? '+' : ''}${int(v)}` : W().unknown);
const val = (...list) => { const v = list.find(plot); return v === undefined ? null : v; };

// Meest voorkomende getal; null zonder getallen.
function common(list) {
  const n = new Map();
  list.filter(plot).forEach((v) => n.set(v, (n.get(v) || 0) + 1));
  return [...n.entries()].reduce((best, e) => (!best || e[1] > best[1] ? e : best), null)?.[0] ?? null;
}

// Rijken met hun clans en heren, eigen rijk eerst, dan de vijanden, dan de sterkste; zonder rijk onderaan.
// null zonder heren en zonder world.clans (oude mod). snap is de opgeschoonde snapshot (clean in briefing.js).
export function clanGroups(snap) {
  const world = obj(snap.world);
  const lords = arr(obj(snap.relations).lords).filter((x) => str(x.name));
  const worldClans = arr(world.clans);
  if (!lords.length && !worldClans.length) return null;

  const kingdoms = arr(world.kingdoms);
  const nameOf = new Map();
  const idOf = new Map();
  [...kingdoms.map((k) => [str(k.id), str(k.name)]), ...lords.map((l) => [str(l.kingdomId), str(l.kingdom)])].forEach(([id, name]) => {
    if (id && name && !nameOf.has(id)) nameOf.set(id, name);
    if (id && name && !idOf.has(name)) idOf.set(name, id);
  });
  // Sleutel van een rijk: het id, anders de naam. '' is geen rijk.
  const keyOf = (id, name) => str(id) || (str(name) ? idOf.get(name) || `name:${name}` : '');
  const own = ownKingdom(snap);
  const mine = keyOf(own.id, own.name);
  const enemies = new Set(warInfo(snap).mine.map((w) => keyOf(null, w.name)));
  kingdoms.forEach((k) => {
    const wars = Array.isArray(k.wars) ? k.wars : [];
    if (!mine) return;
    if (k.id === mine) wars.forEach((id) => { if (str(id)) enemies.add(id); });
    else if (wars.includes(mine)) enemies.add(keyOf(k.id, k.name));
  });

  const clans = [];
  const byId = new Map();
  const byName = new Map();
  const add = (id, name, world_) => {
    const c = { name, w: world_, lords: [] };
    clans.push(c);
    if (id && !byId.has(id)) byId.set(id, c);
    if (name && !byName.has(name)) byName.set(name, { c, id });
    return c;
  };
  worldClans.forEach((c) => add(str(c.id), str(c.name), c));
  let loose = null;
  lords.forEach((l) => {
    const id = str(l.clanId);
    const name = str(l.clan);
    // Op naam alleen als een van beide kanten geen id heeft: twee clans met dezelfde naam blijven apart.
    const same = name ? byName.get(name) : null;
    let c = (id && byId.get(id)) || (same && (!id || !same.id) ? same.c : null);
    if (!c && !id && !name) { loose = loose || { name: null, w: {}, lords: [], loose: true }; c = loose; }
    if (!c) c = add(id, name, {});
    c.lords.push(l);
  });
  if (loose) clans.push(loose);

  const groups = new Map();
  clans.forEach((c) => {
    const w = c.w;
    const flagged = c.lords.filter((l) => yes(l.isClanLeader));
    const leaders = new Set(flagged.length || c.loose ? flagged : c.lords.filter((l) => str(w.leader) && l.name === w.leader).slice(0, 1));
    c.lords = c.lords.map((l) => ({ l, leader: leaders.has(l), key: keyOf(l.kingdomId, l.kingdom) }));
    const lead = c.lords.find((x) => x.leader);
    c.lead = lead ? lead.l : null;
    c.lords.sort((a, b) => b.leader - a.leader);
    // Zonder clan zegt een gemiddelde niets: dan staat alles bij de heer zelf.
    const base = (f, ...first) => (c.loose ? null : val(...first, c.lead && c.lead[f], common(c.lords.map((x) => x.l[f]))));
    c.relation = base('relation', w.leaderRelation);
    c.withRuler = base('relationWithRuler', w.leaderRelationWithRuler);
    c.tier = base('clanTier', w.tier);
    const all = (f) => !c.loose && c.lords.length > 0 && c.lords.every((x) => yes(x.l[f]));
    c.merc = yes(w.isMercenary) || all('isMercenary');
    c.war = all('atWarWithYou');
    c.key = str(w.kingdomId) || !c.lords.length || c.loose ? keyOf(w.kingdomId) : (lead || c.lords[0]).key;
    if (!groups.has(c.key)) groups.set(c.key, { key: c.key, clans: [] });
    groups.get(c.key).clans.push(c);
  });

  const strength = (c) => (isNum(c.w.strength) ? c.w.strength : -1);
  const list = [...groups.values()].map((g) => {
    const withLords = g.clans.filter((c) => c.lords.length && !c.loose);
    const war = withLords.length ? withLords.every((c) => c.war) : Boolean(g.key) && enemies.has(g.key);
    g.clans.sort((a, b) => Boolean(a.loose) - Boolean(b.loose) || yes(b.w.isPlayer) - yes(a.w.isPlayer) || strength(b) - strength(a));
    return {
      ...g,
      war,
      mine: Boolean(mine) && g.key === mine,
      name: g.key ? nameOf.get(g.key) || g.key.replace(/^name:/, '') : null,
      total: g.clans.reduce((t, c) => t + c.lords.length, 0),
      strength: g.clans.reduce((t, c) => t + Math.max(0, strength(c)), 0),
    };
  });
  list.sort((a, b) => Boolean(b.key) - Boolean(a.key) || b.mine - a.mine || b.war - a.war || b.strength - a.strength);

  // Volgorde voor het vangnet: relatie dicht bij 0 eerst. far: verre heren, near: eigen rijk en vijanden. Clanleiders
  // en vorsten staan in geen van beide.
  const far = [];
  const near = [];
  list.forEach((g) => g.clans.forEach((c) => c.lords.forEach((x) => {
    if (x.leader || yes(x.l.isRuler)) return;
    const close = g.mine || g.war || c.war || yes(x.l.atWarWithYou) || enemies.has(x.key) || enemies.has(g.key) || (mine && x.key === mine);
    (close ? near : far).push(x);
  })));
  const weight = (x) => (isNum(x.l.relation) ? Math.abs(x.l.relation) : 0);
  [far, near].forEach((a) => a.sort((x, y) => weight(x) - weight(y)));
  return { list, far, near, nameOf, lords: lords.length, clans: clans.filter((c) => !c.loose).length };
}

const traits = (t) => traitList(t).map((x) => B().traitKeys[x.key] + (x.value > 0 ? '+' : '-').repeat(Math.abs(x.value))).join('');

function lordText(x, c, g, nameOf) {
  const { l } = x;
  // Een afwijking van de clanregel; ontbreekt de waarde bij de heer terwijl de clan er een heeft, dan "?".
  const differs = (own, base) => (plot(own) ? own !== base : base !== null);
  const bits = [
    plot(l.age) ? int(l.age) : null,
    traits(l.traits) || null,
    differs(l.relation, c.relation) ? W().me(sgn(l.relation)) : null,
    !yes(l.isRuler) && differs(l.relationWithRuler, c.withRuler) ? W().ruler(sgn(l.relationWithRuler)) : null,
    differs(l.clanTier, c.tier) ? W().tier(plot(l.clanTier) ? int(l.clanTier) : W().unknown) : null,
    x.key !== c.key ? (x.key ? W().of(tok(nameOf.get(x.key) || x.key.replace(/^name:/, ''))) : W().noKingdom) : null,
    yes(l.atWarWithYou) && !c.war && !g.war ? W().war : null,
    yes(l.isMercenary) && !c.merc ? W().merc : l.isMercenary === false && c.merc ? W().notMerc : null,
    yes(l.isPrisoner) ? W().prisoner : null,
    str(l.settlement) ? `@${tok(l.settlement)}` : null,
  ].filter(Boolean);
  return [`${tok(l.name)}${yes(l.isRuler) ? '**' : x.leader ? '*' : ''}`, ...bits].join(' ');
}

function clanLine(c, g) {
  if (c.loose) return `- ${B().clansNoClan}`;
  const { w, lead } = c;
  const named = lead && (!str(w.leader) || w.leader === lead.name);
  const bits = [
    yes(w.isPlayer) ? W().myClan : null,
    c.war && !g.war ? W().war : null,
    c.merc ? W().merc : null,
    // Het spel telt de clan van de speler zelf ook als minor faction; dat zegt hier niets.
    yes(w.isMinorFaction) && !yes(w.isPlayer) ? W().minor : null,
    c.tier === null ? null : W().tier(int(c.tier)),
    plot(w.strength) ? W().strength(int(w.strength)) : null,
    plot(w.fiefs) ? T.units.fief(w.fiefs, int(w.fiefs)) : null,
    c.relation === null ? null : W().me(sgn(c.relation)),
    c.withRuler === null ? null : W().ruler(sgn(c.withRuler)),
    named || !str(w.leader) ? null : W().leader(tok(w.leader)),
    yes(w.leaderIsPrisoner) && !(named && yes(lead.isPrisoner)) ? W().leaderPrisoner : null,
    str(w.leaderSettlement) && !(named && lead.settlement === w.leaderSettlement) ? W().leaderAt(tok(w.leaderSettlement)) : null,
    w.leaderMet === false ? W().notMet : null,
    str(w.seat) ? W().seat(tok(w.seat)) : null,
    plot(w.x) && plot(w.y) ? W().map(int(w.x), int(w.y)) : null,
    // Huurlingen huur je in; het spel geeft daar altijd nee (zie recruit.js).
    typeof w.leaderCanDefect === 'boolean' && !c.merc ? (!w.leaderCanDefect ? W().cannotSwitch : (dealOf(w.leaderJoinPrice) || {}).key === 'never' ? W().refuses : W().canSwitch) : null,
  ].filter(Boolean);
  return `- ${c.name ? tok(c.name) : B().clansNoName}${bits.length ? `: ${bits.join(', ')}` : ''}`;
}

// De sectie als tekst. cut: de heren (uit far of near) die het vangnet weglaat.
export function clansSection(groups, cut) {
  const parts = groups.list.map((g) => {
    let shown = 0;
    const lines = [];
    g.clans.forEach((c) => {
      const rows = c.lords.filter((x) => !cut.has(x));
      shown += rows.length;
      if (c.loose && !rows.length) return;
      lines.push(clanLine(c, g));
      if (rows.length) lines.push(`  ${rows.map((x) => lordText(x, c, g, groups.nameOf)).join(', ')}`);
    });
    const counts = [B().clansN(g.clans.filter((c) => !c.loose).length), g.total ? B().lordsN(shown, g.total) : null];
    const head = g.key ? B().clansKingdom(tok(g.name), g.mine, g.war, ...counts) : B().clansNoKingdom(g.war, ...counts);
    return `### ${head}${lines.length ? `\n${lines.join('\n')}` : ''}`;
  });
  const head = B().clans(groups.lords ? B().lordsN(groups.lords - cut.size, groups.lords) : null, B().clansN(groups.clans));
  return [`## ${head}`, groups.lords ? `${B().clansNote} ${B().lordsNote}` : B().clansNote, ...parts].join('\n\n');
}
