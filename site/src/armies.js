// Legers en belegeringen van het eigen rijk (mod 0.9.0). Pure functies zonder React; de meldingen, de fief doctor, Realm > War
// en de briefing lezen allemaal deze uitkomst.
//
// Een oudere mod stuurt alleen fiefs[].underSiege: dan is er nog steeds een belegering van een eigen leengoed, zonder te
// weten van wie. Een leengoed heeft in de upload geen id, dus koppelen gaat op naam; beide namen komen uit hetzelfde spel.
import { obj, arr, str, txt, plot, yes } from './format.js';
import { where } from './route.js';

const count = (v) => (plot(v) && v >= 0 ? v : null);
const MAX = 40; // de mod stuurt er hooguit 20

// Zoekt een plek die op de War-kaart kan staan: { key, at }, met dezelfde key als warMap (places.js). Anders null.
function placeFinder(snap) {
  const places = arr(obj(snap.world).places);
  return (id, name) => {
    const p = (id && places.find((x) => x.id === id)) || places.find((x) => name && x.name === name);
    const at = p ? where(p) : null;
    return at && str(p.kingdomId) ? { key: str(p.id) || p.name, at } : null;
  };
}

// kind: 'mine' (eigen leengoed), 'own' (van je rijk) of 'attack' (je rijk belegert), in die volgorde. fief is de rij uit
// snap.fiefs, of null; by en faction ontbreken als de mod ze niet weet.
const KIND = ['mine', 'own', 'attack'];
export function siegesView(snap) {
  const s = obj(snap);
  const fiefs = arr(s.fiefs);
  const find = placeFinder(s);
  const names = new Set();
  const rows = [];
  arr(s.sieges).forEach((x) => {
    const name = str(x.settlement);
    if (!name || names.has(name) || rows.length >= MAX) return;
    names.add(name);
    const fief = yes(x.attacking) ? null : fiefs.find((f) => f.name === name) || null;
    rows.push({ name, fief, kind: yes(x.attacking) ? 'attack' : fief || yes(x.mine) ? 'mine' : 'own', by: str(x.by), faction: str(x.byFaction), place: find(str(x.settlementId), name) });
  });
  fiefs.forEach((f) => {
    if (yes(f.underSiege) && !rows.some((r) => r.fief === f)) rows.push({ name: txt(f.name), fief: f, kind: 'mine', by: null, faction: null, place: find(null, str(f.name)) });
  });
  return rows.sort((a, b) => KIND.indexOf(a.kind) - KIND.indexOf(b.kind));
}
export const siegeOf = (snap, f) => siegesView(snap).find((s) => s.fief === f) || null;

// De legers in de volgorde van de mod (eigen leger eerst, dan het grootste); null zonder het blok (oude mod, geen rijk).
// key blijft gelijk na een verversing. target is de plek op de kaart, alleen als het spel het doel zelf noemt.
export function armiesView(snap) {
  const s = obj(snap);
  if (!Array.isArray(s.armies)) return null;
  const find = placeFinder(s);
  const seen = new Map();
  return arr(s.armies).filter((a) => str(a.name) || str(a.leader)).slice(0, MAX).map((a) => {
    const name = str(a.name) || a.leader;
    const nr = seen.get(name) || 0;
    seen.set(name, nr + 1);
    return {
      key: `army:${name}#${nr}`,
      name,
      leader: str(a.leader),
      mine: yes(a.mine),
      parties: count(a.parties),
      men: count(a.men),
      objective: str(a.objective),
      target: str(a.target) ? find(str(a.targetId), a.target) : null,
      at: where(a),
      near: str(a.near),
    };
  });
}
