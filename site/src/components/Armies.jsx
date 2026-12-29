// Realm > War: wie wat belegert en waar de legers van je rijk zijn (armies.js), als korte lijst boven de kaart. De nummers zijn die
// op de kaart. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { SectionCard, Empty, NUM, toneColor } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { T } from '../text.js';
import { obj, str, n, plural } from '../format.js';
import { besieger, siegeFacts } from '../doctor.js';

const A = () => T.armies;
const TONES = { mine: 'down', own: 'warn' };

function Row({ nr, main, right, tone, lines, first }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.5, px: 2, py: 1.25, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      {nr === undefined ? null : (
        <Typography variant="body2" component="span" aria-hidden="true" sx={{ ...NUM, fontWeight: 600, minWidth: 20 }}>{nr === null ? T.dash : n(nr)}</Typography>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{main}</Typography>
          <Typography variant="body2" sx={{ ...NUM, flexShrink: 0, fontWeight: tone ? 600 : 400, color: toneColor(tone, 'text.secondary') }}>{right}</Typography>
        </Box>
        {lines.filter(Boolean).map((l) => <Typography key={l} variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{l}</Typography>)}
      </Box>
    </Box>
  );
}

// Twee groepen naast elkaar zodra daar plaats voor is; de kop per groep alleen als ze er allebei zijn.
function Group({ title, children }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      {title ? <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block', px: 2, pt: 1, lineHeight: 2 }}>{title}</Typography> : null}
      {children}
    </Box>
  );
}

// told: garnizoen en voedsel staan al bij Fiefs at risk.
const siegeLines = (snap, s, told) => {
  const who = besieger(s);
  if (s.kind !== 'mine') return [who ? (s.kind === 'attack' ? A().led(s.by || who) : A().by(who)) : null];
  const { holds, ...facts } = siegeFacts(snap, s);
  return [who ? A().by(who) : A().unknownBy, told && s.fief ? null : holds, ...Object.values(facts)];
};
const armySub = (a) => [a.at || a.near ? null : A().noPlace, a.near ? A().near(a.near) : null, a.parties === null ? null : plural(a.parties, 'party')].filter(Boolean).join(' · ');

export default function ArmiesCard({ snap, scene: { sieges, armies, map }, told }) {
  const both = sieges.length > 0 && Boolean(armies);
  const list = armies || [];
  const numbered = Boolean(map) && list.some((a) => a.nr !== null);
  const title = A().heading[both ? 'both' : sieges.length ? 'sieges' : 'armies'];
  return (
    <SectionCard title={title} subheader={A().sub(str(obj(snap.kingdom).name) || str(obj(snap.clan).kingdom))} noPad titleId="card-armies">
      <Box sx={{ display: 'grid', alignItems: 'start', columnGap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: both ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' } }}>
        {sieges.length ? (
          <Group title={both ? A().sieges : null}>
            <ShowAll items={sieges} first={5} label={A().sieges}>
              {(s, i) => <Row key={s.name} first={!i} main={s.name} right={A().kinds[s.kind]} tone={TONES[s.kind]} lines={siegeLines(snap, s, told)} />}
            </ShowAll>
          </Group>
        ) : null}
        {armies ? (
          <Group title={both ? A().armies : null}>
            {!list.length ? <Box sx={{ px: 2 }}><Empty>{A().none}</Empty></Box> : (
              <ShowAll items={list} first={5} label={A().armies}>
                {(a, i) => <Row key={a.key} nr={numbered ? a.nr : undefined} first={!i} main={a.name} right={a.men === null ? T.dash : plural(a.men, 'man')} lines={[a.objective, armySub(a)]} />}
              </ShowAll>
            )}
          </Group>
        ) : null}
      </Box>
      {numbered ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1, borderTop: 1, borderColor: 'divider' }}>{A().numbers}</Typography> : null}
    </SectionCard>
  );
}
