// Plekken op de kaart: welke steden en kastelen de site kent, waar ze liggen en van wie ze zijn. Pure functies zonder
// React; de tekening staat in components/PlaceMap.jsx, het rekenwerk op pixels in mapview.js.
//
// Bron: world.places (mod 0.8.0, alle steden en kastelen). Heeft een oudere upload dat blok niet, dan de steden uit
// world.trade.towns plus de plekken bij world.clans (waar de leider het laatst gezien is, anders de zetel; dat kan ook
// een dorp zijn). Ids en rijken zijn alleen sleutels; ze komen nooit in het DOM.
import { obj, arr, str, strs, yes } from './format.js';
import { where } from './route.js';
import { warInfo, warStatusView } from './model.js';
import { ownKingdom } from './recruit.js';
import { armiesView, siegesView } from './armies.js';
import { extent } from './mapview.js';

const TYPES = ['town', 'castle'];

// Elke plek één keer: op id, en zonder id op naam. Zonder naam of zonder twee eindige getallen valt een plek weg.
function unique(list) {
  const ids = new Set();
  const names = new Set();
  return list.filter((p) => {
    if (!p.name || !p.at || (p.id ? ids.has(p.id) : names.has(p.name))) return false;
    if (p.id) ids.add(p.id);
    names.add(p.name);
    return true;
  });
}

const allPlaces = (world) => unique(arr(world.places).map((p) => ({
  id: str(p.id), name: str(p.name), at: where(p), type: TYPES.includes(p.type) ? p.type : null,
  kingdomId: str(p.kingdomId), clan: str(p.clan), mine: yes(p.mine),
})));

// Laat plekken weg die absurd ver buiten de rest liggen (kapotte coördinaat): anders drukt één punt de hele kaart samen.
// Ver is meer dan 20 keer de spreiding van de middelste helft. De ruimste van de twee assen telt voor allebei, zodat een
// langgerekte kaart heel blijft. Met minder dan acht plekken zegt die spreiding te weinig; dan valt er niets weg.
function withoutStrays(places) {
  if (places.length < 8) return places;
  const range = (axis) => {
    const v = places.map((p) => p.at[axis]).sort((a, b) => a - b);
    const q = Math.floor(v.length / 4);
    return [v[q], v[v.length - 1 - q]];
  };
  const [x, y] = [range('x'), range('y')];
  const far = 20 * Math.max(100, x[1] - x[0], y[1] - y[0]);
  const near = (v, [lo, hi]) => v >= lo - far && v <= hi + far;
  return places.filter((p) => near(p.at.x, x) && near(p.at.y, y));
}

// Alle bekende plekken als [{ id, name, type, at }], voor de stippen rond een route.
export function knownPlaces(snap) {
  const world = obj(obj(snap).world);
  const all = allPlaces(world);
  if (all.length) return all;
  return unique([
    ...arr(obj(world.trade).towns).map((t) => ({ id: str(t.id), name: str(t.name), at: where(t), type: 'town' })),
    ...arr(world.clans).map((c) => ({ id: null, name: str(c.leaderSettlement) || str(c.seat), at: where(c), type: null })),
  ]);
}

// De rijken in oorlog met jou, als ids: uit de oorlogsstand, uit de oorlogen van je rijk (van twee kanten) en, voor een
// oudere of kale upload, uit de lijst met vijanden op naam.
function enemyIds(s, ownId) {
  const kingdoms = arr(obj(s.world).kingdoms).filter((k) => str(k.id));
  const ids = new Set(obj(warStatusView(s)).wars?.map((w) => w.id));
  if (ownId) {
    kingdoms.forEach((k) => {
      if (k.id === ownId) strs(k.wars).forEach((id) => ids.add(id));
      else if (strs(k.wars).includes(ownId)) ids.add(k.id);
    });
  }
  const names = new Set(warInfo(s).mine.map((w) => w.name));
  kingdoms.forEach((k) => { if (names.has(k.name)) ids.add(k.id); });
  ids.delete(null);
  ids.delete(ownId);
  return ids;
}

// Vier soorten, in de volgorde van de legenda.
export const KINDS = ['mine', 'own', 'war', 'other'];

// De kaart van alle steden en kastelen: { places: [{ key, name, type, at, clan, kingdom, kind }], counts }. `kingdom` is
// een naam, false zonder rijk, of null voor een rijk dat de site niet kent. null als de eigenaar onbekend is.
export function warMap(snap) {
  const s = obj(snap);
  const all = withoutStrays(allPlaces(obj(s.world)));
  if (!all.some((p) => p.kingdomId)) return null;
  const own = ownKingdom(s);
  const enemies = enemyIds(s, own.id);
  const names = new Map(arr(obj(s.world).kingdoms).filter((k) => str(k.id) && str(k.name)).map((k) => [k.id, k.name]));
  if (own.id && own.name) names.set(own.id, own.name);
  const counts = { mine: 0, own: 0, war: 0, other: 0 };
  const places = all.map((p) => {
    const kind = p.mine ? 'mine' : !p.kingdomId ? 'other' : p.kingdomId === own.id ? 'own' : enemies.has(p.kingdomId) ? 'war' : 'other';
    counts[kind] += 1;
    return { key: p.id || p.name, name: p.name, type: p.type, at: p.at, clan: p.clan, kingdom: p.kingdomId ? names.get(p.kingdomId) || null : false, kind };
  });
  return { places, counts };
}

// Alles voor Realm > War: { map, ext, here, sieges, armies }. map is null als de kaart er niet is, armies null zonder dat blok. Een
// leger dat op de kaart staat heeft een nummer (nr), hetzelfde als in de lijst; zonder plek, of buiten het gebied van de steden en
// kastelen, is nr null. here is je eigen plek, onder dezelfde voorwaarde.
export function warScene(snap) {
  const s = obj(snap);
  const map = warMap(s);
  const ext = map ? extent(map.places.map((p) => p.at), 100) : null;
  const on = (at) => Boolean(ext && at && Math.abs(at.x - ext.cx) <= ext.dx / 2 && Math.abs(at.y - ext.cy) <= ext.dy / 2);
  const here = where(obj(s.party));
  const armies = armiesView(s);
  let nr = 0;
  return {
    map,
    ext,
    here: on(here) ? here : null,
    sieges: siegesView(s),
    armies: armies && armies.map((a) => ({ ...a, nr: on(a.at) ? (nr += 1) : null })),
  };
}
