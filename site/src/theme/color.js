// Kleurrekenwerk zonder MUI, zodat de contrastcontrole in Node precies dezelfde code draait.
// HCT-paletten uit material-color-utilities; contrast volgens WCAG 2.x.
import { Hct, TonalPalette, argbFromHex, hexFromArgb } from '@material/material-color-utilities';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Een kleur uit de data telt alleen als hij precies #RRGGBB is. Al het andere vervalt.
const RE_HEX = /^#[0-9a-fA-F]{6}$/;
export function safeHex(v) {
  return typeof v === 'string' && RE_HEX.test(v) ? v.toUpperCase() : null;
}

/* ---------- parsen, mengen, contrast ---------- */

// Geeft [r, g, b, a] voor '#rrggbb', 'rgb(...)' en 'rgba(...)'.
export function parseColor(c) {
  if (typeof c !== 'string') throw new Error('geen kleur: ' + c);
  const s = c.trim();
  if (s[0] === '#' && s.length === 7) {
    return [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)).concat(1);
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (!m) throw new Error('onbekend kleurformaat: ' + c);
  const p = m[1].split(',').map((x) => parseFloat(x));
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}

const hex2 = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
const toHex = (rgb) => '#' + rgb.slice(0, 3).map(hex2).join('');

// Halfdoorzichtige kleur in css-vorm.
export function rgba(hex, a) {
  const [r, g, b] = parseColor(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

// Legt een (halfdoorzichtige) kleur over een dekkende achtergrond en geeft de dekkende uitkomst.
export function over(c, bg) {
  const f = parseColor(c);
  const b = parseColor(bg);
  if (b[3] < 1) throw new Error('achtergrond moet dekkend zijn: ' + bg);
  const a = f[3];
  return toHex([0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)));
}

function luminance(c) {
  const [r, g, b] = parseColor(c).map((v, i) => (i < 3 ? v / 255 : v));
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

// Contrast van voorgrond op achtergrond. Een halfdoorzichtige voorgrond wordt eerst over de
// achtergrond gelegd, zoals de browser hem tekent.
export function contrast(fg, bg) {
  const a = luminance(over(fg, bg));
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/* ---------- tonale paletten ---------- */

// Een palet: tint (hue), chroma, de toon van de zaadkleur en tone(t) voor t in 0..100.
export function palette(hex, chroma) {
  const h = Hct.fromInt(argbFromHex(hex));
  const tp = TonalPalette.fromHueAndChroma(h.hue, chroma == null ? h.chroma : chroma);
  return { hue: h.hue, chroma: h.chroma, seedTone: h.tone, tone: (t) => hexFromArgb(tp.tone(Math.round(clamp(t, 0, 100)))) };
}

export function paletteFromHue(hue, chroma) {
  const tp = TonalPalette.fromHueAndChroma(hue, chroma);
  return { hue, chroma, tone: (t) => hexFromArgb(tp.tone(Math.round(clamp(t, 0, 100)))) };
}

export const hueDist = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

// Loopt vanaf `start` in stappen van `step` langs het palet tot de kleur `min` haalt op elke achtergrond.
export function toneFor(pal, start, bgs, min, step) {
  let t = start;
  while (t >= 0 && t <= 100 && Math.min(...bgs.map((b) => contrast(pal.tone(t), b))) < min) t += step;
  t = clamp(t, 0, 100);
  return { t, c: pal.tone(t) };
}

// De beste van twee tekstkleuren op een vlak.
export const bestOn = (fill, a, b) => (contrast(a, fill) >= contrast(b, fill) ? a : b);
