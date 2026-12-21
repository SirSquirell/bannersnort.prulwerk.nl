// De schil: menu links (breed), topbalk, onderbalk (telefoon), campagnekeuze en licht/donker.
import { useState } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Drawer from '@mui/material/Drawer';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import ListSubheader from '@mui/material/ListSubheader';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import { Logo } from './Badge.jsx';
import Ornament from './Ornament.jsx';
import { NUM, displaySx, clampLines, TierProgress, toneColor } from './bits.jsx';
import {
  NowIcon, SessionsIcon, RealmIcon, FamilyIcon, CompanionsIcon, TradeIcon, PlansIcon, HistoryIcon, MoreIcon, LightIcon, DarkIcon, LogoutIcon, DeleteIcon,
  ExpandIcon, CheckIcon, CampaignIcon, GoldIcon, InfluenceIcon, TroopsIcon, FoodIcon, MoraleIcon, HealthIcon,
} from './icons.js';
import { DEMO_OLD, DEMO_BAD, DEMO_RULER } from '../api.js';
import { T } from '../text.js';
import { isNum, obj, txt, str, n, plural, realDate } from '../format.js';
import { tone } from '../model.js';

export const NAV = [
  { key: 'now', Icon: NowIcon },
  { key: 'sessions', Icon: SessionsIcon },
  { key: 'realm', Icon: RealmIcon },
  { key: 'family', Icon: FamilyIcon },
  { key: 'companions', Icon: CompanionsIcon },
  { key: 'trade', Icon: TradeIcon },
  { key: 'plans', Icon: PlansIcon },
  { key: 'history', Icon: HistoryIcon },
];
// Telefoon: vier tabs in de onderbalk, de rest onder More (meer knoppen passen niet op 390 breed).
const PRIMARY_TABS = ['now', 'sessions', 'realm', 'family'];
const MORE_TABS = ['companions', 'trade', 'plans', 'history'];
const DRAWER = 256;

export function ModeToggle({ mode, setMode }) {
  const next = mode === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? T.toLight : T.toDark;
  return (
    <Tooltip title={label}>
      <IconButton onClick={() => setMode(next)} aria-label={label} sx={{ color: 'text.secondary' }}>
        {mode === 'dark' ? <LightIcon /> : <DarkIcon />}
      </IconButton>
    </Tooltip>
  );
}

/* ---------------------------------------------------------------- campagnes */

function CampaignItems({ campaigns, current, onPick, labelOf }) {
  return campaigns.map((c) => {
    const l = labelOf(c);
    const on = c.key === current;
    return (
      <MenuItem key={c.key || '~'} selected={on} onClick={() => onPick(c.key)} sx={{ gap: 1.5, py: 1, alignItems: 'flex-start', whiteSpace: 'normal' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{l.primary}</Typography>
          {l.secondary ? <Typography variant="caption" color="text.secondary" component="div">{l.secondary}</Typography> : null}
        </Box>
        {on ? <CheckIcon sx={{ fontSize: 18, color: 'primary.main', mt: 0.25 }} aria-hidden="true" /> : null}
      </MenuItem>
    );
  });
}

export function CampaignMenu({ campaigns, current, onPick, labelOf }) {
  const [anchor, setAnchor] = useState(null);
  if (campaigns.length < 2) return null;
  const cur = campaigns.find((c) => c.key === current) || campaigns[0];
  const label = labelOf(cur);
  return (
    <>
      <Tooltip title={T.campaign.choose}>
        <Button color="inherit" onClick={(e) => setAnchor(e.currentTarget)} aria-haspopup="menu" aria-label={`${T.campaign.label}: ${label.primary}`}
          sx={{ px: 1.5, minWidth: 0, gap: 1, border: 1, borderColor: 'border.main', color: 'text.primary', maxWidth: 260 }}>
          <CampaignIcon sx={{ fontSize: 18, color: 'text.secondary' }} aria-hidden="true" />
          <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label.primary}</Box>
          <ExpandIcon sx={{ fontSize: 18 }} aria-hidden="true" />
        </Button>
      </Tooltip>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 260, maxWidth: 360, mt: 1 } } }}
        MenuListProps={{ subheader: <ListSubheader sx={{ bgcolor: 'background.paper', lineHeight: '36px' }}>{T.campaign.label}</ListSubheader> }}>
        {CampaignItems({ campaigns, current, labelOf, onPick: (k) => { setAnchor(null); onPick(k); } })}
      </Menu>
    </>
  );
}

