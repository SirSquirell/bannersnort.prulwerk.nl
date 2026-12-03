// Van kit naar kleuren: alle kleuren van de site in één object, met de contrasteisen ingebouwd.
// Puur rekenwerk zonder MUI, zodat scripts/check-contrast.mjs precies deze code nakijkt.
import { KITS } from './kits.js';
import { clamp, safeHex, rgba, over, contrast, palette, paletteFromHue, hueDist, toneFor, bestOn } from './color.js';

const ERROR_HUE = 25; // HCT-tint van gewoon rood
const WARNING_HUE = 70; // amber
const SUCCESS_HUE = 145; // groen

// Hoeveel van de hoofdkleur in een getint vlak mag (gekozen item, getinte kop, avatar).
export const TINT = { dark: 0.16, light: 0.12 };
// Achtergrond van een melding: de meldingskleur over de pagina.
export const ALERT_TINT = { dark: 0.14, light: 0.1 };
// De sluier over het sfeerbeeld aan de tekstkant. Gemeten tegen de lichtste pixel in de tekstzone
// van elk beeld (zie het verslag van het prototype): dag 0,9 (donker) en 0,88 (licht); schemer is al
// donker: 0,6 breed en 0,7 smal.
export const VEIL = { dayDark: 0.9, dayLight: 0.88, duskWide: 0.6, duskNarrow: 0.7 };
// Zonder beeld: een verloop van de hoofdkleur (0,1 tot 0,3) over de badgeschijf.
export const SCENE_FALLBACK = { from: 0.1, to: 0.3 };

