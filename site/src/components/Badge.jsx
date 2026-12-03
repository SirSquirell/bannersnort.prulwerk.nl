import { useState } from 'react';
import Box from '@mui/material/Box';
import { imgUrl, hasImage } from '../theme/images.js';
import { T } from '../text.js';

const ring = (t) => `0 0 0 2px ${t.palette.background.paper}, 0 0 0 4px ${t.palette.badge.ring}`;

// De badge per cultuur: een schijf in de diepe kleur van de look, het zwijn erin, een ring eromheen.
export function Logo({ size = 48, alt = '' }) {
  const boar = imgUrl('zwijn.png');
  return (
    <Box
      sx={{
        width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', flexShrink: 0,
        bgcolor: 'badge.disc', boxShadow: ring,
        transition: (t) => t.transitions.create(['box-shadow', 'background-color'], { duration: t.transitions.duration.enteringScreen, easing: t.transitions.easing.easeOut }),
      }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      {boar ? (
        <Box component="img" src={boar} alt="" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
      ) : null}
    </Box>
  );
}

// Het portret van de eigen held, zoals het spel het rendert, in de vorm en ring van de badge.
// Geen portret, of laadt het niet (geen echte JPEG): dan gewoon de badge. src is al nagekeken (portraitUrl).
export function Portrait({ src, alt = '', size = 48 }) {
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) return <Logo size={size} />;
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      width={size}
      height={size}
      onError={() => setFailed(src)}
      sx={{
        width: size, height: size, borderRadius: '50%', objectFit: 'cover', display: 'block', flexShrink: 0,
        bgcolor: 'badge.disc', boxShadow: ring,
        transition: (t) => t.transitions.create('box-shadow', { duration: t.transitions.duration.enteringScreen, easing: t.transitions.easing.easeOut }),
      }}
    />
  );
}

// Het hele embleem (startpagina). Valt terug op de algemene badge zolang de bestanden er niet zijn.
const SIZES = [64, 128, 256, 512];
export function Emblem({ size = 88 }) {
  const have = SIZES.filter((s) => hasImage(`embleem-${s}.png`));
  if (!have.length) return <Logo size={size} alt={T.home.emblemAlt} />;
  const srcSet = have.map((s) => `${imgUrl(`embleem-${s}.png`)} ${s}w`).join(', ');
  const fallback = have.find((s) => s >= size * 2) || have[have.length - 1];
  return (
    <Box
      component="img"
      src={imgUrl(`embleem-${fallback}.png`)}
      srcSet={srcSet}
      sizes={`${size}px`}
      width={size}
      height={size}
      alt={T.home.emblemAlt}
      sx={{ width: size, height: size, display: 'block', flexShrink: 0 }}
    />
  );
}
