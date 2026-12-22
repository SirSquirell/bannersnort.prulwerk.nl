// Lange lijst: de eerste rijen en een knop "Show all N" / "Show less". Werkt in een gewone lijst en in een
// tabel (geef dan colSpan mee). Bij vijf rijen of minder staat alles er en is er geen knop.
import { useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import { SmallButton } from './bits.jsx';
import { T } from '../text.js';
import { n } from '../format.js';

const MIN = 5;

// items: alle rijen; children: (item, index) => rij; first: hoeveel er dicht te zien zijn;
// min: tot en met zoveel rijen staat alles er; step: open niet alles in één keer maar zoveel per klik (honderden rijen zijn traag op een telefoon);
// label: waar de knop bij hoort, voor schermlezers; colSpan: in een tabel; px: ruimte naast de knop in een lijst.
export default function ShowAll({ items, children, first = 8, min = MIN, step = Infinity, label, colSpan, px = 2 }) {
  const [extra, setExtra] = useState(0);
  const from = useRef(null);
  // Bij inklappen blijft een knop die in beeld is op zijn plek; anders sta je ineens ver onder de lijst.
  useLayoutEffect(() => {
    if (!from.current) return;
    const { el, top } = from.current;
    from.current = null;
    window.scrollBy(0, el.getBoundingClientRect().top - top);
  }, [extra]);

  // Eén verborgen rij is geen knop waard: die neemt evenveel plaats in.
  const more = items.length > Math.max(first + 1, min);
  const left = items.length - first - extra;
  const open = extra > 0;
  const text = left <= 0 ? T.showLess : left > step ? T.showMore(n(step), n(left)) : T.showAll(n(items.length));
  const toggle = (e) => {
    if (left > 0) { setExtra(extra + step); return; }
    const el = e.currentTarget;
    const { top } = el.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight) from.current = { el, top };
    setExtra(0);
  };
  const button = more ? (
    <SmallButton fullWidth onClick={toggle} aria-expanded={open} aria-label={label ? `${text}: ${label}` : undefined}
      sx={{ borderColor: 'border.main', minHeight: 36, '&:active': { bgcolor: 'action.selected' }, '@media (pointer: coarse)': { minHeight: 44 } }}>
      {text}
    </SmallButton>
  ) : null;
  return (
    <>
      {(more ? items.slice(0, first + extra) : items).map((x, i) => children(x, i))}
      {!button ? null : colSpan ? (
        <TableRow><TableCell colSpan={colSpan}>{button}</TableCell></TableRow>
      ) : <Box sx={{ px, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{button}</Box>}
    </>
  );
}