// opts.moreContrast: de bezoeker vraagt om meer contrast (prefers-contrast: more). Scheidingslijnen en de
// zware kaartrand (Sturgia) worden dan de bedieningsrand, die gegarandeerd 3:1 haalt.
export function buildTokens(kit, mode, opts = {}) {
  kit = kit || KITS.generic;
  const dark = mode === 'dark';
  const up = dark ? 1 : -1; // richting waarin een kleur meer contrast krijgt
  const seedHex = safeHex(kit.primary) || KITS.generic.primary;
  const secHex = safeHex(kit.secondary);
  const S = palette(seedHex);
  const grey = S.chroma < 6;
  const P = palette(seedHex, grey ? S.chroma : Math.max(S.chroma, 32));

  // Vlakken: neutraal met een zweem van de cultuurkleur.
  const N = palette(seedHex, Math.min(S.chroma, kit.surfaceChroma == null ? 3 : kit.surfaceChroma));
  const bg = dark ? { default: N.tone(6), paper: N.tone(11) } : { default: N.tone(96), paper: N.tone(99) };
  const surfaces = [bg.default, bg.paper];
  const min = (c, bgs) => Math.min(...bgs.map((b) => contrast(c, b)));

  // Hoofdkleur: houd de kitkleur als die al werkt, schuif anders langs het tonale palet.
  let primary;
  let primaryTone;
  let seedKept = false;
  const inBand = dark ? S.seedTone >= 55 && S.seedTone <= 90 : S.seedTone >= 20 && S.seedTone <= 55;
  if (inBand && min(seedHex, surfaces) >= 4.5) {
    primary = seedHex;
    primaryTone = S.seedTone;
    seedKept = true;
  } else {
    ({ t: primaryTone, c: primary } = toneFor(P, dark ? clamp(Math.round(S.seedTone), 60, 85) : clamp(Math.round(S.seedTone), 25, 50), surfaces, 4.5, up));
  }
  let onPrimary = bestOn(primary, P.tone(10), P.tone(99));
  if (contrast(onPrimary, primary) < 4.5) onPrimary = bestOn(primary, '#000000', '#FFFFFF');

  // Getinte vlakken en de hoofdkleur daarop.
  const tint = dark ? TINT.dark : TINT.light;
  const tintBgs = surfaces.map((b) => over(rgba(primary, tint), b));
  const primaryOnTint = min(primary, tintBgs) >= 4.5 ? primary : toneFor(P, Math.round(primaryTone), tintBgs, 4.5, up).c;

  // Tweede kleur: uit de kit, of afgeleid van de hoofdkleur (zelfde tint, rustiger).
  const S2 = secHex ? palette(secHex) : null;
  const Q = S2
    ? palette(secHex, S2.chroma < 6 ? S2.chroma : Math.max(S2.chroma, 24))
    : paletteFromHue(S.hue, grey ? S.chroma : clamp(S.chroma / 2, 16, 40));
  const secondary = toneFor(Q, dark ? 70 : 40, surfaces, 4.5, up).c;

  // Gevaar blijft rood, tenzij de cultuurkleur zelf rood is: dan 45 graden richting karmijn.
  // Gevaar heeft in de site altijd ook een icoon.
  const redSeed = !grey && hueDist(S.hue, ERROR_HUE) < 35;
  const E = paletteFromHue(redSeed ? (S.hue - 45 + 360) % 360 : ERROR_HUE, 84);
  const error = toneFor(E, dark ? 70 : 40, surfaces, 4.5, up).c;
  const warning = toneFor(paletteFromHue(WARNING_HUE, 60), dark ? 75 : 40, surfaces, 4.5, up).c;
  const success = toneFor(paletteFromHue(SUCCESS_HUE, 44), dark ? 72 : 40, surfaces, 4.5, up).c;

  const alertTint = dark ? ALERT_TINT.dark : ALERT_TINT.light;
  const alertBg = {
    error: over(rgba(error, alertTint), bg.default),
    warning: over(rgba(warning, alertTint), bg.default),
    info: over(rgba(primary, alertTint), bg.default),
    success: over(rgba(success, alertTint), bg.default),
  };

  // Tekst: gewaarborgd op elk vlak waar hij kan staan.
  const textBgs = [...surfaces, ...tintBgs, ...Object.values(alertBg)];
  const textPrimary = toneFor(N, dark ? 94 : 10, textBgs, 7, up).c;
  const textSecondary = toneFor(N, dark ? 74 : 36, textBgs, 4.5, up).c;
  const textDisabled = N.tone(dark ? 50 : 60);

  // Randen van bediening (invoervelden, omlijnde chips, lege blokjes): minstens 3:1.
  const border = toneFor(N, dark ? 46 : 58, [...surfaces, ...tintBgs], 3, up).c;
  const softLine = rgba(N.tone(dark ? 90 : 10), 0.12);
  const strongLine = opts.moreContrast ? border : rgba(N.tone(dark ? 90 : 10), 0.24);
  const divider = opts.moreContrast ? border : softLine;

  // Grafieken. Balken: vulling minstens 3:1 op het spoor.
  let trackTone = dark ? 22 : 90;
  const fills = [primary, error, warning];
  while (min(N.tone(trackTone), fills) < 3 && trackTone > 0 && trackTone < 100) trackTone -= up;
  const chart = {
    line: primary,
    line2: secondary,
    line3: textSecondary,
    area: rgba(primary, dark ? 0.16 : 0.14),
    bar: primary,
    muted: kit.mutedFromSecondary ? rgba(secondary, dark ? 0.75 : 0.85) : N.tone(dark ? 50 : 68),
    track: N.tone(trackTone),
    // Het raster blijft altijd zacht, ook bij meer contrast: anders lijkt het op reeks 3.
    grid: softLine,
  };

  // Badge: diepe schijf die het gouden zwijn draagt, ring in hoofd- of tweede kleur.
  const disc = safeHex(kit.disc) || ((S2 || S).chroma < 6 ? N.tone(18) : (S2 ? Q : P).tone(22));
  const ring = kit.ring === 'secondary' ? secondary : primary;

  // Heraldische kopband (Vlandia): diepe tweede kleur in beide standen, lichte tekst erop.
  const strip = Q.tone(dark ? 26 : 30);
  const onStrip = bestOn(strip, '#FFFFFF', '#000000');

  // Sfeerband zonder beeld: verloop over de schijf, daarover de sluier van de pagina.
  const veilNoImage = dark ? VEIL.dayDark : VEIL.dayLight;
  const sceneFallbackText = over(rgba(bg.default, veilNoImage), over(rgba(primary, SCENE_FALLBACK.to), disc));

  return {
    mode, dark, kit,
    bg, primary, onPrimary, primaryOnTint, tint, tintBgs,
    secondary, onSecondary: bestOn(secondary, '#000000', '#FFFFFF'),
    error, onError: bestOn(error, '#000000', '#FFFFFF'),
    warning, onWarning: bestOn(warning, '#000000', '#FFFFFF'),
    success, onSuccess: bestOn(success, '#000000', '#FFFFFF'),
    alertTint, alertBg,
    text: { primary: textPrimary, secondary: textSecondary, disabled: textDisabled },
    border, divider, strongLine,
    chart,
    badge: { disc, ring },
    strip: { main: strip, contrastText: onStrip, sub: rgba(onStrip, 0.8) },
    sceneFallbackText,
    meta: { seedKept, primaryTone: Math.round(primaryTone), redSeed },
  };
}
