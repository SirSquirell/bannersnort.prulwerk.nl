// Tab Plans: de planlijst om af te vinken (plan.js), eigen notities, en wat er aandacht vraagt. De lijst staat in dezelfde tekst
// als de notities; het tekstvak toont alleen de rest, zodat niemand de streepjes en haken ziet.
// Met de briefing (briefing.js) bespreekt de speler zijn plannen in zijn eigen Claude- of ChatGPT-gesprek.
import { useEffect, useState } from 'react';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import { SectionCard, Lines, Empty, SmallButton, SR_ONLY, TOUCH } from '../components/bits.jsx';
import ShowAll from '../components/ShowAll.jsx';
import CopyDialog, { copyText } from '../components/CopyDialog.jsx';
import { OpenInNewIcon, AddPlanIcon } from '../components/icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { store, messageOf } from '../api.js';
import { strs, obj, arr, n } from '../format.js';
import { alerts, alertRows } from '../model.js';
import { questItems, QuestMentors, AlertList, FiefDialog } from './Now.jsx';
import { latestOf } from '../components/DetailDialog.jsx';
import { MemberDialog } from '../components/Members.jsx';
import { briefing } from '../briefing.js';
import { MAX_NOTES, planText, planParts, notesWith } from '../plan.js';

// Vaste adressen van een nieuw gesprek. Geen ?q=: de briefing is te lang voor een URL.
const CHATS = [
  { key: 'claude', url: 'https://claude.ai/new', label: () => T.plans.discussClaude },
  { key: 'chatgpt', url: 'https://chatgpt.com/', label: () => T.plans.discussChatGpt },
];

// Afvinken verandert de volgorde niet: anders tik je bij snel tikken de verkeerde aan. Wat bij binnenkomst al af was, staat onderaan.
function PlanCard({ plans }) {
  const P = T.plans;
  const { items } = plans;
  const [old] = useState(() => new Set(items.filter((x) => x.done).map((x) => x.text)));
  const low = (x) => x.done && old.has(x.text);
  const list = [...items.filter((x) => !low(x)), ...items.filter(low)];
  const done = items.filter((x) => x.done);
  return (
    <SectionCard
      title={P.list} titleId="card-plan" noPad sx={TOUCH}
      subheader={<span role="status">{[items.length ? P.count(n(plans.open), done.length ? n(done.length) : null) : null, plans.saving ? P.saving : null].filter(Boolean).join(' · ') || P.sub}</span>}
      action={done.length ? <SmallButton onClick={() => plans.clear(done.map((x) => x.text))}>{P.clear(n(done.length))}</SmallButton> : null}
    >
      {!list.length ? (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 2 }}>
          {P.empty} <AddPlanIcon sx={{ fontSize: 20, verticalAlign: 'text-bottom' }} titleAccess={P.add} />
        </Typography>
      ) : (
        <Box sx={{ pb: 1 }}>
          <ShowAll items={list} first={10} label={P.list}>
            {(x, i) => (
              <Box component="label" key={x.text} sx={{
                display: 'flex', alignItems: 'flex-start', gap: 0.5, pl: 0.75, pr: 2, py: 0.25, borderTop: i ? 1 : 0, borderColor: 'divider', cursor: 'pointer',
                '&:hover': { bgcolor: 'action.hover' },
              }}>
                <Checkbox checked={x.done} onChange={(e) => plans.tick(x.text, e.target.checked)} sx={{ width: 44, height: 44, flexShrink: 0 }} />
                <Typography variant="body2" component="span" color={x.done ? 'text.secondary' : 'text.primary'}
                  sx={{ py: 1.5, minWidth: 0, overflowWrap: 'anywhere', textDecoration: x.done ? 'line-through' : 'none' }}>
                  {planParts(x.text)[0]}<Box component="span" sx={{ color: 'text.secondary' }}>{planParts(x.text)[1]}</Box>
                </Typography>
              </Box>
            )}
          </ShowAll>
          {plans.shared ? <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, px: 2, pt: 1, borderTop: 1, borderColor: 'divider' }}>{P.shared}</Typography> : null}
        </Box>
      )}
    </SectionCard>
  );
}

