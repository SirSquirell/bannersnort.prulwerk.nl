// Fiefs at risk op Realm > War: je leengoederen op volgorde van risk.js, met de reden in gewone cijfers. Een rij opent het leengoed. Niet
// voor een kijker.
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { SectionCard, NUM, toneColor } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { GoIcon } from './icons.js';
import { T } from '../text.js';
import { n } from '../format.js';
import { CLOSE, foeText } from '../risk.js';
import { FOOD_SOON, insideBits } from '../doctor.js';

const FIRST = 3;
const reasonOf = (r) => (r.siege ? [T.risk.siege, 'down'] : r.close ? [T.risk.close, 'warn'] : null);

function Fief({ r, first, onOpen }) {
  const reason = reasonOf(r);
  const line = (text) => (text ? <Typography component="span" variant="caption" color="text.secondary" sx={{ display: 'block', ...NUM, overflowWrap: 'anywhere' }}>{text}</Typography> : null);
  return (
    <ButtonBase onClick={() => onOpen(r.fief)} sx={(t) => ({
      width: '100%', minHeight: 52, display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1, textAlign: 'left', borderTop: first ? 0 : 1, borderColor: 'divider',
      '&:hover': { bgcolor: 'action.hover' }, '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -3 },
    })}>
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
          <Typography component="span" variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{r.fief.name}</Typography>
          {reason ? <Typography component="span" variant="body2" sx={{ flexShrink: 0, fontWeight: 600, color: toneColor(reason[1]) }}>{reason[0]}</Typography> : null}
        </Box>
        {line(insideBits(r.fief).join(', '))}
        {line(foeText(r.foe))}
      </Box>
      <GoIcon sx={{ fontSize: 20, color: 'text.secondary' }} aria-hidden="true" />
    </ButtonBase>
  );
}

export default function FiefsAtRisk({ risk, onOpen }) {
  const R = T.risk;
  const travel = risk.rows.some((r) => r.foe && r.foe.days !== null);
  return (
    <SectionCard title={R.heading} subheader={R.sub} noPad titleId="card-risk">
      <ShowAll items={risk.rows} first={FIRST} min={FIRST} label={R.heading}>{(r, i) => <Fief key={i} r={r} first={!i} onOpen={onOpen} />}</ShowAll>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>
        {[R.rule(n(CLOSE), n(FOOD_SOON)), risk.placed ? (travel ? R.travel : null) : R.noMap].filter(Boolean).join(' ')}
      </Typography>
    </SectionCard>
  );
}
