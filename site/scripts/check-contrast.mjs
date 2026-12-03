// npm run check: kijkt elke look in licht en donker na met dezelfde themacode als de site.
// Gewone tekst minstens 4,5:1, de hoofdkleur op de achtergrond en tekst op knoppen ook 4,5:1,
// randen van bediening en iconen minstens 3:1. Faalt bij elke overtreding.
import { withTheme } from './load-theme.mjs';

// Onbekende culturen met lastige zaadkleuren (de mod stuurt de kleuren uit het spel mee).
const SEEDS = [
  ['#FF0000'], ['#000000'], ['#FFFFFF'], ['#808080'], ['#00FF00'], ['#3E7CB1'],
  ['#FF0000', '#00FF00'], ['#000000', '#FFFFFF'], ['#FFFFFF', '#000000'], ['#808080', '#808080'], ['#3E7CB1', '#FFFF00'],
];

await withTheme(async (theme, color) => {
  const { KITS, kitFromColors, buildTheme } = theme;
  const { contrast, over } = color;

  const looks = [
    ...Object.keys(KITS).map((k) => [k, KITS[k]]),
    ...SEEDS.map(([a, b]) => [`unknown ${a}${b ? '+' + b : ''}`, kitFromColors(a, b || null)]),
  ];

  const failures = [];
  const rows = [];

  // Ook met 'meer contrast' van het systeem (sterkere scheidingslijnen): alles moet dan nog steeds kloppen.
  for (const [name, kit] of looks) {
    for (const [mode, moreContrast] of [['dark', false], ['light', false], ['dark', true], ['light', true]]) {
      const th = buildTheme(kit, mode, { moreContrast });
      const p = th.palette;
      const T = th.tokens;
      const bgs = [p.background.default, p.background.paper];
      const worst = { text: Infinity, primary: Infinity, onButton: Infinity, line: Infinity };
      const check = (cat, what, fg, bg, min) => {
        const r = contrast(fg, bg);
        worst[cat] = Math.min(worst[cat], r);
        if (r < min) failures.push(`${name} ${mode}${moreContrast ? ' +contrast' : ''}: ${what} ${fg} op ${bg} = ${r.toFixed(2)} (minimaal ${min})`);
      };

      // Gewone tekst: op pagina, kaart, getinte vlakken, meldingen, de band zonder beeld en tooltips.
      const textBgs = [
        ...bgs.map((b) => ['vlak', b]),
        ...T.tintBgs.map((b) => ['getint vlak', b]),
        ...Object.entries(T.alertBg).map(([k, b]) => [`melding ${k}`, b]),
        ['sfeerband zonder beeld', T.sceneFallbackText],
      ];
      for (const [where, b] of textBgs) {
        check('text', `tekst (primair) op ${where}`, p.text.primary, b, 4.5);
        check('text', `tekst (secundair) op ${where}`, p.text.secondary, b, 4.5);
      }
      check('text', 'tooltip', p.background.paper, p.text.primary, 4.5);
      check('text', 'tekst op kopband', p.strip.contrastText, p.strip.main, 4.5);
      check('text', 'subtekst op kopband', over(p.strip.sub, p.strip.main), p.strip.main, 4.5);

      // Hoofdkleur en signaalkleuren als tekst.
      for (const b of bgs) {
        check('primary', 'hoofdkleur', p.primary.main, b, 4.5);
        check('primary', 'tweede kleur', p.secondary.main, b, 4.5);
        check('primary', 'gevaar', p.error.main, b, 4.5);
        check('primary', 'let op', p.warning.main, b, 4.5);
        check('primary', 'goed', p.success.main, b, 4.5);
      }
      for (const b of T.tintBgs) check('primary', 'hoofdkleur op getint vlak (gekozen item)', p.tint.on, b, 4.5);

      // Tekst op gevulde knoppen en chips.
      check('onButton', 'tekst op primaire knop', p.primary.contrastText, p.primary.main, 4.5);
      check('onButton', 'tekst op tweede kleur', p.secondary.contrastText, p.secondary.main, 4.5);
      check('onButton', 'tekst op gevaar', p.error.contrastText, p.error.main, 4.5);
      check('onButton', 'tekst op let op', p.warning.contrastText, p.warning.main, 4.5);

      // Randen van bediening, balken op hun spoor en iconen in meldingen: minstens 3:1.
      for (const b of [...bgs, ...T.tintBgs]) check('line', 'rand van bediening', p.border.main, b, 3);
      check('line', 'balk (hoofdkleur) op spoor', p.primary.main, p.chart.track, 3);
      check('line', 'balk (gevaar) op spoor', p.error.main, p.chart.track, 3);
      check('line', 'balk (let op) op spoor', p.warning.main, p.chart.track, 3);
      check('line', 'icoon in melding (gevaar)', p.error.main, T.alertBg.error, 3);
      check('line', 'icoon in melding (let op)', p.warning.main, T.alertBg.warning, 3);
      check('line', 'icoon in melding (info)', p.primary.main, T.alertBg.info, 3);
      check('line', 'icoon in melding (goed)', p.success.main, T.alertBg.success, 3);
      for (const b of bgs) {
        check('line', 'grafieklijn 2', p.chart.line2, b, 3);
        check('line', 'grafieklijn 3', p.chart.line3, b, 3);
      }
      // Met meer contrast: scheidingslijnen en de zware kaartrand zijn dan gewone lijnen van minstens 3:1.
      if (moreContrast) {
        for (const b of [...bgs, ...T.tintBgs]) {
          check('line', 'scheidingslijn (meer contrast)', over(p.divider, b), b, 3);
          check('line', 'zware kaartrand (meer contrast)', over(T.strongLine, b), b, 3);
        }
      }

      if (moreContrast) continue; // de tabel toont de gewone stand; overtredingen tellen voor beide
      rows.push({ look: name, mode, ...Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, v.toFixed(2)])), primary_hex: p.primary.main });
    }
  }

  console.log('Laagste contrast per look en stand (tekst ≥ 4,5 · hoofdkleur ≥ 4,5 · tekst op knop ≥ 4,5 · randen/iconen ≥ 3):');
  console.table(rows);
  if (failures.length) {
    console.error(`\n${failures.length} overtreding(en):`);
    failures.forEach((f) => console.error(' - ' + f));
    process.exit(1);
  }
  console.log(`Contrast in orde: ${looks.length} looks × 2 standen, ook met meer contrast.`);
});
