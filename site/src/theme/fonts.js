// De sierletter van een look wordt pas geladen als die look gekozen is, zodat een bezoeker niet
// negen lettertypes binnenhaalt. Alleen latin, alleen het gewicht dat de kit gebruikt.
// Roboto (de broodletter) laadt main.jsx altijd.
const LOADERS = {
  Fraunces: () => import('@fontsource/fraunces/latin-600.css'),
  'Reem Kufi': () => import('@fontsource/reem-kufi/latin-600.css'),
  'Alegreya SC': () => import('@fontsource/alegreya-sc/latin-700.css'),
  Cinzel: () => import('@fontsource/cinzel/latin-600.css'),
  Philosopher: () => import('@fontsource/philosopher/latin-700.css'),
  Oswald: () => import('@fontsource/oswald/latin-500.css'),
  'Spectral SC': () => import('@fontsource/spectral-sc/latin-600.css'),
  Grenze: () => import('@fontsource/grenze/latin-600.css'),
};

const loaded = new Set();
export function loadDisplayFont(kit) {
  const name = kit && kit.font;
  if (!name || loaded.has(name) || !Object.hasOwn(LOADERS, name)) return;
  loaded.add(name);
  LOADERS[name]().catch(() => loaded.delete(name));
}
