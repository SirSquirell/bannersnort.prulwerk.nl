// De cultuurkits: per look de kleuren, de vorm, de sierletter, het ornament en de sfeerbeelden.
// Dit is de enige plek met vaste kleuren. buildTheme() maakt van een kit een compleet thema en
// bewaakt het contrast; componenten lezen alleen uit het thema.
//
// Velden:
//   label        naam van de look (alleen als de data zelf geen cultuurnaam heeft)
//   primary      hoofdkleur, secondary tweede kleur
//   surfaceChroma  hoeveel van de cultuurkleur in de vlakken mag
//   disc, ring   schijf en ring van de badge ('primary' of 'secondary')
//   radius, card vorm van hoeken en kaarten: plain, tinthead, tintborder, double, heavytop, shield, plank
//   font         sierletter voor clannaam en titels (geladen in fonts.js)
//   scenes, ornaments  vaste beeldsleutels in volgorde van voorkeur; zie images.js

const EMPIRE_SHAPE = {
  surfaceChroma: 6, ring: 'secondary', mutedFromSecondary: true,
  radius: 2, card: 'double', caps: true,
  font: 'Cinzel', fontWeight: 600, fallback: 'serif', titleSize: '0.8125rem',
  ornaments: ['empire'],
};

export const KITS = {
  generic: {
    key: 'generic', label: 'BannerSnort',
    primary: '#D9AE45', secondary: '#8E2A2E', surfaceChroma: 4,
    disc: '#4A1518', ring: 'primary',
    radius: 12, card: 'plain',
    font: 'Fraunces', fontWeight: 600, fallback: 'serif',
    scenes: ['generic'], ornaments: ['generic'],
  },
  aserai: {
    key: 'aserai', label: 'Aserai',
    primary: '#E39A3B', secondary: '#C0603A', surfaceChroma: 7,
    disc: '#5A2614', ring: 'primary',
    radius: 16, card: 'tinthead', pill: true,
    font: 'Reem Kufi', fontWeight: 600, fallback: 'sans-serif',
    scenes: ['aserai'], ornaments: ['aserai'],
  },
  battania: {
    key: 'battania', label: 'Battania',
    primary: '#8FBF6A', secondary: '#2F6B45', surfaceChroma: 6,
    disc: '#173A26', ring: 'primary',
    radius: 10, card: 'tintborder',
    font: 'Alegreya SC', fontWeight: 700, fallback: 'serif',
    scenes: ['battania'], ornaments: ['battania'],
  },
  empire: {
    ...EMPIRE_SHAPE, key: 'empire', label: 'Empire',
    primary: '#A982E0', secondary: '#B08D57', disc: '#2E1A4A',
    scenes: ['empire'],
  },
  // De drie rijken: vorm, letter, ornament en dubbele lijnen van Empire, eigen kleuren en beelden.
  'empire-north': {
    ...EMPIRE_SHAPE, key: 'empire-north', label: 'Empire',
    primary: '#9C9BEA', secondary: '#B8BEC8', disc: '#23224A',
    scenes: ['empire-north', 'empire'],
  },
  'empire-west': {
    ...EMPIRE_SHAPE, key: 'empire-west', label: 'Empire',
    primary: '#D9748F', secondary: '#B08D57', disc: '#4A1828',
    scenes: ['empire-west', 'empire'],
  },
  'empire-south': {
    ...EMPIRE_SHAPE, key: 'empire-south', label: 'Empire',
    primary: '#D98AD3', secondary: '#D6B98C', disc: '#44183F',
    scenes: ['empire-south', 'empire'],
  },
  khuzait: {
    key: 'khuzait', label: 'Khuzait',
    primary: '#45BFB0', secondary: '#6BB7E8', surfaceChroma: 6,
    disc: '#0F3B3D', ring: 'primary',
    radius: 20, card: 'plain', pill: true, roundAll: true,
    font: 'Philosopher', fontWeight: 700, fallback: 'sans-serif',
    scenes: ['khuzait'], ornaments: ['khuzait'],
  },
  // Nords (War Sails): verweerd leigroen en roest. Planken: dikke rand links, smalle ornamentstrook
  // onder de kop. Bewust anders dan Sturgia (ijsblauw, rand boven) en Khuzait (helder, rond).
  nord: {
    key: 'nord', label: 'Nords',
    primary: '#8FB3A5', secondary: '#C8793D', surfaceChroma: 5,
    disc: '#1C3530', ring: 'secondary',
    radius: 6, card: 'plank',
    font: 'Grenze', fontWeight: 600, fallback: 'serif', letterSpacing: '0.01em',
    scenes: ['nord'], ornaments: ['nord', 'generic'],
  },
  sturgia: {
    key: 'sturgia', label: 'Sturgia',
    primary: '#6AA6EA', secondary: '#BFD9EA', surfaceChroma: 5,
    disc: '#14273F', ring: 'secondary',
    radius: 2, card: 'heavytop', borderWidth: 2,
    font: 'Oswald', fontWeight: 500, fallback: 'sans-serif', letterSpacing: '0.02em',
    scenes: ['sturgia'], ornaments: ['sturgia'],
  },
  vlandia: {
    key: 'vlandia', label: 'Vlandia',
    primary: '#F0C23A', secondary: '#8E1F2C', surfaceChroma: 5,
    disc: '#5A1119', ring: 'primary',
    radius: 4, card: 'shield',
    font: 'Spectral SC', fontWeight: 600, fallback: 'serif',
    scenes: ['vlandia'], ornaments: ['vlandia'],
  },
};

export const LOOK_KEYS = Object.keys(KITS);

export function kitFor(key) {
  return Object.hasOwn(KITS, key) ? KITS[key] : KITS.generic;
}

// Een kit voor een cultuur die de site niet kent (mods, DLC): de kleuren uit het spel, verder de
// algemene look. Het sfeerbeeld wordt in de cultuurkleur getint. De kleuren zijn al gecontroleerd.
export function kitFromColors(seed, seed2) {
  const g = KITS.generic;
  return {
    ...g, key: 'unknown', label: null,
    primary: seed || g.primary, secondary: seed2 || null, disc: null, surfaceChroma: 4,
    tintScene: true,
  };
}
