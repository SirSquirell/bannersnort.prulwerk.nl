// De notities van de speler, met daarin de planlijst (plan.js). Een wijziging is een functie van notities naar notities. Vlak
// voor het bewaren haalt de site de notities opnieuw op en past de wijziging daarop toe, zodat wat een ander scherm intussen
// bewaarde blijft staan. De dienst kent geen versies: bewaren twee schermen in dezelfde fractie van een seconde, dan wint de laatste.
import { useCallback, useMemo, useRef, useState } from 'react';
import { ApiError, AuthError, getNotes, putNotes, errorText } from './api.js';
import { MAX_NOTES } from './plan.js';
import { T } from './text.js';

export function useNotes() {
  const [saved, setSaved] = useState('');
  const [waiting, setWaiting] = useState([]);
  const box = useRef({ queue: [], busy: false, run: 0 }).current;

  // Wat er wacht gaat samen in één keer; wat er intussen bij komt, in de volgende.
  const flush = useCallback(async () => {
    if (box.busy) return;
    box.busy = true;
    while (box.queue.length) {
      const jobs = box.queue.slice();
      const { run } = box;
      const failed = new Map();
      try {
        // eslint-disable-next-line no-await-in-loop
        const { notes } = await getNotes();
        // Een antwoord zonder notities is een fout, geen lege notitie: anders zou bewaren alles wissen.
        if (typeof notes !== 'string') throw new ApiError(500, errorText(500));
        let next = notes;
        jobs.forEach((j) => {
          const v = j.fn(next);
          if (v.length > MAX_NOTES && v.length > next.length) failed.set(j, new ApiError(400, T.plans.full));
          else next = v;
        });
        // Intussen uitgelogd: niet bewaren, het token kan van een andere pagina zijn.
        if (run !== box.run) throw new AuthError('signed out');
        // eslint-disable-next-line no-await-in-loop
        if (next !== notes) await putNotes(next);
        if (run === box.run) setSaved(next);
        jobs.forEach((j) => (failed.has(j) ? j.reject(failed.get(j)) : j.resolve(next)));
      } catch (e) {
        jobs.forEach((j) => j.reject(e));
      }
      box.queue = box.queue.filter((j) => !jobs.includes(j));
      setWaiting(box.queue);
    }
    box.busy = false;
  }, [box]);

  // Geeft een belofte: de bewaarde notities, of de fout. Bij een fout is er niets veranderd. quiet: geen wijziging van de speler.
  const change = useCallback((fn, quiet = false) => new Promise((resolve, reject) => {
    box.queue = [...box.queue, { fn, quiet, resolve, reject }];
    setWaiting(box.queue);
    flush();
  }), [box, flush]);

  // Bij het laden van de pagina, en leeg bij uitloggen: wat nog wacht, hoort bij de vorige.
  const reset = useCallback((notes = '') => {
    box.run += 1;
    box.queue.forEach((j) => j.reject(new AuthError('signed out')));
    box.queue = [];
    setWaiting([]);
    setSaved(notes);
  }, [box]);

  // Wat er wacht staat alvast in beeld, en gaat er weer uit als het bewaren mislukt.
  const notes = useMemo(() => waiting.reduce((t, j) => j.fn(t), saved), [saved, waiting]);
  return { notes, saving: waiting.some((j) => !j.quiet), change, reset };
}
