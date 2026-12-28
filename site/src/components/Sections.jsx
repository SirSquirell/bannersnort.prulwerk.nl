// Schakelaar tussen de onderdelen van een tab: er staat er steeds één in beeld. Het gekozen onderdeel
// blijft bewaard zolang de pagina open is, ook als je naar een andere tab gaat en terugkomt (navigate.js).
import { useDeferredValue, useId, useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import { keyframes } from '@mui/material/styles';
import { GoIcon } from './icons.js';
import { usePart, choosePart, takeArrival, arriveAt } from '../navigate.js';

const fadeIn = keyframes({ from: { opacity: 0 }, to: { opacity: 1 } });

// Rand van een schakelaar die niet past: hij loopt over in de achtergrond, met een haakje. Zo is te zien dat er meer
// is, zonder de 80 pixels van twee pijlknoppen. Vegen of de half zichtbare tab aantikken schuift hem verder.
function Edge({ side }) {
  return (
    <Box aria-hidden="true" sx={(t) => ({
      position: 'absolute', top: 0, bottom: 0, [side]: 0, width: 40, zIndex: 1, pointerEvents: 'none', color: 'text.secondary',
      display: 'flex', alignItems: 'center', justifyContent: side === 'right' ? 'flex-end' : 'flex-start',
      background: `linear-gradient(to ${side}, transparent, ${t.palette.background.default} 65%)`,
    })}>
      <GoIcon sx={{ fontSize: 20, transform: side === 'left' ? 'rotate(180deg)' : 'none' }} />
    </Box>
  );
}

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
  const [more, setMore] = useState({ left: false, right: false }); // aan welke kant onderdelen buiten beeld staan
  const find = (key) => list.find((s) => s.key === key) || list[0];

  useLayoutEffect(() => {
    const bar = document.querySelector('header');
    if (!bar) return undefined;
    const ro = new ResizeObserver(() => setTop(bar.offsetHeight));
    ro.observe(bar);
    setTop(bar.offsetHeight);
    return () => ro.disconnect();
  }, []);

  const count = list.length;
  useLayoutEffect(() => {
    const el = tabsRef.current && tabsRef.current.querySelector('.MuiTabs-scroller');
    if (!el) return undefined;
    const look = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    look();
    el.addEventListener('scroll', look, { passive: true });
    const ro = new ResizeObserver(look);
    ro.observe(el);
    ro.observe(el.firstElementChild); // de letters laden later en maken de tabs breder of smaller
    return () => { el.removeEventListener('scroll', look); ro.disconnect(); };
  }, [count]);

  // Het gekozen onderdeel in het midden, dus nooit onder een rand. Vóór het effect van MUI, dat er anders heen schuift.
  const activeKey = count ? find(picked).key : null;
  useLayoutEffect(() => {
    const tab = document.getElementById(`${uid}-${activeKey}`);
    const el = tab && tab.closest('.MuiTabs-scroller');
    if (el) el.scrollLeft += tab.getBoundingClientRect().left - el.getBoundingClientRect().left - (el.clientWidth - tab.offsetWidth) / 2;
  }, [activeKey, uid, more.left, more.right]);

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
        '@media (max-height: 480px)': { position: 'relative', top: 'auto' },
      }}>
        <Tabs value={active.key} onChange={pick} aria-label={label} variant="scrollable" scrollButtons={false}
          TabIndicatorProps={{ sx: { transition: 'none' } }}>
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
        {more.left ? <Edge side="left" /> : null}
        {more.right ? <Edge side="right" /> : null}
      </Box>
      <Box key={current.key} ref={panelRef} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-${current.key}`}
        style={{ '--bars': `${top + 49}px` }}
        sx={{ pt: 2, ...(switched ? { animation: `${fadeIn} 120ms linear`, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } } : {}) }}>
        {current.content}
      </Box>
    </Box>
  );
}
