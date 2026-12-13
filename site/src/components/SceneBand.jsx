// Sfeerband op Now: het cultuurbeeld (schemer in donker, dag in licht) achter een compacte kop.
// Een sluier in de paginakleur houdt de tekstkant rustig; de waarden staan in theme/tokens.js.
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { Portrait } from './Badge.jsx';
import Ornament from './Ornament.jsx';
import { NUM, displaySx, clampLines } from './bits.jsx';
import { rgba, sceneFor, VEIL, SCENE_FALLBACK } from '../theme/index.js';
import { T } from '../text.js';
import { n } from '../format.js';

// traits: de karaktertrekken van de held als tekst (traits.js), of '' zonder.
export default function SceneBand({ mobile, title, overline, sub, tier, portrait, heroName, traits }) {
  const theme = useTheme();
  const dark = theme.palette.mode === 'dark';
  const scene = sceneFor(theme.kit, dark);
  const [failed, setFailed] = useState(null);
  const [loaded, setLoaded] = useState(null);
  const src = scene && failed !== scene.src ? scene.src : null;
  const imgRef = useRef(null);
  // Uit de cache is het beeld soms al klaar voordat onLoad kan vuren.
  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) setLoaded(src);
  }, [src]);
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const bgc = theme.palette.background.default;
  const p = theme.palette.primary.main;

  const usingDusk = Boolean(src && scene.dusk);
  const textA = dark ? (usingDusk ? (wide ? VEIL.duskWide : VEIL.duskNarrow) : VEIL.dayDark) : VEIL.dayLight;
  const midA = dark ? (usingDusk ? 0.4 : 0.72) : 0.6;
  const farA = dark ? (usingDusk ? 0.08 : 0.38) : 0.2;
  const veil = !wide
    ? `linear-gradient(90deg, ${rgba(bgc, textA)} 0%, ${rgba(bgc, textA)} 72%, ${rgba(bgc, midA)} 100%)`
    : `linear-gradient(90deg, ${rgba(bgc, textA)} 0%, ${rgba(bgc, textA)} 38%, ${rgba(bgc, midA)} 58%, ${rgba(bgc, farA)} 100%)`;
  const floor = `linear-gradient(0deg, ${rgba(bgc, 0.85)} 0%, ${rgba(bgc, 0)} 45%)`;
  const fallback = `linear-gradient(110deg, ${rgba(p, SCENE_FALLBACK.from)} 0%, ${rgba(p, SCENE_FALLBACK.to)} 100%), ${theme.palette.badge.disc}`;

  return (
    <Box>
      <Box
        sx={{
          position: 'relative', overflow: 'hidden', borderRadius: 1, minHeight: { xs: 132, md: 200 }, display: 'flex',
          // Het verloop staat er altijd onder; het beeld komt er zacht overheen zodra het binnen is.
          border: 1, borderColor: 'divider', background: fallback,
        }}
      >
        {src ? (
          <Box component="img" key={src} ref={imgRef} src={src} alt="" onError={() => setFailed(src)} onLoad={() => setLoaded(src)}
            sx={{
              position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'right center',
              opacity: loaded === src ? 1 : 0,
              transition: theme.transitions.create('opacity', { duration: theme.transitions.duration.standard, easing: theme.transitions.easing.easeOut }),
            }} />
        ) : null}
        {src && theme.kit.tintScene ? (
          <Box sx={{ position: 'absolute', inset: 0, bgcolor: 'primary.main', mixBlendMode: 'color', opacity: 0.75 }} />
        ) : null}
        <Box sx={{ position: 'absolute', inset: 0, background: `${floor}, ${veil}` }} />
        <Stack direction="row" alignItems="center" spacing={mobile ? 2 : 3}
          sx={{ position: 'relative', flex: 1, py: 2, px: { xs: 2, md: 4 }, maxWidth: { xs: '100%', md: '72%', lg: '52%' } }}>
          {/* Het portret van de held als de dienst er een meestuurt, anders de badge. */}
          <Portrait src={portrait} alt={heroName || ''} size={mobile ? 56 : 88} />
          <Box sx={{ minWidth: 0 }}>
            {overline ? <Typography variant="overline" color="text.secondary" component="div" sx={{ lineHeight: 1.4 }} noWrap>{overline}</Typography> : null}
            <Typography component="h2" title={title} sx={displaySx({ fontSize: mobile ? '1.25rem' : '1.875rem', lineHeight: 1.15, ...clampLines(2) })}>{title}</Typography>
            {sub ? <Typography variant="body2" color="text.secondary" title={sub} sx={clampLines(2)}>{sub}</Typography> : null}
            {traits ? <Typography variant="caption" color="text.secondary" component="div" sx={{ ...NUM, overflowWrap: 'anywhere' }}>{T.traits.hero(traits)}</Typography> : null}
            {!mobile && tier ? (
              <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mt: 1.5 }}>
                <Chip size="small" color="primary" label={T.clanTier(n(tier.tier))} />
                {tier.frac != null ? <LinearProgress variant="determinate" value={tier.frac * 100} sx={{ width: 120 }} aria-label={T.renownTowards(n(tier.tier + 1))} /> : null}
                {tier.next ? <Typography variant="caption" color="text.secondary" noWrap sx={NUM}>{T.renownShort(n(tier.renown), n(tier.next))}</Typography> : null}
              </Stack>
            ) : null}
          </Box>
        </Stack>
      </Box>
      <Ornament height={16} opacity={0.6} sx={{ mt: 1 }} />
    </Box>
  );
}
