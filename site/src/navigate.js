// Naar een plek springen vanuit een melding of advies: het onderdeel van een tab kiezen, daarna scrollen en de focus
// zetten. Het gekozen onderdeel blijft bewaard zolang de pagina open is; bewust niet in localStorage.
import { useSyncExternalStore } from 'react';

const chosen = new Map(); // tab → onderdeel
const listeners = new Set();
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let arrival = null; // { id, key, focus, pick }: waar Sections nog heen moet zodra het onderdeel er staat

export const usePart = (id) => useSyncExternalStore(subscribe, () => chosen.get(id));
export function choosePart(id, key) {
  chosen.set(id, key);
  listeners.forEach((fn) => fn());
}

// Van buiten een onderdeel openen; focus is de id van een kop daarin, zonder focus gaat de focus naar de schakelaar. pick is wat er
// dan gekozen is (een plek op de kaart); de kaart leest het bij het openen.
export function openPart(id, key, focus, pick) {
  arrival = { id, key, focus, pick };
  choosePart(id, key);
}
export const arrivingPick = () => (arrival && arrival.pick) || null;
export function takeArrival(id, key) {
  if (!arrival || arrival.id !== id || arrival.key !== key) return null;
  const a = arrival;
  arrival = null;
  return a;
}

// Zet de focus op de kop met deze id en schuif hem onder de plakkende balken. Is het een ingeklapte rij, dan klapt hij
// open. Zonder kop: bovenaan de pagina, met de focus op `fallback` of anders de inhoud.
export function arriveAt(id, fallback) {
  const target = id ? document.getElementById(id) : null;
  const el = target || fallback || document.querySelector('main');
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
  if (!target) { window.scrollTo(0, 0); return; }
  // Na een muisklik toont de browser zelf geen rand bij deze focus; data-arrived (theme/build.js) wel.
  target.dataset.arrived = '';
  target.addEventListener('blur', () => { delete target.dataset.arrived; }, { once: true });
  if (target.getAttribute('aria-expanded') === 'false') target.click();
  scrollUnderBars(el);
}

// Schuif een element onder de plakkende balken, zonder animatie.
export function scrollUnderBars(el) {
  const bars = [...document.querySelectorAll('header, [data-sticky]')]
    .reduce((sum, x) => sum + (getComputedStyle(x).position === 'sticky' ? x.offsetHeight : 0), 0);
  window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - bars - 16);
}
