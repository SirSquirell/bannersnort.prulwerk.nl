// "Add to plan" naast een advies, een stap, een clan of een rijk: een klein icoon, want het is nooit de hoofdactie van de regel.
// Staat het plan al op de lijst, dan zegt de knop dat en doet hij niets.
import ButtonBase from '@mui/material/ButtonBase';
import Tooltip from '@mui/material/Tooltip';
import Box from '@mui/material/Box';
import { AddPlanIcon, OnPlanIcon } from './icons.js';
import { useApp } from '../context.js';
import { T } from '../text.js';

// plan: { text, detail }, zie plan.js; zonder plan geen knop, en een kijker (Visitor.jsx) heeft geen planlijst.
export default function AddToPlan({ plan, sx }) {
  const { plans } = useApp();
  if (!plan || !plans) return null;
  const on = plans.has(plan);
  const label = on ? T.plans.onPlan : T.plans.add;
  return (
    <Tooltip title={on ? '' : label} placement="top" enterDelay={300}>
      <ButtonBase aria-label={`${label}: ${plan.text}`} aria-disabled={on || undefined} disableRipple={on}
        onClick={() => { if (!on) plans.add(plan); }}
        sx={[(t) => ({
          flexShrink: 0, width: 48, minHeight: 32, flexDirection: 'column', borderRadius: 1, color: on ? 'success.main' : 'text.secondary',
          cursor: on ? 'default' : 'pointer', '&:hover': on ? {} : { color: 'primary.main', bgcolor: 'action.hover' },
          '@media (pointer: coarse)': { minHeight: 44 },
          '&.Mui-focusVisible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 },
        }), ...(Array.isArray(sx) ? sx : [sx])]}>
        {on ? <OnPlanIcon sx={{ fontSize: 20 }} aria-hidden="true" /> : <AddPlanIcon sx={{ fontSize: 22 }} aria-hidden="true" />}
        {on ? <Box component="span" sx={{ typography: 'caption', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{label}</Box> : null}
      </ButtonBase>
    </Tooltip>
  );
}
