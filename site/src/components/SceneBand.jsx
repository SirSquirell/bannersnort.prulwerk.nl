// Sfeerband op Now: portret, naam, rol en held, met rechts het cultuurbeeld (schemer in donker, dag in licht).
// Het beeld staat in een smal vak aan de rechterkant: over de volle breedte bleef er bij deze hoogte alleen een
// onherkenbare reep van over. Een sluier in de paginakleur houdt de tekstkant rustig (VEIL in theme/tokens.js).
import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { Portrait } from './Badge.jsx';
import Ornament from './Ornament.jsx';
import { NUM, displaySx } from './bits.jsx';
import { rgba, sceneFor, VEIL, SCENE_FALLBACK } from '../theme/index.js';
import { T } from '../text.js';
import { isNum, n } from '../format.js';

const FULL = { position: 'absolute', inset: 0, width: '100%', height: '100%' };

// tier: alleen op de telefoon; op een breed scherm staat hij in de topbalk.
export default function SceneBand({ mobile, title, sub, tier, portrait, heroName }) {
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
  const bgc = theme.palette.background.default;
  const p = theme.palette.primary.main;

  const dusk = Boolean(src && scene.dusk);
  const far = dark && !dusk ? 0.38 : 0; // een dagbeeld in de donkere stand blijft gedimd
  // Breed: de tekst staat links van het beeld. Telefoon: de tekst loopt over de linkerkant van het beeld heen; daar
  // houdt de sluier zijn gemeten sterkte tot 72% van de band (het vak begint op 40%, dus op 53% van het vak).
  const text = dark ? (dusk ? VEIL.duskNarrow : VEIL.dayDark) : VEIL.dayLight;
  const veil = mobile
    ? `linear-gradient(90deg, ${rgba(bgc, 1)} 0%, ${rgba(bgc, text)} 25%, ${rgba(bgc, text)} 53%, ${rgba(bgc, far)} 85%)`
    : `linear-gradient(90deg, ${rgba(bgc, 1)} 0%, ${rgba(bgc, far)} 55%)`;
  const plain = rgba(bgc, dark ? VEIL.dayDark : VEIL.dayLight);
  const fallback = `linear-gradient(${plain}, ${plain}), linear-gradient(110deg, ${rgba(p, SCENE_FALLBACK.from)} 0%, ${rgba(p, SCENE_FALLBACK.to)} 100%), ${theme.palette.badge.disc}`;
  const renown = !tier ? null : tier.next ? T.renownOf(n(tier.renown), n(tier.next)) : isNum(tier.renown) ? T.renownOnly(n(tier.renown)) : null;

  return (
    <Box sx={{ position: 'relative', overflow: 'hidden', borderRadius: 1, height: { xs: 72, md: 96 }, border: 1, borderColor: 'divider', background: src ? bgc : fallback }}>
      {src ? (
        <Box sx={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: { xs: '60%', md: 'min(440px, 45%)' }, isolation: 'isolate' }}>
          <Box component="img" key={src} ref={imgRef} src={src} alt="" onError={() => setFailed(src)} onLoad={() => setLoaded(src)}
            sx={{
              ...FULL, objectFit: 'cover', objectPosition: 'right 65%',
              opacity: loaded === src ? 1 : 0,
              transition: theme.transitions.create('opacity', { duration: theme.transitions.duration.standard, easing: theme.transitions.easing.easeOut }),
            }} />
          {theme.kit.tintScene ? <Box sx={{ ...FULL, bgcolor: 'primary.main', mixBlendMode: 'color', opacity: 0.75 }} /> : null}
          <Box sx={{ ...FULL, background: veil }} />
        </Box>
      ) : null}
      <Stack direction="row" alignItems="center" spacing={{ xs: 1.5, md: 2.5 }}
        sx={{ position: 'relative', height: '100%', pl: { xs: 1.5, md: 2.5 }, width: { xs: '72%', md: src ? 'max(55%, 100% - 440px)' : '100%' } }}>
        {/* Het portret van de held als de dienst er een meestuurt, anders de badge. */}
        <Portrait src={portrait} alt={heroName || ''} size={mobile ? 44 : 60} />
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" title={title} noWrap sx={displaySx({ fontSize: mobile ? '1.125rem' : '1.625rem', lineHeight: 1.2 })}>{title}</Typography>
          {sub ? <Typography variant={mobile ? 'caption' : 'body2'} component="div" color="text.secondary" title={sub} noWrap sx={{ lineHeight: 1.4 }}>{sub}</Typography> : null}
          {mobile && tier ? (
            <Typography variant="caption" component="div" color="text.secondary" noWrap sx={{ ...NUM, lineHeight: 1.4 }}>
              {[T.clanTier(n(tier.tier)), renown].filter(Boolean).join(' · ')}
            </Typography>
          ) : null}
        </Box>
      </Stack>
      {mobile ? null : <Ornament height={6} opacity={0.6} sx={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} />}
    </Box>
  );
}
