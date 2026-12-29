// Now > Party: waar je party uit bestaat en wie omhoog kan (troops.js). Alleen tekst uit de data. Wie klaar is voor een upgrade is een
// werklijst voor de speler, dus niet voor een kijker.
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Line } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { T } from '../text.js';
import { n } from '../format.js';

const P = () => T.party;
const Head = ({ children }) => <Typography variant="overline" color="text.secondary" component="h3" sx={{ display: 'block' }}>{children}</Typography>;
const Note = ({ children }) => <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 0.5 }}>{children}</Typography>;

export function TroopKinds({ v, troops }) {
  return (
    <Box>
      <Head>{P().madeOf}</Head>
      {v.kinds.map((k, i) => (
        <Line key={k.key} first={!i} main={P().kinds[k.key]} right={n(k.men)} rightSub={k.wounded ? P().woundedN(n(k.wounded)) : null}
          sub={k.tiers.map((t) => P().tierN(t.tier === null ? null : n(t.tier), n(t.men))).join(' · ')} />
      ))}
      {v.cut ? <Note>{P().cut(n(v.cut), n(v.men), troops === null ? null : n(troops))}</Note> : v.heroes ? <Note>{P().heroes(v.heroes, n(v.heroes))}</Note> : null}
    </Box>
  );
}

// "8 to X, 25 gold each"; het aantal alleen als het per doel verschilt.
function targetText(u, same) {
  const needs = [
    u.gold === null ? null : P().goldEach(n(u.gold)),
    u.item ? P().itemEach(u.item, u.itemHave === null ? null : n(u.itemHave)) : null,
    u.perk === null ? null : P().perkMissing(u.perk),
  ].filter(Boolean);
  return [P().to(u.name, same ? null : n(u.ready)), ...needs].join(', ');
}

export function Upgrades({ v }) {
  if (!v.upgrades.length) return null;
  return (
    <Box sx={{ mt: 2 }}>
      <Head>{P().upgrades(v.ready, n(v.ready))}</Head>
      <ShowAll items={v.upgrades} first={3} min={3} label={P().upgradesLabel} px={0}>
        {(r, i) => (
          <Line key={i} first={!i} main={r.name || T.dash} right={P().readyOf(n(r.ready), n(r.count))}
            sub={r.targets.map((u, j) => <span key={j} style={{ display: 'block' }}>{(j ? P().or : '') + targetText(u, r.targets.every((x) => x.ready === r.ready))}</span>)} />
        )}
      </ShowAll>
      <Note>{P().upgradesNote}</Note>
    </Box>
  );
}
