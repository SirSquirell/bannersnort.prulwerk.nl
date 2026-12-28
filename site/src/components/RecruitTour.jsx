// Recruiting tour op Realm: de rondreis uit tour.js als kaart en als lijst, alleen voor de vorst.
import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { SectionCard, NUM } from './bits.jsx';
import { RouteMap } from './PlaceMap.jsx';
import { T } from '../text.js';
import { n, signed } from '../format.js';
import { whereText, leaderOf, talkPlan } from '../recruit.js';
import AddToPlan from './AddToPlan.jsx';
import { travelText } from '../route.js';

// t: de uitkomst van recruitTour.
export default function RecruitTour({ t, snap }) {
  const R = T.tour;
  const stops = useMemo(() => t.stops.map((s) => ({ name: s.place || s.seat, at: s.at })), [t]);
  // Minder dan 1 kaarteenheid: je bent er al (zelfde grens als de handelsroute).
  const leg = (s, i) => (s.dist < 1 ? (i ? R.samePlace : R.here) : <>{travelText(s.days, s.dist)}, <Box component="span" sx={{ display: 'block' }}>{T.compass[s.dir]}</Box></>);
  return (
    <SectionCard title={R.heading} subheader={R.sub(n(t.stops.length), travelText(t.days, t.dist))} noPad titleId="card-tour">
      <RouteMap snap={snap} here={t.here} stops={stops} />
      <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', '& > li:first-of-type': { borderTop: 0 } }}>
        {t.stops.map((s, i) => (
          <Stack key={i} component="li" direction="row" alignItems="flex-start" spacing={1.5} sx={{ pl: 2, pr: 0.5, py: 1, borderTop: 1, borderColor: 'divider' }}>
            <Typography variant="body2" color="text.secondary" sx={{ ...NUM, minWidth: 16 }}>{n(i + 1)}</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{leaderOf(s.leader, s.name)}</Typography>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{whereText(s)}</Typography>
              {s.kingdom ? <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{s.kingdom}</Typography> : null}
            </Box>
            <Box sx={{ textAlign: 'right', flexShrink: 0, maxWidth: '40%' }}>
              <Typography variant="body2" sx={{ ...NUM, fontWeight: 500 }}>{leg(s, i)}</Typography>
              <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{R.withYou(signed(s.leaderRelation))}</Typography>
            </Box>
            <AddToPlan plan={talkPlan(s)} />
          </Stack>
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>
        {R.rule} {R.note}{t.days === null ? ` ${R.noSpeed}` : ''}
      </Typography>
    </SectionCard>
  );
}
