// De samenstelling van je party (29 december): per soort troep het aantal, de gewonden en de tiers, en wie klaar is voor de volgende rang
// (mod 0.10.0). Pure functie zonder React, voor Now > Party. De soort volgt alleen uit `mounted` en `ranged`, dus een troep uit een mod
// of een vertaalde naam maakt niets uit.
import { obj, arr, str, plot, yes } from './format.js';

export const TROOP_KINDS = ['foot', 'archer', 'rider', 'horseArcher', 'unknown'];
// Zoveel regels stuurt de mod hooguit, hoogste tier eerst: 60 tot en met 0.9.1, daarna 120. Vanaf 0.10.0 heeft een regel `upgrades`.
const LIMIT = { old: 60, now: 120 };

const count = (v) => (plot(v) && v > 0 ? Math.floor(v) : 0);
function kindOf(r) {
  if (typeof r.mounted !== 'boolean' && typeof r.ranged !== 'boolean') return 'unknown';
  return yes(r.mounted) ? (yes(r.ranged) ? 'horseArcher' : 'rider') : yes(r.ranged) ? 'archer' : 'foot';
}

// Wat een regel kan worden: { name, count, ready, targets }. ready is het hoogste van de doelen en nooit de som: twee doelen delen dezelfde
// ervaring. itemHave is van de hele party, dus ook dat telt niet op. null als er niemand klaar is of de mod het niet stuurt.
function upgradeOf(r) {
  const targets = arr(r.upgrades).filter((u) => str(u.name) && count(u.ready)).map((u) => ({
    name: u.name,
    ready: count(u.ready),
    gold: plot(u.gold) && u.gold > 0 ? u.gold : null,
    item: str(u.item),
    itemHave: plot(u.itemHave) && u.itemHave >= 0 ? u.itemHave : null,
    perk: yes(u.perkMissing) ? str(u.perk) || '' : null,
  }));
  return targets.length ? { name: str(r.name), count: count(r.count), ready: Math.max(...targets.map((u) => u.ready)), targets } : null;
}

// null zonder troepen (alleen helden, gevangen, oude mod). Anders { men, kinds: [{ key, men, wounded, tiers: [{ tier, men }] }], heroes, cut, ready, upgrades }.
//   - cut: het aantal regels waarop de mod afkapt, als de lijst vol is. Dan ontbreken er misschien lage tiers;
//   - heroes: wat er in de party zit buiten deze lijst, want de mod laat helden eruit. null als de lijst vol is of het totaal onbekend.
export function troopsView(snap) {
  const party = obj(obj(snap).party);
  const all = arr(party.roster);
  const rows = all.filter((r) => count(r.count));
  if (!rows.length) return null;
  const kinds = TROOP_KINDS.map((key) => {
    const list = rows.filter((r) => kindOf(r) === key);
    const tiers = new Map();
    list.forEach((r) => { const t = plot(r.tier) ? r.tier : null; tiers.set(t, (tiers.get(t) || 0) + count(r.count)); });
    return {
      key,
      men: list.reduce((t, r) => t + count(r.count), 0),
      wounded: list.reduce((t, r) => t + count(r.wounded), 0),
      tiers: [...tiers].map(([tier, men]) => ({ tier, men })).sort((a, b) => (b.tier ?? -1) - (a.tier ?? -1)),
    };
  }).filter((k) => k.men);
  const men = kinds.reduce((t, k) => t + k.men, 0);
  const limit = all.some((r) => Array.isArray(r.upgrades)) ? LIMIT.now : LIMIT.old;
  const cut = all.length >= limit ? limit : null;
  const upgrades = rows.map(upgradeOf).filter(Boolean).sort((a, b) => b.ready - a.ready);
  return {
    men, kinds, cut,
    heroes: !cut && plot(party.troops) && party.troops > men ? party.troops - men : null,
    ready: upgrades.reduce((t, r) => t + r.ready, 0),
    upgrades,
  };
}
