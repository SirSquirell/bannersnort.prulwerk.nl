// Logboek van een sessie, met filters per soort. Ook gebruikt voor de familietijdlijn.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Avatar from '@mui/material/Avatar';
import Typography from '@mui/material/Typography';
import { BattleIcon, TradeIcon, BirthIcon, SkillIcon, RealmIcon, OtherIcon, ShipIcon } from './icons.js';
import { Empty, NUM } from './bits.jsx';
import { T } from '../text.js';
import { txt, dayLabel } from '../format.js';
import { CATS, catOf, eventText, eventDetail, isNaval } from '../model.js';
import { n } from '../format.js';

const CAT_ICON = { battle: BattleIcon, fleet: ShipIcon, trade: TradeIcon, family: BirthIcon, skills: SkillIcon, realm: RealmIcon, other: OtherIcon };

export function EventItem({ e, tag, first }) {
  const Icon = isNaval(e) ? ShipIcon : CAT_ICON[catOf(e)] || OtherIcon;
  const bad = (e.type === 'battle' && e.result === 'lost') || e.type === 'shipLost';
  const detail = eventDetail(e);
  const when = [tag, dayLabel(e)].filter(Boolean).join(' · ');
  return (
    <Stack component="li" direction="row" spacing={1.5} alignItems="flex-start" sx={{ px: 2, py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider', listStyle: 'none' }}>
      <Avatar sx={{ width: 28, height: 28, bgcolor: 'action.selected', color: bad ? 'error.main' : 'text.secondary', mt: 0.25 }} aria-hidden="true">
        <Icon sx={{ fontSize: 16 }} />
      </Avatar>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{eventText(e)}</Typography>
        {detail ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{detail}</Typography> : null}
      </Box>
      {when ? <Typography variant="caption" color="text.secondary" sx={{ ...NUM, flexShrink: 0, textAlign: 'right', maxWidth: '40%' }}>{when}</Typography> : null}
    </Stack>
  );
}

export function EventList({ events, tagOf }) {
  return (
    <Box component="ul" sx={{ m: 0, p: 0 }}>
      {events.map((e, i) => <EventItem key={i} e={e} first={i === 0} tag={tagOf ? tagOf(e) : txt(e.date, '')} />)}
    </Box>
  );
}

export default function EventLog({ events }) {
  const [filter, setFilter] = useState('all');
  if (!events.length) return <Box sx={{ px: 2, pb: 2 }}><Empty>{T.log.nothing}</Empty></Box>;
  const counts = {};
  events.forEach((e) => { const c = catOf(e); counts[c] = (counts[c] || 0) + 1; });
  const active = filter !== 'all' && !counts[filter] ? 'all' : filter;
  const shown = events.filter((e) => active === 'all' || catOf(e) === active).slice().reverse();
  return (
    <Box>
      <Box role="group" aria-label={T.log.filter} sx={{ px: 2, pb: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {CATS.filter(([c]) => c === 'all' || counts[c]).map(([c]) => {
          const on = active === c;
          const Icon = CAT_ICON[c];
          return (
            <Chip key={c} label={`${T.log.cats[c]} ${n(c === 'all' ? events.length : counts[c])}`} onClick={() => setFilter(c)}
              aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
              icon={Icon ? <Icon sx={{ fontSize: 16 }} /> : undefined} />
          );
        })}
      </Box>
      <EventList events={shown} />
    </Box>
  );
}
