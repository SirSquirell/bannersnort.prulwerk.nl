// Van kit naar compleet MUI-thema. Alle kleuren komen uit buildTokens(); hier alleen vorm.
import { createTheme } from '@mui/material/styles';
import { KITS } from './kits.js';
import { buildTokens } from './tokens.js';
import { rgba } from './color.js';

// Beweging: één set curves en duren voor de hele site. Alle overgangen verwijzen hiernaar.
export const MOTION = {
  easing: { easeOut: 'cubic-bezier(0.23,1,0.32,1)', easeInOut: 'cubic-bezier(0.77,0,0.175,1)' },
  duration: { enteringScreen: 200, leavingScreen: 150, standard: 250 },
};

// Letterafstand voor kits in hoofdletters (Cinzel): hoe groter de letter, hoe minder ruimte.
export function capsSpacing(size) {
  const rem = typeof size === 'number' ? size / 16 : parseFloat(String(size));
  if (!Number.isFinite(rem)) return '0.08em';
  if (rem < 1) return '0.10em';
  if (rem <= 1.25) return '0.08em';
  if (rem < 1.875) return '0.06em';
  return '0.04em';
}

// opts.moreContrast: sterkere scheidingslijnen voor wie dat in het systeem vraagt.
export function buildTheme(kit, mode = 'dark', opts = {}) {
  kit = kit || KITS.generic;
  const T = buildTokens(kit, mode, opts);
  const dark = T.dark;
  const r = kit.radius;

  const display = {
    fontFamily: `'${kit.font}', ${kit.fallback || 'serif'}`,
    fontWeight: kit.fontWeight || 600,
    letterSpacing: kit.caps ? capsSpacing('1rem') : kit.letterSpacing || 'normal',
    textTransform: kit.caps ? 'uppercase' : 'none',
  };

  // Kaartvorm per kit.
  const cardRoot = () => {
    const base = { border: `${kit.borderWidth || 1}px solid ${T.divider}`, height: '100%' };
    switch (kit.card) {
      case 'tintborder': return { ...base, borderColor: rgba(T.primary, dark ? 0.32 : 0.4) };
      case 'double': return { ...base, border: `3px double ${rgba(T.secondary, dark ? 0.55 : 0.6)}` };
      case 'heavytop': return { ...base, border: `2px solid ${T.strongLine}`, borderTop: `4px solid ${T.primary}` };
      case 'shield': return { ...base, borderTop: `4px solid ${T.strip.main}` };
      case 'plank': return { ...base, borderLeft: `4px solid ${T.primary}` };
      default: return base;
    }
  };
  const headRoot = (() => {
    const base = { padding: '16px 16px 8px' };
    if (kit.card === 'tinthead') {
      return { ...base, padding: '14px 16px 12px', marginBottom: 8, backgroundColor: rgba(T.primary, dark ? 0.1 : 0.08), borderBottom: `1px solid ${T.divider}` };
    }
    if (kit.card === 'shield') {
      return {
        ...base, padding: '12px 16px', marginBottom: 8, backgroundColor: T.strip.main, color: T.strip.contrastText,
        '& .MuiCardHeader-subheader': { color: T.strip.sub },
        '& .MuiCardHeader-action .MuiTypography-root': { color: 'inherit' },
      };
    }
    if (kit.card === 'double') return { ...base, borderBottom: `1px solid ${T.divider}`, marginBottom: 8, paddingBottom: 12 };
    return base;
  })();

  const alertVariant = (key, main) => ({
    backgroundColor: T.alertBg[key],
    color: T.text.primary,
    '& .MuiAlert-icon': { color: main },
  });

  // Zichtbare focus op knoppen, chips en sorteerkoppen: MUI geeft daar alleen een tint.
  const focusRing = { '&.Mui-focusVisible': { outline: `2px solid ${T.primary}`, outlineOffset: 2 } };

  const theme = createTheme({
    palette: {
      mode,
      primary: { main: T.primary, contrastText: T.onPrimary },
      secondary: { main: T.secondary, contrastText: T.onSecondary },
      error: { main: T.error, contrastText: T.onError },
      warning: { main: T.warning, contrastText: T.onWarning },
      success: { main: T.success, contrastText: T.onSuccess },
      info: { main: T.primary, contrastText: T.onPrimary },
      background: T.bg,
      text: T.text,
      divider: T.divider,
      // Eigen sleutels, bruikbaar in sx als 'chart.track', 'badge.disc' enzovoort.
      chart: T.chart,
      badge: T.badge,
      strip: T.strip,
      border: { main: T.border },
      tint: { main: T.primary, on: T.primaryOnTint, bg: rgba(T.primary, T.tint) },
      action: { selected: rgba(T.primary, T.tint), hover: rgba(T.text.primary, dark ? 0.06 : 0.04) },
    },
    shape: { borderRadius: r },
    transitions: MOTION,
    typography: {
      fontFamily: 'Roboto, system-ui, sans-serif',
      h5: { fontWeight: 500 },
      h6: { fontWeight: 500, fontSize: '1.0625rem' },
      // Overline is altijd hoofdletters op 0.75rem: spatiëring volgens dezelfde schaal als de titels.
      overline: { fontWeight: 500, fontSize: '0.75rem', letterSpacing: capsSpacing('0.75rem'), lineHeight: 1.6 },
      button: { textTransform: 'none', fontWeight: 500 },
      display,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          html: { colorScheme: mode },
          body: { fontVariantNumeric: 'normal' },
          // Een liggende telefoon met een inkeping (viewport-fit=cover in index.html).
          '#root': { paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' },
          // Waar een melding of advies je heen brengt (navigate.js).
          '[data-arrived]:focus': { outline: `2px solid ${T.primary}`, outlineOffset: 2 },
          // Minder beweging als de bezoeker daarom vraagt. De laadcirkel blijft draaien: dat is status.
          '@media (prefers-reduced-motion: reduce)': {
            '*, *::before, *::after': {
              transitionDuration: '0.01ms !important',
              animationDuration: '0.01ms !important',
              scrollBehavior: 'auto !important',
            },
            '.MuiCircularProgress-indeterminate, .MuiCircularProgress-indeterminate .MuiCircularProgress-circle': {
              animationDuration: '1.4s !important',
            },
          },
        },
      },
      // Vlak: losse panelen zonder schaduw. Menu's en dialogen geven zelf een hoogte mee en houden die.
      MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' }, rounded: { borderRadius: r } } },
      MuiCard: { defaultProps: { elevation: 0 }, styleOverrides: { root: cardRoot } },
      MuiCardHeader: {
        styleOverrides: {
          root: headRoot,
          title: {
            ...display, fontSize: kit.titleSize || '1.0625rem', lineHeight: 1.3,
            ...(kit.caps ? { letterSpacing: capsSpacing(kit.titleSize || '1.0625rem') } : {}),
          },
          subheader: { fontSize: '0.8125rem' },
        },
      },
      MuiCardContent: { styleOverrides: { root: { padding: 16, '&:last-child': { paddingBottom: 16 } } } },
      MuiButton: { styleOverrides: { root: { borderRadius: kit.pill ? 999 : r, ...focusRing } } },
      MuiTableSortLabel: { styleOverrides: { root: focusRing } },
      MuiChip: {
        styleOverrides: {
          root: ({ ownerState }) => ({
            fontWeight: 500,
            ...focusRing,
            ...(kit.pill ? { borderRadius: 999 } : { borderRadius: Math.max(r, 2) * (r <= 4 ? 1 : 0.75) }),
            ...(ownerState.variant === 'outlined' && (!ownerState.color || ownerState.color === 'default') ? { borderColor: T.border } : {}),
          }),
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            alignItems: 'center', borderRadius: kit.roundAll ? 20 : r,
            ...(kit.card === 'heavytop' || kit.card === 'plank' ? { borderLeft: '4px solid currentColor' } : {}),
          },
          standardError: alertVariant('error', T.error),
          standardWarning: alertVariant('warning', T.warning),
          standardInfo: alertVariant('info', T.primary),
          standardSuccess: alertVariant('success', T.success),
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { height: 6, borderRadius: r <= 2 ? 0 : 3, backgroundColor: T.chart.track },
          bar: { borderRadius: r <= 2 ? 0 : 3 },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: `1px solid ${T.divider}`, padding: '12px 16px' },
          head: { color: T.text.secondary, fontWeight: 500, fontSize: '0.75rem' },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: r <= 4 ? r : 999,
            '&.Mui-selected, &.Mui-selected:hover': {
              backgroundColor: rgba(T.primary, T.tint), color: T.primaryOnTint,
              '& .MuiListItemIcon-root': { color: T.primaryOnTint },
            },
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: { root: { '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: rgba(T.primary, T.tint) } } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: kit.pill ? 12 : r,
            '& .MuiOutlinedInput-notchedOutline': { borderColor: T.border },
            '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: T.text.primary },
          },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: { root: { color: T.text.secondary, '&.Mui-selected': { color: T.primary } } },
      },
      MuiTooltip: {
        styleOverrides: { tooltip: { backgroundColor: T.text.primary, color: T.bg.paper, fontSize: '0.75rem' } },
      },
      MuiDialog: {
        styleOverrides: {
          paper: { backgroundColor: T.bg.paper },
          paperFullScreen: { padding: 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' },
        },
      },
    },
  });

  theme.kit = kit;
  theme.tokens = T;
  return theme;
}
