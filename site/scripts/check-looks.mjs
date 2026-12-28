// npm run check (tweede deel): kiest de site de juiste look bij elke vorm van data?
// Ook de randgevallen: onbekende id's, id's die in een gewoon object iets anders betekenen,
// ongeldige kleuren en oude mods zonder cultureId.
import { existsSync, readFileSync } from 'node:fs';
import { withTheme } from './load-theme.mjs';

const PUBLIC = new URL('../public/', import.meta.url);

await withTheme(async (theme) => {
  const { pickLook, KITS, IMAGES, sceneFor, ornamentFor } = theme;
  const cases = [
    ['cultureId aserai', { cultureId: 'aserai' }, {}, 'aserai'],
    ['cultureId nord', { cultureId: 'nord' }, {}, 'nord'],
    ['empire zonder rijk', { cultureId: 'empire' }, {}, 'empire'],
    ['empire, rijk empire', { cultureId: 'empire', kingdomId: 'empire' }, {}, 'empire-north'],
    ['empire, rijk empire_w', { cultureId: 'empire', kingdomId: 'empire_w' }, {}, 'empire-west'],
    ['empire, rijk empire_s', { cultureId: 'empire', kingdomId: 'empire_s' }, {}, 'empire-south'],
    ['empire, ander rijk', { cultureId: 'empire', kingdomId: 'vlandia' }, {}, 'empire'],
    ['empire, kingdomId null', { cultureId: 'empire', kingdomId: null }, {}, 'empire'],
    ['rijk-id zonder Empire-cultuur', { cultureId: 'vlandia', kingdomId: 'empire_s' }, {}, 'vlandia'],
    ['oude mod: naam Empire', {}, { culture: 'Empire' }, 'empire'],
    ['oude mod: naam met hoofdletters', {}, { culture: '  BATTANIA ' }, 'battania'],
    ['oude mod: Nords', {}, { culture: 'Nords' }, 'nord'],
    ['oude mod: Nord', {}, { culture: 'nord' }, 'nord'],
    ['onbekende cultuur met cultuurkleur', { cultureId: 'darshi', cultureColor: '#3e7cb1', color: '#ff0000' }, { culture: 'Darshi' }, 'unknown', '#3E7CB1'],
    ['onbekende cultuur, alleen clankleur', { cultureId: 'darshi', color: '#aa3300' }, {}, 'unknown', '#AA3300'],
    ['onbekende cultuur, ongeldige kleuren', { cultureId: 'darshi', cultureColor: 'red', color: '#12345' }, {}, 'generic'],
    ['onbekende naam zonder id', {}, { culture: 'Darshi' }, 'generic'],
    ['id constructor', { cultureId: 'constructor' }, {}, 'generic'],
    ['id __proto__ (onbekend, dus niet op naam)', { cultureId: '__proto__' }, { culture: 'Empire' }, 'generic'],
    ['naam toString', {}, { culture: 'toString' }, 'generic'],
    ['rijk-id constructor', { cultureId: 'empire', kingdomId: 'constructor' }, {}, 'empire'],
    ['id met hoofdletters (ongeldig)', { cultureId: 'Aserai' }, { culture: 'Vlandia' }, 'vlandia'],
    ['niets', {}, {}, 'generic'],
    ['geen objecten', null, null, 'generic'],
    ['sessiesamenvatting', { cultureId: 'empire', kingdomId: 'empire_s', clan: 'x' }, null, 'empire-south'],
  ];
  const fails = [];
  for (const [name, clan, hero, key, primary] of cases) {
    const got = pickLook(clan, hero);
    const ok = got.key === key && (!primary || got.kit.primary === primary);
    if (!ok) fails.push(`${name}: kreeg ${got.key}${primary ? ' ' + got.kit.primary : ''}, verwacht ${key}${primary ? ' ' + primary : ''}`);
  }

  // Elke kit verwijst alleen naar beelden in het manifest, en elke look heeft een ornament.
  for (const [k, kit] of Object.entries(KITS)) {
    for (const s of kit.scenes || []) {
      if (!Object.hasOwn(IMAGES, `scene-${s}.jpg`)) fails.push(`kit ${k}: scene-${s}.jpg staat niet in het manifest`);
    }
    if (!ornamentFor(kit)) fails.push(`kit ${k}: geen ornament beschikbaar`);
    sceneFor(kit, true);
  }

  // Het webmanifest kan niet uit de kits lezen: de kleuren zijn die van de algemene look in donker, en elk icoon bestaat.
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', PUBLIC), 'utf8'));
  const page = theme.buildTokens(KITS.generic, 'dark').bg.default.toLowerCase();
  for (const key of ['theme_color', 'background_color']) {
    if (manifest[key] !== page) fails.push(`manifest: ${key} is ${manifest[key]}, de algemene look heeft ${page}`);
  }
  for (const icon of manifest.icons) if (!existsSync(new URL(icon.src, PUBLIC))) fails.push(`manifest: ${icon.src} ontbreekt`);

  if (fails.length) {
    console.error(`Lookkeuze: ${fails.length} fout(en):`);
    fails.forEach((f) => console.error(' - ' + f));
    process.exit(1);
  }
  console.log(`Lookkeuze in orde: ${cases.length} gevallen.`);
});
