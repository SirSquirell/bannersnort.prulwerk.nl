// Logboek van één sessie, met filters per soort. Een rij klapt open naar de details.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { Empty, TOUCH } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { CAT_ICON, EVENTS, EventRow } from './EventRow.jsx';
import { T } from '../text.js';
import { n } from '../format.js';
import { CATS, catOf } from '../model.js';
import { rowsOf } from '../chronicle.js';

// Hoeveel events er per soort zijn; `all` is het totaal.
export function countCats(events) {
  const counts = { all: events.length };
  events.forEach((e) => { const c = catOf(e); counts[c] = (counts[c] || 0) + 1; });
  return counts;
}

// extra: soorten die vóór de vaste staan, als [sleutel, naam].
export function CatChips({ counts, extra = [], value, onChange }) {
  const chips = [...extra, ...CATS.filter(([c]) => c === 'all' || counts[c]).map(([c]) => [c, T.log.cats[c]])];
  return (
    <Box role="group" aria-label={T.log.filter} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      {chips.map(([c, name]) => {
        const on = value === c;
        const Icon = CAT_ICON[c];
        return (
          <Chip key={c} label={`${name} ${n(counts[c])}`} onClick={() => onChange(c)} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
            icon={Icon ? <Icon sx={{ fontSize: 16 }} /> : undefined} />
        );
      })}
    </Box>
  );
}

// s: een sessie uit timeline (chronicle.js); near: zie EventDetail.
export default function EventLog({ s, near }) {
  const [picked, setPicked] = useState('all');
  const [open, setOpen] = useState(() => new Set());
  if (!s.events.length) return <Box sx={{ px: 2, pb: 2 }}><Empty>{T.log.nothing}</Empty></Box>;
  const counts = countCats(s.events);
  const filter = counts[picked] ? picked : 'all';
  const toggle = (key) => setOpen((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });
  return (
    <>
      <Box sx={{ px: 2, pb: 1.5, ...TOUCH }}><CatChips counts={counts} value={filter} onChange={setPicked} /></Box>
      <Box component="ul" sx={EVENTS}>
        <ShowAll key={filter} items={rowsOf(s, filter, '', null)} first={12} step={50} label={T.sessions.log}>
          {({ key, e }) => <EventRow key={key} rowKey={key} e={e} open={open.has(key)} onToggle={toggle} near={near} />}
        </ShowAll>
      </Box>
    </>
  );
}
