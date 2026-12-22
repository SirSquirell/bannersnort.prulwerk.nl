// Schakelaar tussen de onderdelen van een tab: er staat er steeds één in beeld. Het gekozen onderdeel
// blijft bewaard zolang de pagina open is, ook als je naar een andere tab gaat en terugkomt (navigate.js).
import { useDeferredValue, useId, useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import { keyframes } from '@mui/material/styles';
import { usePart, choosePart, takeArrival, arriveAt } from '../navigate.js';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

// id: sleutel van de tab (voor het onthouden); label: naam van de schakelaar voor schermlezers;
// sections: [{ key, label, content }], null-waarden vallen weg.
export default function Sections({ id, label, sections }) {
  const list = sections.filter(Boolean);
  const picked = usePart(id);
  // De schakelaar reageert meteen; een zwaar onderdeel (honderden rijen) volgt zodra het klaar is.
  const shown = useDeferredValue(picked);
  const [switched, setSwitched] = useState(false);
  const [top, setTop] = useState(0); // hoogte van de kopbalk; de schakelaar plakt daaronder
  const uid = useId();
  const tabsRef = useRef(null);
  const panelRef = useRef(null);
  const find = (key) => list.find((s) => s.key === key) || list[0];

  useLayoutEffect(() => {
    const bar = document.querySelector('header');
    if (!bar) return undefined;
    const ro = new ResizeObserver(() => setTop(bar.offsetHeight));
    ro.observe(bar);
    setTop(bar.offsetHeight);
    return () => ro.disconnect();
  }, []);

  // Na een wissel het begin van het onderdeel in beeld, alleen als je daar voorbij gescrold was.
  useLayoutEffect(() => {
    if (!switched || !tabsRef.current) return;
    const gap = panelRef.current.getBoundingClientRect().top - tabsRef.current.getBoundingClientRect().bottom;
    if (gap < 0) window.scrollBy(0, gap);
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  // Van buiten geopend (een melding of advies): scroll en focus zodra het onderdeel er staat.
  useLayoutEffect(() => {
    const now = list.length ? find(shown).key : null;
    const a = takeArrival(id, now);
    if (a) arriveAt(a.focus, document.getElementById(`${uid}-${now}`));
  });

  if (!list.length) return null;
  const active = find(picked);
  const current = find(shown);
  if (list.length === 1) return current.content;
  const pick = (e, key) => { setSwitched(true); choosePart(id, key); };

  return (
    <Box>
      <Box ref={tabsRef} data-sticky sx={{
        position: 'sticky', top, zIndex: 5, bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider',
        // Een liggende telefoon heeft de hoogte niet over.
        '@media (max-height: 480px)': { position: 'static' },
      }}>
        <Tabs value={active.key} onChange={pick} aria-label={label} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile
          TabIndicatorProps={{ sx: { transition: 'none' } }}
          sx={{ '& .MuiTabs-scrollButtons.Mui-disabled': { opacity: 0.3 } }}>
          {list.map((s) => (
            <Tab key={s.key} value={s.key} label={s.label} id={`${uid}-${s.key}`} aria-controls={`${uid}-panel`}
              sx={(t) => ({
                minWidth: 0, minHeight: 48, px: { xs: 1.5, sm: 2 }, transition: 'none',
                '&:hover': { color: 'text.primary' },
                '&.Mui-selected': { color: 'primary.main' },
                '&:active': { bgcolor: 'action.selected' },
                '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -4 },
              })} />
          ))}
        </Tabs>
      </Box>
      <Box key={current.key} ref={panelRef} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${current.key}`}
        sx={{ pt: 2, ...(switched ? { animation: `${fadeIn} 120ms linear`, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } } : {}) }}>
        {current.content}
      </Box>
    </Box>
  );
}
