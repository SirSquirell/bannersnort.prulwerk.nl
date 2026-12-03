import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import { ornamentFor } from '../theme/images.js';

// Het cultuurornament als css-masker, gevuld met een themakleur. Zonder bestand: niets.
// De ornamenten zijn naadloze tegels van 512px; een band toont een strook op vier keer zijn hoogte.
export default function Ornament({ height = 16, opacity = 0.6, color = 'primary.main', size, tile, sx }) {
  const theme = useTheme();
  const src = ornamentFor(theme.kit);
  if (!src) return null;
  const m = `url(${src})`;
  const msize = size || (tile ? '96px 96px' : `${height * 4}px ${height * 4}px`);
  return (
    <Box
      aria-hidden="true"
      sx={{
        height: tile ? '100%' : height, width: '100%', bgcolor: color, opacity,
        WebkitMaskImage: m, maskImage: m, WebkitMaskSize: msize, maskSize: msize,
        WebkitMaskRepeat: 'repeat', maskRepeat: 'repeat',
        WebkitMaskPosition: 'center', maskPosition: 'center',
        ...sx,
      }}
    />
  );
}
