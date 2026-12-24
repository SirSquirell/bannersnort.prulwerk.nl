import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { SmallButton, TOUCH } from './bits.jsx';
import { RetryIcon } from './icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';
import { n } from '../format.js';

// "Casualties from 1 of 4 sessions. [Load older sessions]". Laadt sessies één voor één.
// Mislukt dat, dan staat de fout hier in beeld met een knop om het opnieuw te proberen.
export default function LoadMore({ what }) {
  const { sessions, sessionData, loadAll, loadingAll, loadError } = useApp();
  const total = sessions.length;
  const have = sessions.filter((s) => sessionData[s.id]).length;
  if (have >= total) return null;
  return (
    <Stack spacing={0.75} alignItems="flex-start" sx={TOUCH}>
      <Stack direction="row" alignItems="center" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Typography variant="caption" color="text.secondary">{T.sessions.fromSome(what, n(have), n(total))}</Typography>
        <SmallButton onClick={loadAll} disabled={loadingAll} startIcon={loadError && !loadingAll ? <RetryIcon sx={{ fontSize: 18 }} /> : undefined}>
          {loadingAll ? T.loading : loadError ? T.retry : T.sessions.loadOlder}
        </SmallButton>
      </Stack>
      {loadError && !loadingAll ? (
        <Typography variant="caption" color="error.main" role="alert">{T.sessions.loadFailed(loadError)}</Typography>
      ) : null}
    </Stack>
  );
}
