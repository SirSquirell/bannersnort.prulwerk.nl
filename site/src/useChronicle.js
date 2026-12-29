// Het antwoord van /v1/chronicle per campagne, in het geheugen. Eén verzoek per campagne; de lopende sessie komt uit /v1/state
// (zie timeline in chronicle.js), want de dienst staat maar 60 keer per uur toe.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, AuthError, getChronicle } from './api.js';
import { useApp } from './context.js';
import { missesSession, timeline } from './chronicle.js';
import { T } from './text.js';

function errorOf(e) {
  const C = T.chronicle.failed;
  if (!(e instanceof ApiError)) return C.other(T.errors.general);
  if (e.status === 429) return C.tooOften(e.wait);
  if (e.status === 404) return C.notYet;
  return C.other(e.message);
}

// entries: per campagnesleutel { answer, error, busy, asked }; asked: de nieuwste sessie toen we het vroegen. Lukt het niet, dan blijft het vorige antwoord staan.
export function useChronicle() {
  const [entries, setEntries] = useState({});
  const busy = useRef(new Set());
  const run = useRef(0);
  const load = useCallback(async (key, newest) => {
    if (busy.current.has(key)) return;
    busy.current.add(key);
    const mine = run.current;
    const put = (x) => { if (mine === run.current) setEntries((all) => ({ ...all, [key]: { ...all[key], ...x } })); };
    put({ busy: true, asked: newest });
    try {
      put({ answer: await getChronicle(key), error: null, busy: false });
    } catch (e) {
      if (!(e instanceof AuthError)) put({ error: errorOf(e), busy: false });
    }
    if (mine === run.current) busy.current.delete(key);
  }, []);
  const reset = useCallback(() => { run.current += 1; busy.current = new Set(); setEntries({}); }, []);
  return { entries, load, reset };
}

// De sessies van de gekozen campagne, voor Chronicle en het verloop van een leengoed. Haalt pas op als `on` waar is en er een sessie is die we
// nog niet hebben; wie het eerst opent haalt op, de ander gebruikt dat antwoord. Na een fout niet vanzelf nog eens: daar is retry voor.
export function useTimeline(on) {
  const { sessions, sessionData, chronicle: { answer, error, busy, asked }, loadChronicle } = useApp();
  const newest = sessions.length ? sessions[0].id : null;
  const missing = missesSession(sessions, answer, sessionData);
  const retry = useCallback(() => loadChronicle(newest), [loadChronicle, newest]);
  useEffect(() => { if (on && missing && !busy && asked !== newest) retry(); }, [on, missing, busy, asked, newest, retry]);
  const list = useMemo(() => timeline(sessions, answer, sessionData), [sessions, answer, sessionData]);
  return { list, answer, error, busy, missing, retry };
}
