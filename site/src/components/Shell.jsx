// De schil: menu links (breed), topbalk, onderbalk (telefoon), campagnekeuze en licht/donker.
import { useEffect, useRef, useState } from 'react';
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
import Snackbar from '@mui/material/Snackbar';
import Link from '@mui/material/Link';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import { Logo } from './Badge.jsx';
import Ornament from './Ornament.jsx';
import { NUM, displaySx, clampLines, TierProgress, toneColor } from './bits.jsx';
import {
  NowIcon, RealmIcon, ClanIcon, TradeIcon, PlansIcon, ChronicleIcon, MoreIcon, LightIcon, DarkIcon, LogoutIcon, DeleteIcon,
  ShareIcon, ExpandIcon, CheckIcon, CampaignIcon, GoldIcon, InfluenceIcon, TroopsIcon, FoodIcon, MoraleIcon, HealthIcon,
} from './icons.js';
import { DEMO_OLD, DEMO_BAD, DEMO_RULER } from '../api.js';
import { DEMO_LINK } from '../share.js';
import { T } from '../text.js';
import { isNum, obj, txt, str, n, plural, realDate, ago } from '../format.js';
import { tone, goldInfo } from '../model.js';

export const NAV = [
  { key: 'now', Icon: NowIcon },
  { key: 'realm', Icon: RealmIcon },
  { key: 'clan', Icon: ClanIcon },
  { key: 'trade', Icon: TradeIcon },
  { key: 'plans', Icon: PlansIcon },
  { key: 'chronicle', Icon: ChronicleIcon },
];
// Telefoon: vier tabs in de onderbalk, de rest onder More (meer knoppen passen niet op 390 breed). Vooraan staat wat
// een speler tijdens het spelen vraagt; terugkijken staat onder More. Clan ook: de meldingen op Now springen er al heen.
const PRIMARY_TABS = ['now', 'realm', 'trade', 'plans'];
const MORE_TABS = ['clan', 'chronicle'];
// Wat iemand met een deellink ziet (Visitor.jsx); dat past precies in de onderbalk, zonder More.
const VISITOR_TABS = ['now', 'realm', 'clan', 'trade'];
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

// Hoe vers de stand is, elke minuut bijgewerkt; de exacte tijd staat in de tooltip. Geen aria-live: dat zou een
// schermlezer elke minuut onderbreken.
function Freshness({ at, brief }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 60000);
    return () => clearInterval(t);
  }, []);
  if (!isNum(at) || at <= 0) return null;
  return (
    <Tooltip title={`${T.lastUpload}: ${realDate(at)}`} describeChild>
      <Typography variant="caption" color="text.secondary" noWrap sx={{ ...NUM, flexShrink: 0 }}>{brief ? ago(at) : T.uploaded(ago(at))}</Typography>
    </Tooltip>
  );
}