/* ---------------------------------------------------------------- menu links */

function KeyFigures({ snap }) {
  const p = obj(snap.party);
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const key = obj(snap.key);
  const items = [
    [T.kpi.gold, GoldIcon, n(isNum(hero.gold) ? hero.gold : key.gold)],
    [T.kpi.influence, InfluenceIcon, n(isNum(c.influence) ? c.influence : key.influence)],
    [T.kpi.troops, TroopsIcon, n(isNum(p.troops) ? p.troops : key.troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : '')],
    [T.kpi.food, FoodIcon, isNum(p.foodDays) ? plural(p.foodDays, 'day') : T.dash, tone(p.foodDays, 4, 8)],
    [T.kpi.morale, MoraleIcon, n(p.morale), tone(p.morale, 30, 50)],
    [T.kpi.health, HealthIcon, isNum(hero.hp) ? n(hero.hp) + (isNum(hero.maxHp) ? ' / ' + n(hero.maxHp) : '') : T.dash],
  ];
  return (
    <Box component="section" aria-labelledby="keyfig-title" sx={{ px: 2.5, pb: 1.5 }}>
      <Typography variant="overline" color="text.secondary" component="h2" id="keyfig-title" sx={{ display: 'block' }}>{T.keyFigures}</Typography>
      <Box component="dl" sx={{ m: 0, display: 'grid', gap: 0.5 }}>
        {items.map(([label, Icon, value, tn]) => (
          <Stack key={label} direction="row" alignItems="center" spacing={1}>
            <Icon sx={{ fontSize: 16, color: 'text.secondary' }} aria-hidden="true" />
            <Typography component="dt" variant="body2" color="text.secondary" sx={{ flex: 1 }}>{label}</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, ...NUM, fontWeight: 500, color: toneColor(tn) }}>{value}</Typography>
          </Stack>
        ))}
      </Box>
    </Box>
  );
}

