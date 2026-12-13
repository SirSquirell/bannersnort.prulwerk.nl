// Karaktertrekken (Honor, Mercy, Valor, Generosity, Calculating) van een held of heer als korte tekst.
// Pure functies zonder React. De mod stuurt `traits` als { honor: 1, mercy: -1 }, alleen niet-nul,
// van -3 tot 3. Oude uploads hebben het veld niet: dan geeft alles een lege lijst of ''.
// Een sleutel die niet in T.traits.names staat (een mod met eigen trekken) wordt overgeslagen, net als
// een waarde die geen getal is, 0 is of buiten -3..3 valt. Volgorde: die van T.traits.names.
import { T } from './text.js';
import { obj, isNum } from './format.js';

export function traitList(traits) {
  const t = obj(traits);
  return Object.keys(T.traits.names)
    .filter((k) => Object.hasOwn(t, k) && isNum(t[k]))
    .map((k) => ({ key: k, value: Math.round(t[k]) }))
    .filter((x) => x.value !== 0 && Math.abs(x.value) <= 3)
    .map((x) => ({ ...x, label: T.traits.names[x.key], short: T.traits.short[x.key] }));
}

// "Honor +1 · Mercy −1" (met een echt minteken), of kort "Hon +1 · Mer −1". ascii: gewoon "-" en een
// komma als scheiding, voor de Markdown-tabellen (een model leest dat eenduidiger).
export function traitText(traits, { short = false, ascii = false } = {}) {
  const sign = (v) => (v > 0 ? `+${v}` : `${ascii ? '-' : '−'}${Math.abs(v)}`);
  // Tussen naam en getal een harde spatie: in een smalle kolom breekt "Val +1" dan nooit midden door.
  return traitList(traits).map((x) => `${short ? x.short : x.label}${ascii ? ' ' : '\u00a0'}${sign(x.value)}`).join(ascii ? ', ' : T.traits.sep);
}

// Naam → trekken uit relations.lords, voor wie alleen een naam heeft (de leider van een clan).
// Bij een dubbele naam telt de eerste die trekken heeft.
export function traitsByName(lords) {
  const m = new Map();
  (Array.isArray(lords) ? lords : []).forEach((x) => {
    const o = obj(x);
    if (typeof o.name === 'string' && o.name && !m.has(o.name) && traitList(o.traits).length) m.set(o.name, o.traits);
  });
  return m;
}
