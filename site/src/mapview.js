// Rekenwerk voor de kaart (components/PlaceMap.jsx): van kaarteenheden naar pixels, markers die elkaar raken samenvoegen,
// namen neerzetten waar ze passen, en de dichtstbijzijnde plek bij een tik of pijltje. Puur, dus los te testen.
// Een vak is { x, y, w, h } met x en y linksboven.

export const box = (at, w, h = w) => ({ x: at.x - w / 2, y: at.y - h / 2, w, h });
export const overlap = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

// Uitersten van een lijst punten. minSpan: minstens zoveel kaarteenheden breed en hoog, zodat een korte rit niet
// eindeloos wordt vergroot en één punt ook een kaart is.
export function extent(points, minSpan) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { cx: x0 + (x1 - x0) / 2, cy: y0 + (y1 - y0) / 2, dx: Math.max(x1 - x0, minSpan), dy: Math.max(y1 - y0, minSpan) };
}

// Past de uitersten in w × h pixels met een marge, overal op dezelfde schaal. In het spel loopt y omhoog (noord), in
// SVG omlaag: vandaar de min.
export function fit(ext, w, h, pad) {
  const scale = Math.max(0, Math.min((w - 2 * pad) / ext.dx, (h - 2 * pad) / ext.dy));
  return (p) => ({ x: w / 2 + (p.x - ext.cx) * scale, y: h / 2 - (p.y - ext.cy) * scale });
}

// Ruime schatting van de breedte van een regel in pixels; liever een naam te weinig dan twee over elkaar.
export function textWidth(text, size) {
  let em = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    em += c > 0x2e7f ? 1.05 : c > 0x24f ? 0.75 : /[MWmw@%]/.test(ch) ? 0.92 : /[A-Z0-9]/.test(ch) ? 0.68 : /[ijltfr.,'’ I]/.test(ch) ? 0.38 : 0.58;
  }
  return Math.ceil(em * size);
}
const MAX_LABEL = 22;
export function shorten(text) {
  const c = [...text];
  return c.length > MAX_LABEL ? `${c.slice(0, MAX_LABEL - 1).join('').trimEnd()}…` : text;
}

// Voegt vakken samen tot niets elkaar meer raakt: twee stops op dezelfde plek, of te dicht op elkaar voor losse
// nummers, worden één marker. items: [{ at, ... }]; boxOf(groep) geeft het vak van een groep [{...}].
export function cluster(items, boxOf) {
  const groups = items.map((x) => [x]);
  for (let i = 0; i < groups.length; i += 1) {
    for (let j = i + 1; j < groups.length; j += 1) {
      if (overlap(boxOf(groups[i]), boxOf(groups[j]), 1)) {
        groups[i] = [...groups[i], ...groups[j]];
        groups.splice(j, 1);
        i = -1; // opnieuw: een groter vak kan een andere raken
        break;
      }
    }
  }
  return groups;
}

// Raakt het lijnstuk a-b dit vak? (Liang-Barsky)
function crosses(a, b, r) {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x], [dx, r.x + r.w - a.x], [-dy, a.y - r.y], [dy, r.y + r.h - a.y]]) {
    if (p === 0) { if (q < 0) return false; } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

// Zet namen neer in volgorde van belang, elk op de eerste vrije plek rond zijn marker; past hij nergens, dan valt hij
// weg. labels: [{ text, size, mark (vak), must, gap }]; must mag desnoods over een lijn staan, de rest niet;
// gap is de ruimte tot al het andere, behalve de eigen marker.
// Geeft [{ ...label, x, y, anchor }] met y als grondlijn van de tekst.
export function placeLabels(labels, { w, h, taken, lines = [] }) {
  const used = [...taken];
  const out = [];
  labels.forEach((l) => {
    const tw = textWidth(l.text, l.size);
    const th = l.size + 3;
    const m = l.mark;
    const mid = { x: m.x + m.w / 2, y: m.y + m.h / 2 };
    const [left, right] = [m.x - 3 - tw, m.x + m.w + 3];
    const [over, under] = [m.y - 1 - th, m.y + m.h + 1];
    const spots = [
      ['start', right, mid.y - th / 2], ['end', left, mid.y - th / 2],
      ['middle', mid.x - tw / 2, over], ['middle', mid.x - tw / 2, under],
      ['start', right, over], ['start', right, under], ['end', left, over], ['end', left, under],
    ].map(([anchor, x, y]) => ({ anchor, x, y, w: tw, h: th }))
      .filter((b) => b.x >= 2 && b.y >= 2 && b.x + b.w <= w - 2 && b.y + b.h <= h - 2 && !used.some((u) => overlap(b, u, u === m ? 0 : l.gap || 0)));
    const spot = spots.find((b) => !lines.some(([a, c]) => crosses(a, c, b))) || (l.must ? spots[0] : null);
    if (!spot) return;
    used.push(spot);
    const x = spot.anchor === 'start' ? spot.x : spot.anchor === 'end' ? spot.x + tw : mid.x;
    out.push({ ...l, x, y: spot.y + l.size, anchor: spot.anchor });
  });
  return out;
}

// Index van het dichtstbijzijnde punt binnen `limit` pixels, anders -1.
export function nearest(points, at, limit) {
  let best = -1;
  let d = limit;
  points.forEach((p, i) => { const e = Math.hypot(p.x - at.x, p.y - at.y); if (e <= d) { d = e; best = i; } });
  return best;
}

// Van punt i met een pijltje naar het dichtstbijzijnde punt in dat kwart van de kaart; is daar niets, dan blijft i.
// Punten op precies dezelfde plek liggen op volgorde achter elkaar, zodat ook die te bereiken zijn.
const WAYS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
export const isArrow = (key) => Object.hasOwn(WAYS, key);
export function step(points, i, key) {
  const [ux, uy] = WAYS[key];
  let best = i;
  let d = Infinity;
  points.forEach((p, j) => {
    if (j === i) return;
    const dx = p.x - points[i].x;
    const dy = p.y - points[i].y;
    const along = dx * ux + dy * uy;
    const same = dx === 0 && dy === 0 && (j > i) === (ux + uy > 0);
    const e = same ? Math.abs(j - i) * 1e-6 : Math.hypot(dx, dy);
    if ((same || (along > 0 && along >= Math.abs(dx * uy + dy * ux))) && e < d) { d = e; best = j; }
  });
  return best;
}
