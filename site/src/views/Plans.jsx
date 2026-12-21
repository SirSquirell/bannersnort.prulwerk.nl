// Tab Plans: eigen notities voor de volgende sessie, naast wat er aandacht vraagt.
// Met de briefing (briefing.js) bespreekt de speler zijn plannen in zijn eigen Claude- of ChatGPT-gesprek.
import { useState } from 'react';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import { SectionCard, Lines } from '../components/bits.jsx';
import CopyDialog, { copyText } from '../components/CopyDialog.jsx';
import { WarnIcon, ErrorIcon, OpenInNewIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { messageOf } from '../api.js';
import { strs, obj } from '../format.js';
import { alerts } from '../model.js';
import { questItems, QuestMentors } from './Now.jsx';
import { briefing } from '../briefing.js';

// Alleen voor schermlezers: het nieuwe tabblad aankondigen.
const SR_ONLY = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

// Vaste adressen van een nieuw gesprek. Geen ?q=: de briefing is te lang voor een URL.
const CHATS = [
  { key: 'claude', url: 'https://claude.ai/new', label: () => T.plans.discussClaude },
  { key: 'chatgpt', url: 'https://chatgpt.com/', label: () => T.plans.discussChatGpt },
];

export default function Plans() {
  const { snap, data, sessions, notes, saveNotes } = useApp();
  const [text, setText] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [fallback, setFallback] = useState('');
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

  // Alles in dezelfde klik, anders houdt een popup-blokker het nieuwe tabblad tegen. Eerst het
  // kopiëren starten (dat vraagt de focus van deze pagina), dan pas het tabblad openen.
  const discuss = (url) => {
    const brief = briefing(snap, text, { sessions, events: obj(obj(data).session).events, series: obj(obj(data).session).series });
    setAiStatus('');
    const copying = copyText(brief);
    window.open(url, '_blank', 'noopener,noreferrer');
    if (!copying) { setFallback(brief); return; }
    copying.then(() => setAiStatus(T.plans.copied), () => setFallback(brief));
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
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} useFlexGap sx={{ mt: 3, flexWrap: 'wrap' }}>
            {CHATS.map((c) => (
              <Button
                key={c.key} variant="outlined" color="inherit" endIcon={<OpenInNewIcon aria-hidden />}
                onClick={() => discuss(c.url)} sx={{ borderColor: 'border.main' }}
              >
                {c.label()}
                <Box component="span" sx={SR_ONLY}>{` ${T.plans.newTab}`}</Box>
              </Button>
            ))}
            <Typography variant="body2" color="text.secondary" role="status" sx={{ alignSelf: { sm: 'center' } }}>{aiStatus}</Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>{T.plans.aiNote}</Typography>
          <CopyDialog text={fallback} onClose={() => setFallback('')} title={T.plans.dialogTitle} intro={T.plans.dialogText} label={T.plans.dialogLabel} />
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
            <QuestMentors snap={snap} />
          </SectionCard>
        </Stack>
      </Grid>
    </Grid>
  );
}
