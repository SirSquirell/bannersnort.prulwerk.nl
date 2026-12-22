// Vers houden: de stand opnieuw ophalen zolang het venster in beeld is, en bij terugkeer naar het venster.
// Een verborgen venster vraagt niets. Fouten zijn stil: de oude stand blijft staan.
import { useEffect, useRef } from 'react';
import { ApiError } from './api.js';

const EVERY = 2 * 60 * 1000;
const ON_RETURN = 60 * 1000; // bij terugkeer alleen als de laatste ophaal ouder is
const BACK_OFF = 10 * 60 * 1000; // na 429 (te veel verzoeken) of 503 (dienst op pauze)

// on: er staat een ingelogde pagina; run: haalt op en verwerkt, en gooit bij een fout.
export function useRefresh(on, run) {
  const runRef = useRef(run);
  runRef.current = run;
  const busy = useRef(false);
  const notBefore = useRef(0);

  useEffect(() => {
    if (!on) return undefined;
    let timer;
    let stopped = false;
    let last = Date.now(); // de pagina is net geladen
    const visible = () => document.visibilityState === 'visible';
    const plan = () => {
      clearTimeout(timer);
      if (!stopped && visible()) timer = setTimeout(tick, Math.max(last + EVERY, notBefore.current) - Date.now());
    };
    const tick = async () => {
      if (busy.current) return;
      busy.current = true;
      last = Date.now();
      try {
        await runRef.current();
      } catch (e) {
        if (e instanceof ApiError && (e.status === 429 || e.status === 503)) notBefore.current = Date.now() + BACK_OFF;
      }
      busy.current = false;
      plan();
    };
    const onVisibility = () => {
      if (visible() && Date.now() - last > ON_RETURN && Date.now() >= notBefore.current) tick();
      else plan();
    };
    document.addEventListener('visibilitychange', onVisibility);
    plan();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [on]);
}
