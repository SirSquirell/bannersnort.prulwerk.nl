// Tab Plans: eigen notities voor de volgende sessie, naast wat er aandacht vraagt.
import { useState } from 'react';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { SectionCard, Lines } from '../components/bits.jsx';
import { WarnIcon, ErrorIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { messageOf } from '../api.js';
import { strs } from '../format.js';
import { alerts } from '../model.js';
import { questItems } from './Now.jsx';

export default function Plans() {
  const { snap, notes, saveNotes } = useApp();
  const [text, setText] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const decisions = strs(snap.decisions);
  const list = alerts(snap);

  const save = async () => {
    setBusy(true);
    setStatus(T.plans.saving);
    try {
      await saveNotes(text);
      setStatus(T.plans.saved);
    } catch (e) {
      setStatus(T.plans.notSaved(messageOf(e)));
    }
    setBusy(false);
  };

  const attention = list.map((a, i) => ({
    key: i,
    main: a.text,
    icon: a.level === 'bad'
      ? <ErrorIcon sx={{ fontSize: 18, color: 'error.main', flexShrink: 0 }} aria-label={T.alert.urgent} />
      : <WarnIcon sx={{ fontSize: 18, color: 'warning.main', flexShrink: 0 }} aria-label={T.alert.warning} />,
  }));

  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} md={6}>
        <SectionCard title={T.plans.heading} subheader={T.plans.sub} titleId="card-notes">
          <TextField
            multiline minRows={10} fullWidth value={text} onChange={(e) => setText(e.target.value)}
            placeholder={T.plans.placeholder} inputProps={{ maxLength: 20000, 'aria-label': T.plans.label }}
          />
          <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 2 }}>
            <Button variant="contained" disableElevation onClick={save} disabled={busy}>{T.plans.save}</Button>
            <Typography variant="body2" color="text.secondary" role="status">{status}</Typography>
          </Stack>
        </SectionCard>
      </Grid>
      <Grid item xs={12} md={6}>
        <Stack spacing={2}>
          <SectionCard title={T.plans.attention} titleId="card-attention">
            <Lines items={attention} empty={T.alert.nothing} />
          </SectionCard>
          {decisions.length ? (
            <SectionCard title={T.plans.openDecisions} titleId="card-open-decisions">
              <Lines items={decisions.map((d, i) => ({ key: i, main: d }))} />
            </SectionCard>
          ) : null}
          <SectionCard title={T.quests.heading} titleId="card-plan-quests">
            <Lines items={questItems(snap)} empty={T.quests.none} />
          </SectionCard>
        </Stack>
      </Grid>
    </Grid>
  );
}
