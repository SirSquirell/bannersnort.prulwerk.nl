// Fief doctor (doctor.js): wat er met dit leengoed mis is en wat je eerst doet, als genummerde stappen. Op Clan > Governors en in
// de dialoog van het leengoed. Alleen tekst; namen van posten komen uit het spel.
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { NUM } from './bits.jsx';
import AddToPlan from './AddToPlan.jsx';
import { T } from '../text.js';
import { doctorSteps } from '../doctor.js';

// level: de kop hierboven; skip: een stap die er vlak naast al staat (het voorstel voor een governor op Governors).
export default function FiefDoctor({ d, level = 'h3', skip }) {
  const steps = d ? doctorSteps(d).filter((s) => s.key !== skip) : [];
  if (!steps.length) return null;
  return (
    <Box>
      <Typography variant="overline" color="text.secondary" component={level} sx={{ display: 'block', lineHeight: 2 }}>{T.doctor.heading}</Typography>
      <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.25, maxWidth: '64ch' }}>
        {steps.map((s, i) => (
          <Box component="li" key={s.key} sx={{ display: 'flex', gap: 1 }}>
            <Typography variant="body2" component="span" sx={{ ...NUM, fontWeight: 600, color: 'primary.main', minWidth: 16 }}>{i + 1}.</Typography>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" sx={{ ...NUM, fontWeight: 600, overflowWrap: 'anywhere' }}>{s.title}</Typography>
              {s.effect ? <Typography variant="body2" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{s.effect}</Typography> : null}
              {s.lines.map((l) => <Typography key={l} variant="body2" color="text.secondary" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{l}</Typography>)}
            </Box>
            {s.plan ? <AddToPlan plan={{ text: s.plan }} sx={{ mt: -0.5, alignSelf: 'flex-start' }} /> : null}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
