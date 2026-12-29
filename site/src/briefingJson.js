// De snapshot compact voor het JSON-blok van de briefing: dezelfde inhoud in minder tekens. Pure functies zonder
// React. Alles blijft via JSON.stringify lopen, dus een naam uit een mod kan het blok niet breken.
import { arr, str, isNum } from './format.js';

// Eén decimaal; onder 0,1 twee, anders leest een daling van -0,03 per dag als 0.
const round = (v) => {
  if (Number.isInteger(v)) return v;
  const f = Math.abs(v) < 0.1 ? 100 : 10;
  return Math.round(v * f) / f || 0;
};

const only = (x, keys) => Object.keys(x).every((k) => keys.includes(k));

// [[naam, id, waarde]] als { naam: waarde }. Bij een dubbele naam het id erbij en zo nodig een volgnummer, zodat er
// geen waarde wegvalt. Object.fromEntries, want een naam als "__proto__" is met out[naam] = … weg.
function named(rows) {
  const count = new Map();
  rows.forEach(([name]) => count.set(name, (count.get(name) || 0) + 1));
  const seen = new Set();
  return Object.fromEntries(rows.map(([name, id, value]) => {
    const base = count.get(name) > 1 && id && id !== name ? `${name} (${id})` : name;
    let key = base;
    for (let i = 2; seen.has(key); i += 1) key = `${base} #${i}`;
    seen.add(key);
    return [key, value];
  }));
}

// Skills, focus, posten: [{ id?, name, value }] → { naam: waarde }. Anders null.
function valueList(list) {
  const ok = list.length && list.every((x) => x && typeof x === 'object' && !Array.isArray(x)
    && (str(x.name) || str(x.id)) && isNum(x.value) && only(x, ['id', 'name', 'value']));
  return ok ? named(list.map((x) => [str(x.name) || x.id, str(x.id), round(x.value)])) : null;
}

const CARGO = ['item', 'name', 'count', 'weight'];
const ROSTER = ['name', 'tier', 'count', 'wounded', 'mounted', 'ranged', 'upgrades'];

// Wie genoeg ervaring heeft voor de volgende rang (mod 0.10.0): "ready to upgrade: 5 to X or 5 to Y". "or", want twee doelen delen dezelfde
// ervaring. Wat het tegenhoudt staat erbij; het goud per man valt weg.
function upgradeText(list) {
  const to = arr(list).filter((u) => str(u.name) && isNum(u.ready) && u.ready > 0).map((u) => {
    const needs = [str(u.item) ? `1 ${u.item} each, party has ${isNum(u.itemHave) ? u.itemHave : '?'}` : null, u.perkMissing === true ? `perk ${str(u.perk) || '?'} missing` : null].filter(Boolean).join(', ');
    return `${u.ready} to ${u.name}${needs ? ` (needs ${needs})` : ''}`;
  });
  return to.length ? `ready to upgrade: ${to.join(' or ')}` : null;
}

// party.cargo → { goed: [aantal, gewicht per stuk] }; party.roster → [[troep, tier, aantal, bijzonderheden]].
// Een lijst met velden die we niet kennen (andere mod) blijft zoals hij is.
function party(p) {
  const out = { ...p };
  const cargo = arr(p.cargo);
  if (cargo.length && cargo.length === p.cargo.length && cargo.every((x) => (str(x.name) || str(x.item)) && only(x, CARGO))) {
    out.cargo = named(cargo.map((x) => [str(x.name) || x.item, str(x.item), [x.count ?? null, ...(isNum(x.weight) ? [round(x.weight)] : [])]]));
  }
  const roster = arr(p.roster);
  if (roster.length && roster.length === p.roster.length && roster.every((x) => str(x.name) && only(x, ROSTER))) {
    out.roster = roster.map((x) => {
      const more = [x.wounded ? `${x.wounded} wounded` : null, x.mounted === true ? 'mounted' : null, x.ranged === true ? 'ranged' : null, upgradeText(x.upgrades)].filter(Boolean).join(', ');
      return [x.name, x.tier ?? null, x.count ?? null, ...(more ? [more] : [])];
    });
  }
  return out;
}

// Laat false weg (de uitleg boven het blok zegt dat ontbreken nee of onbekend is) en ids die dubbelop zijn.
function walk(v) {
  if (typeof v === 'number') return round(v);
  if (Array.isArray(v)) return valueList(v) || v.map(walk);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.entries(v)
    .filter(([k, x]) => x !== false && !(k === 'cultureId' && str(v.culture)) && !(k === 'hullId' && str(v.hull)))
    .map(([k, x]) => [k, walk(x)]));
}

export function compact(cleaned) {
  const p = cleaned.party;
  return walk(p && typeof p === 'object' && !Array.isArray(p) ? { ...cleaned, party: party(p) } : cleaned);
}
