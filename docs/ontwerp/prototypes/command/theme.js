/* BannerSnort theme builder: one or two colours from the game in, a complete MUI theme out.
   Uses HCT tonal palettes from material-color-utilities when loaded (window.MCU),
   otherwise an HSL approximation on top of MUI's own helpers. Contrast is always checked
   with MUI's getContrastRatio (WCAG), so the guarantees hold in both paths. */
(function () {
  'use strict';
  const { createTheme, alpha, getContrastRatio, hexToRgb, decomposeColor } = MaterialUI;

  const ERROR_HUE = 25; // HCT hue of a plain red
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Composite a possibly translucent colour over an opaque background before measuring.
  function flat(c, bgc) {
    const f = decomposeColor(c);
    const a = f.values[3] == null ? 1 : f.values[3];
    if (a >= 1 || f.type !== 'rgba') return c;
    const b = decomposeColor(bgc).values;
    return 'rgb(' + [0, 1, 2].map((i) => Math.round(f.values[i] * a + b[i] * (1 - a))).join(',') + ')';
  }
  const ratio = (a, b) => getContrastRatio(flat(a, b), b);
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

  function normHex(h) {
    if (!h) return null;
    let s = String(h).trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    return /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toUpperCase() : null;
  }

  /* ---------- tonal palettes ---------- */

  function rgbOf(hex) {
    const { values } = decomposeColor(hex.startsWith('#') ? hexToRgb(hex) : hex);
    return values.slice(0, 3).map((v) => v / 255);
  }
  function hslOf(hex) {
    const [r, g, b] = rgbOf(hex);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h, s, l };
  }
  function hsl(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return '#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('');
  }

  // A palette: hue, chroma, the tone of the seed and tone(t) for t in 0..100.
  function palette(hex, chroma) {
    const M = window.MCU;
    if (M) {
      const h = M.Hct.fromInt(M.argbFromHex(hex));
      const tp = M.TonalPalette.fromHueAndChroma(h.hue, chroma == null ? h.chroma : chroma);
      return { hue: h.hue, chroma: h.chroma, seedTone: h.tone, tone: (t) => M.hexFromArgb(tp.tone(Math.round(t))) };
    }
    const { h, s, l } = hslOf(hex);
    const c0 = s * 100 * (1 - Math.abs(2 * l - 1)); // rough chroma
    const sat = chroma == null ? s : clamp(chroma / 100, 0, 1);
    // HSL hue is not HCT hue; shift so that red sits at ERROR_HUE as in HCT
    return { hue: (h + ERROR_HUE) % 360, chroma: c0, seedTone: l * 100, tone: (t) => hsl(h, sat, clamp(t, 0, 100) / 100), hslHue: h };
  }
  const paletteFromHue = (hue, chroma, ref) => {
    const M = window.MCU;
    if (M) { const tp = M.TonalPalette.fromHueAndChroma(hue, chroma); return { tone: (t) => M.hexFromArgb(tp.tone(Math.round(t))) }; }
    const h = (hue - ERROR_HUE + 360) % 360;
    return { tone: (t) => hsl(h, clamp(chroma / 100, 0, 1), clamp(t, 0, 100) / 100) };
  };

  // Walk the tone from `start` in `step` until the colour reaches `min` against every background.
  function toneFor(pal, start, bgs, min, step) {
    let t = start;
    while (t >= 0 && t <= 100 && Math.min(...bgs.map((b) => ratio(pal.tone(t), b))) < min) t += step;
    return { t: clamp(t, 0, 100), c: pal.tone(clamp(t, 0, 100)) };
  }
  const bestOn = (fill, a, b) => (ratio(fill, a) >= ratio(fill, b) ? a : b);

  /* ---------- culture kits ---------- */
  // One hand-made kit per culture: colours, shape, display letter, ornament and scenes.
  // buildTheme() turns a kit into a complete MUI theme and guards contrast.

  const KITS = {
    generic: {
      key: 'generic', label: 'BannerSnort', kingdom: 'Independent',
      primary: '#D9AE45', secondary: '#8E2A2E', surfaceChroma: 4,
      disc: '#4A1518', ring: 'primary',
      radius: 12, card: 'plain',
      font: 'Fraunces', fontWeight: 600, fallback: 'serif',
    },
    aserai: {
      key: 'aserai', label: 'Aserai', kingdom: 'Aserai Sultanate',
      primary: '#E39A3B', secondary: '#C0603A', surfaceChroma: 7,
      disc: '#5A2614', ring: 'primary',
      radius: 16, card: 'tinthead', pill: true,
      font: 'Reem Kufi', fontWeight: 600, fallback: 'sans-serif',
    },
    battania: {
      key: 'battania', label: 'Battania', kingdom: 'Kingdom of Battania',
      primary: '#8FBF6A', secondary: '#2F6B45', surfaceChroma: 6,
      disc: '#173A26', ring: 'primary',
      radius: 10, card: 'tintborder',
      font: 'Alegreya SC', fontWeight: 700, fallback: 'serif',
    },
    empire: {
      key: 'empire', label: 'Empire', kingdom: 'Southern Empire',
      primary: '#A982E0', secondary: '#B08D57', surfaceChroma: 6,
      disc: '#2E1A4A', ring: 'secondary', mutedFromSecondary: true,
      radius: 2, card: 'double', caps: true,
      font: 'Cinzel', fontWeight: 600, fallback: 'serif', titleSize: '0.8125rem',
    },
    khuzait: {
      key: 'khuzait', label: 'Khuzait', kingdom: 'Khuzait Khanate',
      primary: '#45BFB0', secondary: '#6BB7E8', surfaceChroma: 6,
      disc: '#0F3B3D', ring: 'primary',
      radius: 20, card: 'plain', pill: true, roundAll: true,
      font: 'Philosopher', fontWeight: 700, fallback: 'sans-serif',
    },
    sturgia: {
      key: 'sturgia', label: 'Sturgia', kingdom: 'Kingdom of Sturgia',
      primary: '#6AA6EA', secondary: '#BFD9EA', surfaceChroma: 5,
      disc: '#14273F', ring: 'secondary',
      radius: 2, card: 'heavytop', borderWidth: 2,
      font: 'Oswald', fontWeight: 500, fallback: 'sans-serif', letterSpacing: '0.02em',
    },
    vlandia: {
      key: 'vlandia', label: 'Vlandia', kingdom: 'Kingdom of Vlandia',
      primary: '#F0C23A', secondary: '#8E1F2C', surfaceChroma: 5,
      disc: '#5A1119', ring: 'primary',
      radius: 4, card: 'shield',
      font: 'Spectral SC', fontWeight: 600, fallback: 'serif',
    },
  };

  // A kit for a culture the site does not know (from a mod): its game colours, generic everything else.
  function kitFromColors(seed, secondary, label) {
    const g = KITS.generic;
    return { ...g, key: 'unknown', label: label || 'Unknown culture', kingdom: 'Independent',
      primary: normHex(seed) || g.primary, secondary: normHex(secondary), disc: null, surfaceChroma: 4,
      ornament: 'generic', scene: 'generic', tintScene: true };
  }

  /* ---------- the builder ---------- */

  function buildTheme(kit, mode = 'dark') {
    kit = kit || KITS.generic;
    const dark = mode === 'dark';
    const seedHex = normHex(kit.primary) || '#D9AE45';
    const secHex = normHex(kit.secondary);
    const S = palette(seedHex);
    const grey = S.chroma < 6;
    const P = palette(seedHex, grey ? S.chroma : Math.max(S.chroma, 32));

    // Surfaces: neutral with a trace of the culture hue. Stronger per kit, still a dark dashboard.
    const N = palette(seedHex, Math.min(S.chroma, kit.surfaceChroma == null ? 3 : kit.surfaceChroma));
    const bg = dark ? { default: N.tone(6), paper: N.tone(11) } : { default: N.tone(96), paper: N.tone(99) };
    const surfaces = [bg.default, bg.paper];

    // Primary: keep the kit colour when it already works, otherwise move along its tonal palette.
    let primary, primaryTone, seedKept = false;
    if (dark) {
      if (S.seedTone >= 55 && S.seedTone <= 90 && Math.min(...surfaces.map((b) => ratio(seedHex, b))) >= 4.5) {
        primary = seedHex; primaryTone = S.seedTone; seedKept = true;
      } else ({ t: primaryTone, c: primary } = toneFor(P, clamp(Math.round(S.seedTone), 60, 85), surfaces, 4.5, 1));
    } else {
      if (S.seedTone >= 20 && S.seedTone <= 55 && Math.min(...surfaces.map((b) => ratio(seedHex, b))) >= 4.5) {
        primary = seedHex; primaryTone = S.seedTone; seedKept = true;
      } else ({ t: primaryTone, c: primary } = toneFor(P, clamp(Math.round(S.seedTone), 25, 50), surfaces, 4.5, -1));
    }
    const onPrimary = bestOn(primary, P.tone(10), P.tone(99));

    // Secondary: from the kit, or derived from the seed (same hue, quieter).
    const S2 = secHex ? palette(secHex) : null;
    const Q = S2
      ? palette(secHex, S2.chroma < 6 ? S2.chroma : Math.max(S2.chroma, 24))
      : paletteFromHue(S.hue, grey ? S.chroma : clamp(S.chroma / 2, 16, 40));
    const secondaryMain = dark ? toneFor(Q, 70, surfaces, 4.5, 1).c : toneFor(Q, 40, surfaces, 4.5, -1).c;

    // Danger: stays red unless the culture colour itself is red; then it moves 45 degrees towards
    // crimson/magenta with full chroma. Danger values also always carry an icon in the UI.
    const redSeed = !grey && hueDist(S.hue, ERROR_HUE) < 35;
    const errHue = redSeed ? (S.hue - 45 + 360) % 360 : ERROR_HUE;
    const E = paletteFromHue(errHue, 84);
    const error = dark ? toneFor(E, 70, surfaces, 4.5, 1).c : toneFor(E, 40, surfaces, 4.5, -1).c;

    // Badge: deep disc that carries the golden boar, ring in primary or secondary.
    const disc = normHex(kit.disc) || ((S2 || S).chroma < 6 ? N.tone(18) : (S2 ? Q : P).tone(22));
    const ring = kit.ring === 'secondary' ? secondaryMain : primary;

    // Heraldic strip (Vlandia): deep secondary in both modes, light text on it.
    const strip = Q.tone(dark ? 26 : 30);
    const onStrip = bestOn(strip, '#FFFFFF', '#000000');

    const chart = {
      line: primary,
      area: alpha(primary, dark ? 0.16 : 0.14),
      bar: primary,
      muted: kit.mutedFromSecondary ? alpha(secondaryMain, dark ? 0.75 : 0.85) : (dark ? N.tone(50) : N.tone(68)),
      track: dark ? N.tone(22) : N.tone(90),
    };

    const display = {
      fontFamily: `'${kit.font}', ${kit.fallback || 'serif'}`,
      fontWeight: kit.fontWeight || 600,
      letterSpacing: kit.caps ? '0.12em' : kit.letterSpacing || 'normal',
      textTransform: kit.caps ? 'uppercase' : 'none',
    };

    const divider = dark ? alpha(N.tone(90), 0.1) : alpha(N.tone(10), 0.1);
    const strongLine = dark ? alpha(N.tone(90), 0.2) : alpha(N.tone(10), 0.2);
    const r = kit.radius;

    // Card look per kit.
    const cardRoot = (theme) => {
      const base = { border: `${kit.borderWidth || 1}px solid ${divider}`, height: '100%' };
      switch (kit.card) {
        case 'tintborder': return { ...base, borderColor: alpha(primary, dark ? 0.32 : 0.4) };
        case 'double': return { ...base, border: `3px double ${alpha(secondaryMain, dark ? 0.55 : 0.6)}` };
        case 'heavytop': return { ...base, border: `2px solid ${strongLine}`, borderTop: `4px solid ${primary}` };
        case 'shield': return { ...base, borderTop: `4px solid ${strip}` };
        default: return base;
      }
    };
    const headRoot = (() => {
      const base = { padding: '16px 16px 8px' };
      if (kit.card === 'tinthead') return { ...base, padding: '14px 16px 12px', marginBottom: 8, backgroundColor: alpha(primary, dark ? 0.1 : 0.08), borderBottom: `1px solid ${divider}` };
      if (kit.card === 'shield') return { ...base, padding: '12px 16px', marginBottom: 8, backgroundColor: strip, color: onStrip,
        '& .MuiCardHeader-subheader': { color: alpha(onStrip, 0.8) }, '& .MuiCardHeader-action .MuiTypography-root': { color: 'inherit' } };
      if (kit.card === 'double') return { ...base, borderBottom: `1px solid ${divider}`, marginBottom: 8, paddingBottom: 12 };
      return base;
    })();
    const pill = kit.pill ? { borderRadius: 999 } : {};

    const theme = createTheme({
      palette: {
        mode,
        primary: { main: primary, contrastText: onPrimary },
        secondary: { main: secondaryMain, contrastText: bestOn(secondaryMain, '#000000', '#FFFFFF') },
        error: { main: error, contrastText: bestOn(error, '#000000', '#FFFFFF') },
        background: bg,
        divider,
        chart,
        badge: { disc, ring },
        tint: primary,
        strip: { main: strip, contrastText: onStrip },
      },
      shape: { borderRadius: r },
      typography: {
        fontFamily: 'Roboto, system-ui, sans-serif',
        h5: { fontWeight: 500 },
        h6: { fontWeight: 500, fontSize: '1.0625rem' },
        overline: { fontWeight: 500, letterSpacing: '0.08em', lineHeight: 1.6 },
        button: { textTransform: 'none', fontWeight: 500 },
        display,
      },
      components: {
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' }, rounded: { borderRadius: r } } },
        MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: ({ theme }) => cardRoot(theme) } },
        MuiCardHeader: {
          styleOverrides: {
            root: headRoot,
            title: { ...display, fontSize: kit.titleSize || '1.0625rem', lineHeight: 1.3 },
            subheader: { fontSize: '0.8125rem' },
          },
        },
        MuiCardContent: { styleOverrides: { root: { padding: 16, '&:last-child': { paddingBottom: 16 } } } },
        MuiButton: { styleOverrides: { root: { borderRadius: kit.pill ? 999 : r } } },
        MuiChip: { styleOverrides: { root: { fontWeight: 500, ...(kit.pill ? pill : { borderRadius: Math.max(r, 2) * (r <= 4 ? 1 : 0.75) }) } } },
        MuiAlert: {
          styleOverrides: {
            root: {
              alignItems: 'center', borderRadius: kit.roundAll ? 20 : r,
              ...(kit.card === 'heavytop' ? { borderLeft: '4px solid currentColor' } : {}),
            },
          },
        },
        MuiLinearProgress: {
          styleOverrides: {
            root: { height: 6, borderRadius: kit.radius <= 2 ? 0 : 3, backgroundColor: chart.track },
            bar: { borderRadius: kit.radius <= 2 ? 0 : 3 },
          },
        },
        MuiTableCell: {
          styleOverrides: {
            root: { borderBottom: `1px solid ${divider}`, padding: '12px 16px' },
            head: ({ theme }) => ({ color: theme.palette.text.secondary, fontWeight: 500, fontSize: '0.75rem' }),
          },
        },
        MuiListItemButton: {
          styleOverrides: {
            root: {
              borderRadius: kit.radius <= 4 ? kit.radius : 999,
              '&.Mui-selected': {
                backgroundColor: alpha(primary, 0.16), color: primary,
                '& .MuiListItemIcon-root': { color: primary },
              },
              '&.Mui-selected:hover': { backgroundColor: alpha(primary, 0.22) },
            },
          },
        },
        MuiOutlinedInput: { styleOverrides: { root: { borderRadius: kit.pill ? 12 : r } } },
      },
    });

    theme.kit = kit;
    theme.meta = {
      engine: window.MCU ? 'HCT (material-color-utilities)' : 'HSL fallback (MUI helpers)',
      seedKept, primaryTone: Math.round(primaryTone), redSeed,
      ratios: {
        primary: Math.min(ratio(primary, bg.default), ratio(primary, bg.paper)),
        onPrimary: ratio(onPrimary, primary),
        secondary: ratio(secondaryMain, bg.paper),
        error: ratio(error, bg.paper),
        strip: ratio(onStrip, strip),
        stripSub: ratio(alpha(onStrip, 0.8), strip),
        textSecondary: ratio(theme.palette.text.secondary, bg.paper),
      },
    };
    return theme;
  }

  window.KITS = KITS;
  window.kitFromColors = kitFromColors;
  window.buildTheme = buildTheme;
  window.normHex = normHex;
})();