export function NavDrawer({ page, go, snap, lastUploadAt, onSignOut, onDelete }) {
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  const key = obj(snap.key);
  return (
    <Drawer variant="permanent" component="nav" aria-label={T.nav.sections}
      sx={{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider', bgcolor: 'background.paper', borderRadius: 0 } }}>
      <Box sx={{ position: 'relative' }}>
        <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden' }}><Ornament tile opacity={0.07} size="64px 64px" /></Box>
        <Stack direction="row" alignItems="center" spacing={2} sx={{ position: 'relative', px: 2.5, py: 3 }}>
          <Logo size={48} />
          <Box sx={{ minWidth: 0 }}>
            <Typography title={txt(c.name, '')} sx={displaySx({ fontSize: '1.0625rem', lineHeight: 1.25, ...clampLines(2) })}>{txt(c.name, txt(hero.name, T.clan.yourClan))}</Typography>
            {str(hero.name) ? <Typography variant="caption" color="text.secondary" noWrap component="div">{str(hero.name)}{isNum(hero.level) ? ' · ' + T.clan.level(n(hero.level)) : ''}</Typography> : null}
          </Box>
        </Stack>
      </Box>
      <Divider />
      <List sx={{ px: 1.5, py: 1.5 }}>
        {NAV.map(({ key: k, Icon }) => (
          <ListItemButton key={k} selected={page === k} onClick={() => go(k)} aria-current={page === k ? 'page' : undefined} sx={{ mb: 0.5, py: 1 }}>
            <ListItemIcon sx={{ minWidth: 40, color: 'text.secondary' }}><Icon /></ListItemIcon>
            <ListItemText primary={T.nav[k]} primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }} />
          </ListItemButton>
        ))}
      </List>
      {page !== 'now' ? <KeyFigures snap={snap} /> : null}
      <Box sx={{ mt: 'auto', px: 2.5, py: 2, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" component="div">{T.lastUpload}</Typography>
        <Typography variant="body2" sx={NUM}>{realDate(lastUploadAt)}</Typography>
        {isNum(key.day) ? (
          <Typography variant="caption" color="text.secondary" component="div" sx={NUM}>
            {T.dayUpper(n(Math.floor(key.day)))}{typeof key.date === 'string' && key.date ? ' · ' + key.date : ''}
          </Typography>
        ) : null}
        {onSignOut || onDelete ? (
          <Stack alignItems="flex-start" spacing={0.25} sx={{ mt: 1.5, ml: -1 }}>
            {onSignOut ? (
              <Button onClick={onSignOut} size="small" color="inherit" startIcon={<LogoutIcon sx={{ fontSize: 18 }} />} sx={{ color: 'text.secondary' }}>{T.logOut}</Button>
            ) : null}
            {onDelete ? (
              <Button onClick={onDelete} size="small" color="inherit" aria-haspopup="dialog" startIcon={<DeleteIcon sx={{ fontSize: 18 }} />} sx={{ color: 'text.secondary' }}>{T.deletePage.menu}</Button>
            ) : null}
          </Stack>
        ) : null}
      </Box>
    </Drawer>
  );
}

/* ---------------------------------------------------------------- topbalk */

export function TopBar({ mobile, page, mode, setMode, snap, tier, sub, mobileSub, campaignMenu }) {
  const title = T.nav[page];
  if (mobile) {
    // Op de telefoon staat de clannaam in de band op Now; de balk draagt de titel van de tab.
    return (
      <AppBar position="sticky" elevation={0} color="inherit" sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', borderRadius: 0 }}>
        <Toolbar sx={{ gap: 1.5, minHeight: 64 }}>
          <Logo size={36} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography component="h1" noWrap sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.2 })}>{title}</Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div">{mobileSub}</Typography>
          </Box>
          <ModeToggle mode={mode} setMode={setMode} />
        </Toolbar>
        {tier ? <Box sx={{ px: 2, pb: 1.5 }}><TierProgress tier={tier} dense /></Box> : null}
      </AppBar>
    );
  }
  return (
    <AppBar position="sticky" elevation={0} color="inherit"
      sx={{ bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider', borderRadius: 0 }}>
      <Toolbar sx={{ gap: 3, minHeight: 72, px: { md: 3 } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h1" noWrap sx={displaySx({ fontSize: '1.375rem', lineHeight: 1.2 })}>{title}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap component="div" title={sub}>{sub}</Typography>
        </Box>
        {tier ? <TierProgress tier={tier} width={220} /> : null}
        <Divider orientation="vertical" flexItem sx={{ my: 2 }} />
        <Stack direction="row" alignItems="center" spacing={1}>
          {campaignMenu}
          <ModeToggle mode={mode} setMode={setMode} />
        </Stack>
      </Toolbar>
    </AppBar>
  );
}

/* ---------------------------------------------------------------- onderbalk */

export function PhoneNav({ page, go, lastUploadAt, onSignOut, onDelete, campaigns, current, onPick, labelOf }) {
  const [anchor, setAnchor] = useState(null);
  const inMore = MORE_TABS.includes(page);
  const label = { minWidth: 0, px: 0, '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': { fontSize: '0.75rem', mt: 0.5 } };
  const close = () => setAnchor(null);
  return (
    <Paper component="nav" aria-label={T.nav.sections} elevation={0} sx={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, borderTop: 1, borderColor: 'divider', borderRadius: 0 }}>
      <BottomNavigation showLabels value={inMore ? 'more' : page} sx={{ height: 64, bgcolor: 'background.paper' }}
        onChange={(ev, v) => { if (v === 'more') setAnchor(ev.currentTarget); else go(v); }}>
        {PRIMARY_TABS.map((k) => {
          const { Icon } = NAV.find((x) => x.key === k);
          return <BottomNavigationAction key={k} value={k} label={T.nav[k]} sx={label} icon={<Icon sx={{ fontSize: 22 }} />} />;
        })}
        <BottomNavigationAction value="more" label={T.nav.more} sx={label} aria-haspopup="menu" icon={<MoreIcon sx={{ fontSize: 22 }} />} />
      </BottomNavigation>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }} transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 240, maxWidth: 'calc(100vw - 32px)', mb: 1 } } }}>
        {/* Alleen informatie, geen menuregel: ListSubheader wordt door het menu overgeslagen bij de pijltjes. */}
        {isNum(lastUploadAt) && lastUploadAt > 0 ? (
          <ListSubheader sx={{ bgcolor: 'background.paper', position: 'static', lineHeight: 1.4, pt: 1, pb: 1.25 }}>
            <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>{T.lastUpload}</Typography>
            <Typography variant="body2" color="text.primary" component="span" sx={{ ...NUM, display: 'block' }}>{realDate(lastUploadAt)}</Typography>
          </ListSubheader>
        ) : null}
        {isNum(lastUploadAt) && lastUploadAt > 0 ? <Divider /> : null}
        {MORE_TABS.map((k) => {
          const { Icon } = NAV.find((x) => x.key === k);
          return (
            <MenuItem key={k} selected={page === k} onClick={() => { close(); go(k); }} sx={{ gap: 1.5, py: 1.25 }}>
              <Icon sx={{ color: page === k ? 'tint.on' : 'text.secondary' }} />{T.nav[k]}
            </MenuItem>
          );
        })}
        {campaigns.length > 1 ? <Divider /> : null}
        {campaigns.length > 1 ? <ListSubheader sx={{ bgcolor: 'background.paper', lineHeight: '36px' }}>{T.campaign.label}</ListSubheader> : null}
        {campaigns.length > 1 ? CampaignItems({ campaigns, current, labelOf, onPick: (k) => { close(); onPick(k); } }) : null}
        {onSignOut || onDelete ? <Divider /> : null}
        {onSignOut ? (
          <MenuItem onClick={() => { close(); onSignOut(); }} sx={{ gap: 1.5, py: 1.25 }}>
            <LogoutIcon sx={{ color: 'text.secondary' }} />{T.logOut}
          </MenuItem>
        ) : null}
        {onDelete ? (
          <MenuItem onClick={() => { close(); onDelete(); }} aria-haspopup="dialog" sx={{ gap: 1.5, py: 1.25 }}>
            <DeleteIcon sx={{ color: 'text.secondary' }} />{T.deletePage.menu}
          </MenuItem>
        ) : null}
      </Menu>
    </Paper>
  );
}