export default function Plans() {
  const { snap, data, sessions, notes, draft, saveNotes, plans, open } = useApp();
  // Wat er getypt maar nog niet bewaard is ({ base, text, page }, zie App.jsx); anders wat er bewaard is.
  const [edit, setEditState] = useState(draft.current);
  const setEdit = (e) => { draft.current = e; setEditState(e); };
  const kept = planText(notes);
  const text = edit ? edit.text : kept;
  const type = (value) => setEdit({ base: edit ? edit.base : kept, text: value, page: store.get('bs.page') });
  const { reload } = plans;
  // De notities laden verder alleen met de pagina: hier eerst kijken of een ander scherm er iets bij zette.
  useEffect(() => { reload(); }, [reload]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [aiStatus, setAiStatus] = useState('');
  const [fallback, setFallback] = useState('');
  const decisions = strs(snap.decisions);
  // Dezelfde regels als op Now, met hetzelfde doel; de briefing houdt elke melding apart.
  const rows = alertRows(alerts(snap));
  const [detail, setDetail] = useState(null);
  const onGo = (go) => (go.dialog ? setDetail(go) : open(go));
  const shown = (kind, list) => (detail?.dialog === kind ? latestOf(arr(list), detail.item) : null);

  const save = async () => {
    if (!edit) { setStatus(T.plans.saved); return; }
    setBusy(true);
    setStatus(T.plans.saving);
    try {
      const { clash, merged } = await saveNotes(edit);
      setEditState(draft.current);
      setStatus(clash ? T.plans.clash : merged ? T.plans.merged : T.plans.saved);
    } catch (e) {
      setStatus(T.plans.notSaved(messageOf(e)));
    }
    setBusy(false);
  };

  // Alles in dezelfde klik, anders houdt een popup-blokker het nieuwe tabblad tegen. Eerst het
  // kopiëren starten (dat vraagt de focus van deze pagina), dan pas het tabblad openen.
  const discuss = (url) => {
    const brief = briefing(snap, notesWith(notes, text), { sessions, events: obj(obj(data).session).events, series: obj(obj(data).session).series });
    setAiStatus('');
    const copying = copyText(brief);
    window.open(url, '_blank', 'noopener,noreferrer');
    if (!copying) { setFallback(brief); return; }
    copying.then(() => setAiStatus(T.plans.copied), () => setFallback(brief));
  };

  return (
    <Grid container spacing={2} alignItems="flex-start">
      <Grid item xs={12} md={6}>
        <Stack spacing={2}>
          <PlanCard plans={plans} />
          <SectionCard title={T.plans.heading} subheader={T.plans.sub} titleId="card-notes" sx={TOUCH}>
            <TextField
              multiline minRows={6} fullWidth value={text} onChange={(e) => type(e.target.value)}
              placeholder={T.plans.placeholder} inputProps={{ maxLength: Math.max(0, MAX_NOTES - (notes.length - kept.length)), 'aria-label': T.plans.label }}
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
        </Stack>
      </Grid>
      <Grid item xs={12} md={6}>
        <Stack spacing={2}>
          <SectionCard title={T.plans.attention} titleId="card-attention">
            {rows.length ? <AlertList items={rows} snap={snap} onGo={onGo} /> : <Empty>{T.alert.nothing}</Empty>}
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
        <MemberDialog open={detail?.dialog === 'member'} m={shown('member', snap.members)} snap={snap} onClose={() => setDetail(null)} />
        <FiefDialog open={detail?.dialog === 'fief'} f={shown('fief', snap.fiefs)} snap={snap} onClose={() => setDetail(null)} />
      </Grid>
    </Grid>
  );
}
