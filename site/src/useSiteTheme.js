// Het thema van de pagina: de look, licht of donker en de kleur van de statusbalk. Voor de eigen pagina (App.jsx) en een
// gedeelde (Visitor.jsx).
import { useEffect, useMemo, useState } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { DEMO, store } from './api.js';
import { KITS, kitFromColors, buildTheme, safeHex } from './theme/index.js';
import { loadDisplayFont } from './theme/fonts.js';
import { T } from './text.js';

const params = new URLSearchParams(window.location.search);
export const GENERIC = { kit: KITS.generic, key: 'generic', via: 'generic' };

// Alleen in de demo: ?look=<sleutel>, ?seed=RRGGBB (&seed2=RRGGBB) en ?mode=light|dark.
function demoLook() {
  if (!DEMO) return null;
  const look = params.get('look');
  if (look && Object.hasOwn(KITS, look)) return { kit: KITS[look], key: look, via: 'param' };
  const hex = (v) => safeHex('#' + String(v || '').replace(/^#/, ''));
  const seed = hex(params.get('seed'));
  if (seed) return { kit: kitFromColors(seed, hex(params.get('seed2'))), key: 'unknown', via: 'param' };
  return null;
}
export const OVERRIDE = demoLook();

function initialMode(keep) {
  const q = params.get('mode');
  if (DEMO && (q === 'light' || q === 'dark')) return q;
  const saved = keep ? store.get('bs.mode') : null;
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

// ready: de tabs staan in beeld; keep: lees en onthoud de keuze voor licht of donker (niet voor een kijker).
export function useSiteTheme(kit, { ready, keep }) {
  const [mode, setModeState] = useState(() => initialMode(keep));
  const setMode = (m) => { setModeState(m); if (keep) store.set('bs.mode', m); };
  // Vraagt het systeem om meer contrast, dan worden scheidingslijnen stevige lijnen (zie tokens.js).
  const moreContrast = useMediaQuery('(prefers-contrast: more)', { noSsr: true });
  const theme = useMemo(() => buildTheme(kit, mode, { moreContrast }), [kit, mode, moreContrast]);
  const mobile = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });

  useEffect(() => { loadDisplayFont(kit); }, [kit]);
  useEffect(() => {
    document.documentElement.lang = T.lang;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'theme-color'); document.head.appendChild(meta); }
    // Als app op het beginscherm kleurt dit de statusbalk: op de telefoon net als de kopbalk.
    const bar = mode === 'dark' || (mobile && ready) ? 'paper' : 'default';
    meta.setAttribute('content', theme.palette.background[bar]);
  }, [theme, mode, mobile, ready]);
  return { theme, mode, setMode, mobile };
}
