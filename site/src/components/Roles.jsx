// Clan > Roles: per rol wie in je clan en onder de wanderers het beste past (roleView in companions.js). Vanaf md naast
// elkaar, daaronder één rol tegelijk.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import { SectionCard, Empty, TOUCH, displaySx } from './bits.jsx';
import { CandidateRow, Overline } from './Candidate.jsx';
import { T } from '../text.js';
import { roleView, hasWanderers } from '../companions.js';

const C = () => T.companions;

function RoleCard({ r, wanderers }) {
  const secondLabel = r.skills[1] || null;
  const list = (items, empty) => (items.length
    ? items.map((c, i) => <CandidateRow key={i} c={c} first={i === 0} secondLabel={secondLabel} />)
    : <Empty>{empty}</Empty>);
  return (
    <SectionCard title={C().role[r.key]} subheader={C().rankedBy(r.skills.join(C().then))} titleId={`card-role-${r.key}`} sx={{ height: '100%' }}>
      <Overline>{C().inClan}</Overline>
      {list(r.clan, C().noOneClan)}
      {wanderers ? (
        <>
          <Box sx={{ mt: 1 }}><Overline>{C().toRecruit}</Overline></Box>
          {list(r.wanderers, C().noWanderer)}
        </>
      ) : null}
    </SectionCard>
  );
}

export default function Roles({ snap, mobile }) {
  const wanderers = hasWanderers(snap);
  const roles = roleView(snap);
  const [role, setRole] = useState(roles[0].key);
  return (
    <Box component="section" aria-labelledby="roles-title">
      <Box sx={{ mb: 1.5 }}>
        <Typography component="h2" id="roles-title" sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.3 })}>{C().roles}</Typography>
        <Typography variant="body2" color="text.secondary">{wanderers ? C().rolesSub : C().rolesSubClan}</Typography>
        {wanderers ? null : <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{C().noWanderersData}</Typography>}
      </Box>
      {mobile ? (
        <Stack spacing={1.5} sx={TOUCH}>
          <TextField select size="small" fullWidth label={C().chooseRole} value={role} onChange={(e) => setRole(e.target.value)}>
            {roles.map((r) => <MenuItem key={r.key} value={r.key} sx={{ minHeight: 44 }}>{C().role[r.key]}</MenuItem>)}
          </TextField>
          <RoleCard r={roles.find((r) => r.key === role)} wanderers={wanderers} />
        </Stack>
      ) : (
        <Grid container spacing={2} alignItems="stretch">
          {roles.map((r) => (
            <Grid item xs={12} md={6} lg={4} key={r.key}>
              <RoleCard r={r} wanderers={wanderers} />
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  );
}
