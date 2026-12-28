// Kaart "Workshops" op Now > Money (workshops.js): wat elke werkplaats uitbetaalt, en bij een die niets betaalt de stand van de kas,
// de oorzaak en wat de dorpen van die stad maken. Hooguit één werkplaats krijgt een voorstel om om te zetten, met de sommen erbij.
import { useMemo } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import AddToPlan from './AddToPlan.jsx';
import { SectionCard, Line, NUM } from './bits.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, plural, txt } from '../format.js';
import { causeText, goodsText, tillText, workshopsView } from '../workshops.js';

const W = T.workshops;

function Convert({ c }) {
  return (
    <Box sx={{ mt: 1, px: 1.5, py: 1, borderRadius: 1, border: 1, borderColor: 'divider' }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
        <Typography variant="body2" component="h3" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{W.convert(c.to)}</Typography>
        <AddToPlan plan={{ text: T.plans.todo.convert(c.town, c.from, c.to) }} sx={{ my: -0.75 }} />
      </Stack>
      {[W.gain(n(c.then), c.from, n(c.now)), W.cost(n(c.cost), plural(c.days, 'day')), W.basis(c.town, goodsText(c.inputs), goodsText(c.outputs))].map((x) => (
        <Typography key={x} variant="body2" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{x}</Typography>
      ))}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 0.5 }}>{W.estimate}</Typography>
    </Box>
  );
}

function Row({ r, convert, first }) {
  const pays = r.profit !== 0;
  const extra = [
    r.cause ? { key: 'cause', text: causeText(r), strong: true } : null,
    !pays && r.town && r.produces.length ? { key: 'produces', text: W.produces(r.town, r.produces.join(', ')) } : null,
  ].filter(Boolean);
  return (
    <Box sx={{ borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Line first main={txt(r.type)} sub={T.finance.workshopIn(txt(r.town))}
        right={pays ? n(r.profit) : W.nothing} rightSub={pays ? (r.perDay === null ? null : T.finance.perDayApprox(n(r.perDay))) : tillText(r)} />
      {extra.length || convert ? (
        <Box sx={{ mt: -0.5, pb: 1.25 }}>
          {extra.map((x) => <Typography key={x.key} variant="body2" color={x.strong ? 'text.primary' : 'text.secondary'} sx={{ ...NUM, overflowWrap: 'anywhere' }}>{x.text}</Typography>)}
          {convert ? <Convert c={convert} /> : null}
        </Box>
      ) : null}
    </Box>
  );
}

export default function WorkshopsCard({ snap }) {
  const { visitor } = useApp();
  const v = useMemo(() => workshopsView(snap), [snap]);
  if (!v) return null;
  return (
    <SectionCard title={T.finance.workshops} subheader={`${plural(v.rows.length, 'workshop')} · ${T.finance.workshopsNote}`} titleId="card-workshops">
      {v.rows.map((r, i) => <Row key={i} r={r} first={i === 0} convert={!visitor && v.convert && v.convert.index === i ? v.convert : null} />)}
      {v.rows.some((r) => r.profit === 0) ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, pt: 1.25, borderTop: 1, borderColor: 'divider' }}>{W.note}</Typography> : null}
    </SectionCard>
  );
}