// Dag en datum in het spel.
function GameDay({ snap }) {
  const key = obj(snap.key);
  if (!isNum(key.day)) return null;
  return (
    <Typography variant="caption" color="text.secondary" component="span" sx={{ ...NUM, display: 'block' }}>
      {T.dayUpper(n(Math.floor(key.day)))}{str(key.date) ? ' · ' + key.date : ''}
    </Typography>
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
          sx={{ px: 1.5, minWidth: 0, gap: 1, border: 1, borderColor: 'border.main', color: 'text.primary', maxWidth: { md: 180, lg: 260 } }}>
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
  const gold = goldInfo(snap);
  const items = [
    [T.kpi.gold, GoldIcon, n(gold.total), null, gold.bank === null ? null : T.kpi.goldPurse(n(gold.purse))],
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
        {items.map(([label, Icon, value, tn, note]) => (
          <Stack key={label} direction="row" alignItems="flex-start" spacing={1}>
            <Icon sx={{ fontSize: 16, color: 'text.secondary', mt: 0.25 }} aria-hidden="true" />
            <Typography component="dt" variant="body2" color="text.secondary" sx={{ flex: 1 }}>{label}</Typography>
            <Typography component="dd" variant="body2" sx={{ m: 0, ...NUM, fontWeight: 500, color: toneColor(tn), textAlign: 'right' }}>
              {value}
              {note ? <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>{note}</Typography> : null}
            </Typography>
          </Stack>
        ))}
      </Box>
    </Box>
  );
}

// visitor en day: voor een kijker, die van de laatste upload alleen de dag krijgt.
export function NavDrawer({ page, go, snap, lastUploadAt, onShare, onSignOut, onDelete, visitor, day }) {
  const c = obj(snap.clan);
  const hero = obj(snap.hero);
  return (
    // De nav is het paneel zelf: Drawer geeft `component` in deze variant niet door.
    <Drawer variant="permanent" PaperProps={{ component: 'nav', 'aria-label': T.nav.sections }}
      sx={{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, left: 'env(safe-area-inset-left)', boxSizing: 'border-box', borderRight: 1, borderColor: 'divider', bgcolor: 'background.paper', borderRadius: 0 } }}>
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
        {NAV.filter((x) => !visitor || VISITOR_TABS.includes(x.key)).map(({ key: k, Icon }) => (
          <ListItemButton key={k} selected={page === k} onClick={() => go(k)} aria-current={page === k ? 'page' : undefined} sx={{ mb: 0.5, py: 1 }}>
            <ListItemIcon sx={{ minWidth: 40, color: 'text.secondary' }}><Icon /></ListItemIcon>
            <ListItemText primary={T.nav[k]} primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }} />
          </ListItemButton>
        ))}
      </List>
      {page !== 'now' ? <KeyFigures snap={snap} /> : null}
      <Box sx={{ mt: 'auto', px: 2.5, py: 2, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="caption" color="text.secondary" component="div">{T.lastUpload}</Typography>
        <Typography variant="body2" sx={NUM}>{visitor ? day || T.dash : realDate(lastUploadAt)}</Typography>
        <GameDay snap={snap} />
        {onShare || onSignOut || onDelete ? (
          <Stack alignItems="flex-start" spacing={0.25} sx={{ mt: 1.5, ml: -1 }}>
            {onShare ? (
              <Button onClick={onShare} size="small" color="inherit" aria-haspopup="dialog" startIcon={<ShareIcon sx={{ fontSize: 18 }} />} sx={{ color: 'text.secondary' }}>{T.share.menu}</Button>
            ) : null}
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

export function TopBar({ mobile, page, mode, setMode, lastUploadAt, tier, sub, campaignMenu }) {
  const title = T.nav[page];
  if (mobile) {
    // Eén regel: clan en tier staan op de telefoon in de band op Now.
    return (
      <AppBar position="sticky" elevation={0} color="inherit" sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', borderRadius: 0, pt: 'env(safe-area-inset-top)' }}>
        <Toolbar sx={{ gap: 1, '&&': { minHeight: 56, height: 56, pl: 2, pr: 0.75 } }}>
          <Typography component="h1" noWrap sx={displaySx({ fontSize: '1.25rem', lineHeight: 1.2, flex: 1, minWidth: 0 })}>{title}</Typography>
          <Freshness at={lastUploadAt} brief />
          <Box sx={{ '& .MuiIconButton-root': { width: 44, height: 44 } }}><ModeToggle mode={mode} setMode={setMode} /></Box>
        </Toolbar>
      </AppBar>
    );
  }
  return (
    <AppBar position="sticky" elevation={0} color="inherit"
      sx={{ bgcolor: 'background.default', borderBottom: 1, borderColor: 'divider', borderRadius: 0, pt: 'env(safe-area-inset-top)' }}>
      <Toolbar sx={{ gap: 3, minHeight: 72, px: { md: 3 } }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="h1" noWrap sx={displaySx({ fontSize: '1.375rem', lineHeight: 1.2 })}>{title}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap component="div" title={sub}>{sub}</Typography>
        </Box>
        <Freshness at={lastUploadAt} />
        {tier ? <TierProgress tier={tier} width={tier.next ? { md: 160, lg: 220 } : 0} /> : null}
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

export function PhoneNav({ page, go, snap, lastUploadAt, onShare, onSignOut, onDelete, campaigns = [], current, onPick, labelOf, visitor }) {
  const [anchor, setAnchor] = useState(null);
  const inMore = !visitor && MORE_TABS.includes(page);
  const label = { minWidth: 0, px: 0, '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': { fontSize: '0.75rem', mt: 0.5 } };
  const close = () => setAnchor(null);
  return (
    <Paper component="nav" aria-label={T.nav.sections} elevation={0} sx={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, borderTop: 1, borderColor: 'divider', borderRadius: 0, pb: 'env(safe-area-inset-bottom)', pl: 'env(safe-area-inset-left)', pr: 'env(safe-area-inset-right)' }}>
      <BottomNavigation showLabels value={inMore ? 'more' : page} sx={{ height: 64, bgcolor: 'background.paper' }}
        onChange={(ev, v) => { if (v === 'more') setAnchor(ev.currentTarget); else go(v); }}>
        {(visitor ? VISITOR_TABS : PRIMARY_TABS).map((k) => {
          const { Icon } = NAV.find((x) => x.key === k);
          return <BottomNavigationAction key={k} value={k} label={T.nav[k]} sx={label} aria-current={page === k ? 'page' : undefined} icon={<Icon sx={{ fontSize: 22 }} />} />;
        })}
        {visitor ? null : <BottomNavigationAction value="more" label={T.nav.more} sx={label} aria-haspopup="menu" icon={<MoreIcon sx={{ fontSize: 22 }} />} />}
      </BottomNavigation>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={close}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }} transformOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 240, maxWidth: 'calc(100vw - 32px)', mb: 1 } } }}>
        {/* Alleen informatie, geen menuregel: ListSubheader wordt door het menu overgeslagen bij de pijltjes. */}
        {isNum(lastUploadAt) && lastUploadAt > 0 ? (
          <ListSubheader sx={{ bgcolor: 'background.paper', position: 'static', lineHeight: 1.4, pt: 1, pb: 1.25 }}>
            <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>{T.lastUpload}</Typography>
            <Typography variant="body2" color="text.primary" component="span" sx={{ ...NUM, display: 'block' }}>{realDate(lastUploadAt)}</Typography>
            <GameDay snap={snap} />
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
        {onShare || onSignOut || onDelete ? <Divider /> : null}
        {onShare ? (
          <MenuItem onClick={() => { close(); onShare(); }} aria-haspopup="dialog" sx={{ gap: 1.5, py: 1.25 }}>
            <ShareIcon sx={{ color: 'text.secondary' }} />{T.share.menu}
          </MenuItem>
        ) : null}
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

/* ---------------------------------------------------------------- korte melding */

// notice: { text, bad } of null. Een fout blijft staan tot de speler hem sluit; "Added" gaat vanzelf weg. Boven de onderbalk.
export function Notice({ notice, onClose, mobile }) {
  const last = useRef(notice); // bij sluiten blijft de tekst staan tot de balk weg is
  if (notice) last.current = notice;
  const { text, bad } = last.current || {};
  return (
    <Snackbar open={Boolean(notice)} autoHideDuration={bad ? null : 2500} onClose={(e, why) => { if (why !== 'clickaway') onClose(); }}
      sx={mobile ? { '&&': { bottom: 'calc(76px + env(safe-area-inset-bottom))' } } : { '&&': { left: DRAWER + 24 } }}>
      <Alert severity={bad ? 'error' : 'success'} role={bad ? 'alert' : 'status'} elevation={6} onClose={bad ? onClose : undefined} closeText={T.closeLabel}>
        {text}
      </Alert>
    </Snackbar>
  );
}

/* ---------------------------------------------------------------- demo en voet */

const demoLink = { fontWeight: 500, whiteSpace: 'nowrap' };

export function DemoNote({ visitor }) {
  const variant = visitor || DEMO_OLD || DEMO_BAD || DEMO_RULER;
  return (
    <Alert severity="info" role="note" sx={{ mb: 3 }}
      action={(
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 0.5, sm: 2 }} alignItems="flex-end" sx={{ alignSelf: 'center', mr: 1 }}>
          {visitor ? null : variant ? <Link href="?demo=1" color="inherit" sx={demoLink}>{T.demo.showFull}</Link> : (
            <>
              <Link href="?demo=ruler" color="inherit" sx={demoLink}>{T.demo.showRuler}</Link>
              <Link href="?demo=old" color="inherit" sx={demoLink}>{T.demo.showOld}</Link>
              <Link href={DEMO_LINK} color="inherit" sx={demoLink}>{T.demo.showVisitor}</Link>
            </>
          )}
        </Stack>
      )}>
      {visitor ? T.demo.noteVisitor : DEMO_BAD ? T.demo.noteBad : DEMO_OLD ? T.demo.noteOld : DEMO_RULER ? T.demo.noteRuler : T.demo.note}
    </Alert>
  );
}

// Vaste titel en vaste vragen: een melding is openbaar, dus er gaat niets van de pagina en geen deeltoken mee.
const REPORT = 'https://github.com/SirSquirell/bannersnort.prulwerk.nl/issues/new?' + new URLSearchParams(T.shared.issue);

export function Footer({ visitor }) {
  return (
    <Box component="footer" sx={{ mt: 4, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>
        {T.home.readsAlong} <Link href="https://prulwerk.nl/" color="inherit">prulwerk.nl</Link>
      </Typography>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{T.home.notAffiliated}</Typography>
      {visitor ? (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mt: 1 }}>
          <Link href={REPORT} target="_blank" rel="noopener noreferrer" color="inherit" sx={{ '@media (pointer: coarse)': { minHeight: 44, width: 'fit-content', display: 'flex', alignItems: 'center' } }}>{T.shared.report}</Link>
          {' '}{T.shared.reportNote}
        </Typography>
      ) : null}
    </Box>
  );
}

