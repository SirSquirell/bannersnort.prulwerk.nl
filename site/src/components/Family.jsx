// Clan > Family: volwassenen en kinderen van de clan, plus geboorte, huwelijk en overlijden uit de sessies.
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import { SectionCard, Line, Empty } from './bits.jsx';
import { EventList } from './EventLog.jsx';
import LoadMore from './LoadMore.jsx';
import ShowAll from './ShowAll.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { isNum, obj, arr, txt, str, yes, n } from '../format.js';
import { eventText } from '../model.js';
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
  const { snap, sessions, sessionData } = useApp();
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

  // Tijdlijn uit alle geladen sessies van deze campagne, zonder dubbelen.
  const seen = new Set();
  const items = [];
  sessions.forEach((s) => {
    arr(obj(obj(obj(sessionData[s.id]).session)).events).forEach((e) => {
      if (e.type !== 'birth' && e.type !== 'marriage' && e.type !== 'death') return;
      const key = `${e.type}|${e.day}|${eventText(e)}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push(e);
    });
  });
  items.sort((a, b) => (isNum(b.day) ? b.day : 0) - (isNum(a.day) ? a.day : 0));
  const label = { birth: T.family.born, marriage: T.family.married, death: T.family.died };

  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} md={5}>
        <Stack spacing={2}>
          {adults.length ? (
            <FamilyCard title={T.family.family} titleId="card-family" members={adults} lineOf={lineOf} onOpen={onOpen} />
          ) : null}
          {kids.length ? (
            <FamilyCard title={T.family.children} titleId="card-children" members={kids} lineOf={lineOf} onOpen={onOpen} />
          ) : null}
          {!all.length ? <SectionCard title={T.family.family} titleId="card-family"><Empty>{T.family.none}</Empty></SectionCard> : null}
        </Stack>
      </Grid>
      <Grid item xs={12} md={7}>
        <Stack spacing={2}>
          <Card component="section" aria-labelledby="card-timeline">
            <CardHeader title={T.family.timeline} subheader={T.family.timelineSub} titleTypographyProps={{ component: 'h2', id: 'card-timeline' }} />
            {items.length
              ? <EventList events={items} tagOf={(e) => label[e.type] + (typeof e.date === 'string' && e.date ? ' · ' + e.date : '')} />
              : <Box sx={{ px: 2, pb: 2 }}><Empty>{T.family.noTimeline}</Empty></Box>}
          </Card>
          <LoadMore what={T.sessions.whatEvents} />
        </Stack>
      </Grid>
    </Grid>
  );
}
