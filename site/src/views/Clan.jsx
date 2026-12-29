// Tab Clan: per onderdeel één vraag (zie Sections.jsx). Governors: wie bestuurt welk leengoed; People: wie doet wat en wie
// heeft je nodig; Roles: wie past waar; Family: wie hoort bij je en wat is er gebeurd.
import { useState } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import Sections from '../components/Sections.jsx';
import GovernorsCard from '../components/Governors.jsx';
import Roles from '../components/Roles.jsx';
import Family from '../components/Family.jsx';
import { MembersCard, MembersPane, MemberDialog } from '../components/Members.jsx';
import { latestOf } from '../components/DetailDialog.jsx';
import { WIDE_UP } from '../components/bits.jsx';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { arr } from '../format.js';
import { CLAN_PARTS } from '../parts.js';
import { peopleView } from '../people.js';
import { closestRoles } from '../companions.js';

export default function Clan({ mobile }) {
  const { snap, visitor } = useApp();
  // Vanaf 1400 pixels staan de details van een lid op People naast de lijst; verder in een dialoog.
  const wide = useMediaQuery(WIDE_UP, { noSsr: true });
  const [member, setMember] = useState(null);
  const P = T.clan.parts;
  // Wat iemand het best kan leren is raad, dus niet voor een kijker.
  const roles = visitor ? null : closestRoles(snap);
  const people = peopleView(snap).map((r) => ({ ...r, role: roles && roles.get(r.m) }));
  const part = (key, content) => (CLAN_PARTS[key](snap) ? { key, label: P[key], content } : null);
  return (
    <>
      <Sections id="clan" label={P.label} sections={[
        part('governors', <GovernorsCard key={mobile ? 'phone' : 'wide'} snap={snap} mobile={mobile} />),
        part('people', wide ? <MembersPane snap={snap} rows={people} /> : <MembersCard rows={people} onOpen={setMember} />),
        part('roles', <Roles snap={snap} mobile={mobile} />),
        part('family', <Family onOpen={setMember} />),
      ]} />
      <MemberDialog open={Boolean(member)} m={member && latestOf(arr(snap.members), member)} snap={snap} onClose={() => setMember(null)} />
    </>
  );
}