/* ---------------------------------------------------------------- demo en voet */

const demoLink = { fontWeight: 500, whiteSpace: 'nowrap' };

export function DemoNote() {
  const variant = DEMO_OLD || DEMO_BAD || DEMO_RULER;
  return (
    <Alert severity="info" role="note" sx={{ mb: 3 }}
      action={(
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} alignItems="flex-end" sx={{ alignSelf: 'center', mr: 1 }}>
          {variant ? <Link href="?demo=1" color="inherit" sx={demoLink}>{T.demo.showFull}</Link> : (
            <>
              <Link href="?demo=ruler" color="inherit" sx={demoLink}>{T.demo.showRuler}</Link>
              <Link href="?demo=old" color="inherit" sx={demoLink}>{T.demo.showOld}</Link>
            </>
          )}
        </Stack>
      )}>
      {DEMO_BAD ? T.demo.noteBad : DEMO_OLD ? T.demo.noteOld : DEMO_RULER ? T.demo.noteRuler : T.demo.note}
    </Alert>
  );
}

export function Footer() {
  return (
    <Box component="footer" sx={{ mt: 4, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
        {T.home.readsAlong} <Link href="https://prulwerk.nl/" color="inherit">prulwerk.nl</Link>
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{T.home.notAffiliated}</Typography>
    </Box>
  );
}

