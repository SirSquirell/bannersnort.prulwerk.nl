// Welke beelden er in public/img/ staan. GitHub Pages geeft geen mapinhoud, dus de site leest het
// hier af en vraagt nooit een beeld op dat er niet is (geen 404 in de console).
// true = aanwezig, false = nog niet geleverd. Een nieuw beeld aanzetten is één regel.
// Alle sleutels zijn vaste namen uit de kits; een id uit het spel komt nooit in een pad.
export const IMAGES = {
  'zwijn.png': true,
  'home.jpg': true,
  'embleem-64.png': true,
  'embleem-128.png': true,
  'embleem-256.png': true,
  'embleem-512.png': true,

  'scene-generic.jpg': true, 'scene-generic-dusk.jpg': true,
  'scene-aserai.jpg': true, 'scene-aserai-dusk.jpg': true,
  'scene-battania.jpg': true, 'scene-battania-dusk.jpg': true,
  'scene-empire.jpg': true, 'scene-empire-dusk.jpg': true,
  'scene-empire-north.jpg': true, 'scene-empire-north-dusk.jpg': true,
  'scene-empire-west.jpg': true, 'scene-empire-west-dusk.jpg': true,
  'scene-empire-south.jpg': true, 'scene-empire-south-dusk.jpg': true,
  'scene-khuzait.jpg': true, 'scene-khuzait-dusk.jpg': true,
  'scene-nord.jpg': true, 'scene-nord-dusk.jpg': true,
  'scene-sturgia.jpg': true, 'scene-sturgia-dusk.jpg': true,
  'scene-vlandia.jpg': true, 'scene-vlandia-dusk.jpg': true,

  'ornament-generic.png': true,
  'ornament-aserai.png': true,
  'ornament-battania.png': true,
  'ornament-empire.png': true,
  'ornament-khuzait.png': true,
  'ornament-nord.png': true,
  'ornament-sturgia.png': true,
  'ornament-vlandia.png': true,
};

export const hasImage = (name) => Object.hasOwn(IMAGES, name) && IMAGES[name] === true;
export const imgUrl = (name) => (hasImage(name) ? 'img/' + name : null);

// Eerste sfeerbeeld uit de voorkeurlijst van de kit. Donker: schemer, anders dag; licht: dag.
// Geeft { src, dusk } of null (dan tekent de site een verloop in de themakleur).
export function sceneFor(kit, dark) {
  for (const key of kit.scenes || []) {
    if (dark && hasImage(`scene-${key}-dusk.jpg`)) return { src: imgUrl(`scene-${key}-dusk.jpg`), dusk: true };
    if (hasImage(`scene-${key}.jpg`)) return { src: imgUrl(`scene-${key}.jpg`), dusk: false };
  }
  return null;
}

export function ornamentFor(kit) {
  for (const key of kit.ornaments || []) if (hasImage(`ornament-${key}.png`)) return imgUrl(`ornament-${key}.png`);
  return null;
}
