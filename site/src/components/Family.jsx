// Clan > Family: volwassenen en kinderen van de clan, met een knop naar de familie in Chronicle.
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import { SectionCard, SmallButton, Line, Empty, TOUCH } from './bits.jsx';
import ShowAll from './ShowAll.jsx';
import { GoIcon } from './icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, str, yes, n } from '../format.js';
import { traitText } from '../traits.js';
import { marriageView } from '../extras.js';

// Eén rij per familielid, als knop naar de details.
function FamilyCard({ title, titleId, members, lineOf, onOpen }) {
  return (
    <SectionCard title={title} subheader={n(members.length)} noPad titleId={titleId}>
      <List disablePadding>
        <ShowAll items={members} first={12} label={title}>
          {(m, i) => (
            <ListItemButton key={i} onClick={() => onOpen(m)} aria-label={T.member.open(txt(m.name))} sx={{ px: 2, py: 0, borderTop: 1, borderColor: 'divider', borderRadius: 0 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}><Line first {...lineOf(m)} /></Box>
            </ListItemButton>
          )}
        </ShowAll>
      </List>
    </SectionCard>
  );
}

export default function Family({ onOpen }) {
  const { snap, open, visitor } = useApp();
  const all = arr(snap.members).filter((m) => !yes(m.isCompanion));
  const adults = all.filter((m) => !yes(m.isChild));
  const kids = all.filter((m) => yes(m.isChild));
  // Karaktertrekken staan alleen bij de held zelf in de upload.
  const hero = obj(snap.hero);
  const traits = traitText(hero.traits);
  const marriage = marriageView(snap);
  const heroLines = [marriage && marriage.married ? T.family.marriedTo(marriage.spouse) : null, str(hero.culture) ? T.clan.culture(hero.culture) : null, traits ? T.traits.hero(traits) : null];
  const lineOf = (m) => ({
    main: txt(m.name),
    sub: (
      <>
        {[isNum(m.age) ? T.family.years(n(m.age)) : null, yes(m.isMain) ? T.family.you : null, !yes(m.isChild) && isNum(m.level) ? T.clan.level(n(m.level)) : null].filter(Boolean).join(' · ')}
        {(yes(m.isMain) ? heroLines : [str(m.spouse) ? T.family.marriedTo(m.spouse) : null]).filter(Boolean).map((x) => <Box key={x}>{x}</Box>)}
      </>
    ),
    right: yes(m.prisoner) ? T.member.prisonerLower : txt(m.settlement, txt(m.party, '')),
    tone: yes(m.prisoner) ? 'down' : null,
  });

  return (
    <Stack spacing={2} alignItems="flex-start">
      <Box sx={{ width: '100%', display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' } }}>
        {adults.length ? <FamilyCard title={T.family.family} titleId="card-family" members={adults} lineOf={lineOf} onOpen={onOpen} /> : null}
        {kids.length ? <FamilyCard title={T.family.children} titleId="card-children" members={kids} lineOf={lineOf} onOpen={onOpen} /> : null}
        {!all.length ? <SectionCard title={T.family.family} titleId="card-family"><Empty>{T.family.none}</Empty></SectionCard> : null}
      </Box>
      {visitor ? null : <Box sx={TOUCH}><SmallButton onClick={() => open({ page: 'chronicle', part: 'family' })} endIcon={<GoIcon sx={{ fontSize: 18 }} />}>{T.family.timeline}</SmallButton></Box>}
    </Stack>
  );
}
