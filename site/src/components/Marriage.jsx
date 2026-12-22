// Kaart "Marriage" (snapshot.marriage): getrouwd de partner, anders de lords die je kunt trouwen als tabel.
// Breedtes zoals de relatietabel: vanaf lg alle kolommen, van sm tot lg clan en rijk samen en de trekken
// onder de naam, op de telefoon kaarten. Alleen tekst uit de data.
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { SectionCard, Empty, KV, NUM, toneColor } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n, signed, txt } from '../format.js';
import { relLimits, standing } from '../model.js';
import { marriageView } from '../extras.js';
import { traitList, traitText } from '../traits.js';

// Kleur van een relatie met de drempels uit het spel; zonder drempels alleen het teken.
const relColor = (v, limits) => {
  const st = standing(v, limits);
  if (st) return toneColor(st === 'friend' ? 'up' : st === 'enemy' ? 'down' : null, 'text.primary');
  return v > 0 ? 'success.main' : v < 0 ? 'error.main' : 'text.primary';
};

function Relation({ value, limits }) {
  if (value === null) return <Typography variant="body2" color="text.secondary" component="span">{T.dash}</Typography>;
  return <Typography variant="body2" component="span" sx={{ ...NUM, fontWeight: 500, color: relColor(value, limits) }}>{signed(value)}</Typography>;
}

function Row({ c, wide, limits }) {
  const hasTraits = traitList(c.traits).length > 0;
  return (
    <TableRow hover>
      <TableCell sx={{ minWidth: 140 }}>
        <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
        {!wide && hasTraits ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{traitText(c.traits, { short: true })}</Typography> : null}
      </TableCell>
      <TableCell align="right" sx={NUM}>{c.age === null ? T.dash : n(c.age)}</TableCell>
      {wide ? (
        <>
          <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(c.clan)}</Typography></TableCell>
          <TableCell align="right" sx={NUM}>{c.tier === null ? T.dash : n(c.tier)}</TableCell>
          <TableCell><Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(c.kingdom, T.marriage.noKingdom)}</Typography></TableCell>
        </>
      ) : (
        <>
          <TableCell>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{txt(c.clan)}</Typography>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>{txt(c.kingdom, T.marriage.noKingdom)}</Typography>
          </TableCell>
          <TableCell align="right" sx={NUM}>{c.tier === null ? T.dash : n(c.tier)}</TableCell>
        </>
      )}
      <TableCell align="right"><Relation value={c.relation} limits={limits} /></TableCell>
      {wide ? (
        <TableCell sx={{ maxWidth: 160 }}>
          <Typography variant="caption" component="div" color={hasTraits ? 'text.primary' : 'text.secondary'} sx={NUM}>{traitText(c.traits, { short: true }) || T.dash}</Typography>
        </TableCell>
      ) : null}
    </TableRow>
  );
}

// Kaart op de telefoon: alles wat de tabel toont.
function CandidateCard({ c, limits, first }) {
  const line = [c.age === null ? null : T.rel.ageShort(n(c.age)), c.tier === null ? null : T.rel.tier(n(c.tier))].filter(Boolean).join(' · ');
  return (
    <Box sx={{ px: 2, py: 1.5, borderTop: first ? 0 : 1, borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{c.name}</Typography>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
            {[c.clan, c.kingdom || T.marriage.noKingdom].filter(Boolean).join(' · ')}
          </Typography>
        </Box>
        <Relation value={c.relation} limits={limits} />
      </Box>
      {line ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{line}</Typography> : null}
      {traitList(c.traits).length ? <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>{traitText(c.traits)}</Typography> : null}
    </Box>
  );
}

export default function MarriageCard() {
  const { snap } = useApp();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const wide = useMediaQuery(theme.breakpoints.up('lg'), { noSsr: true });
  const v = marriageView(snap);
  if (!v) return null;
  const limits = relLimits(snap);

  if (v.married) {
    return (
      <SectionCard title={T.marriage.heading} subheader={T.marriage.marriedNote} titleId="card-marriage">
        <KV rows={[[T.marriage.partner, v.spouse || T.marriage.married]]} />
      </SectionCard>
    );
  }
  const list = v.candidates;
  const sub = list.length ? T.marriage.sub(list.length, n(list.length)) : null;
  let body;
  if (!list.length) body = <Box sx={{ px: 2, pb: 2 }}><Empty>{v.listed ? T.marriage.none : T.marriage.noList}</Empty></Box>;
  else if (phone) {
    body = <Box sx={{ borderTop: 1, borderColor: 'divider' }}><ShowAll items={list} label={T.marriage.heading}>{(c, i) => <CandidateCard key={i} c={c} limits={limits} first={i === 0} />}</ShowAll></Box>;
  } else {
    // Eigen scrollgebied, focusbaar zodat het ook met het toetsenbord scrolt (zoals de relatietabel).
    body = (
      <TableContainer tabIndex={0} role="region" aria-label={T.marriage.tableLabel}
        sx={(t) => ({ maxHeight: 'min(60vh, 560px)', borderTop: 1, borderColor: 'divider', '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 } })}>
        <Table stickyHeader size="small" aria-labelledby="card-marriage"
          sx={{ '& th, & td': { px: 1.5, py: 1 }, '& th': { bgcolor: 'background.paper', whiteSpace: 'nowrap' }, '& tbody tr:last-child td': { borderBottom: 0 } }}>
          <TableHead>
            <TableRow>
              <TableCell>{T.marriage.name}</TableCell>
              <TableCell align="right">{T.marriage.age}</TableCell>
              {wide ? (
                <>
                  <TableCell>{T.marriage.clan}</TableCell>
                  <TableCell align="right">{T.marriage.tier}</TableCell>
                  <TableCell>{T.marriage.kingdom}</TableCell>
                </>
              ) : (
                <>
                  <TableCell>{T.rel.clanKingdom}</TableCell>
                  <TableCell align="right">{T.marriage.tier}</TableCell>
                </>
              )}
              <TableCell align="right">{T.marriage.relation}</TableCell>
              {wide ? <TableCell>{T.marriage.traits}</TableCell> : null}
            </TableRow>
          </TableHead>
          <TableBody>{list.map((c, i) => <Row key={i} c={c} wide={wide} limits={limits} />)}</TableBody>
        </Table>
      </TableContainer>
    );
  }
  return (
    <SectionCard title={T.marriage.heading} subheader={sub} noPad titleId="card-marriage">
      {body}
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}>{T.marriage.note}</Typography>
    </SectionCard>
  );
}
