/* BannerSnort · Chronicle prototype. Throwaway: React + MUI via UMD, htm instead of JSX. */
(function () {
  'use strict';

  const { useState, useMemo, useEffect } = React;
  const html = htm.bind(React.createElement);
  const M = MaterialUI;
  const {
    createTheme, ThemeProvider, CssBaseline, useMediaQuery, alpha, darken, lighten, getContrastRatio,
    AppBar, Toolbar, Box, Stack, Typography, Tabs, Tab, BottomNavigation, BottomNavigationAction,
    Card, CardContent, CardActions, Chip, Button, IconButton, Tooltip, Select, MenuItem, Menu,
    LinearProgress, Fab, Snackbar, Divider, Collapse, ButtonBase, Paper, ListSubheader,
  } = M;

  /* ------------------------------------------------------------------ cultures */

  const CULTURES = {
    generic:  { label: 'BannerSnort', primary: '#D9AE45', secondary: '#8E2A2E', kingdom: 'Southern Empire' },
    aserai:   { label: 'Aserai',      primary: '#E39A3B', secondary: '#B4532A', kingdom: 'Aserai Sultanate' },
    battania: { label: 'Battania',    primary: '#6DB56B', secondary: '#2F6B45', kingdom: 'Kingdom of Battania' },
    empire:   { label: 'Empire',      primary: '#A982E0', secondary: '#6A3FA0', kingdom: 'Southern Empire' },
    khuzait:  { label: 'Khuzait',     primary: '#45BFB0', secondary: '#1F7A78', kingdom: 'Khuzait Khanate' },
    sturgia:  { label: 'Sturgia',     primary: '#6AA6EA', secondary: '#2B5FA6', kingdom: 'Kingdom of Sturgia' },
    vlandia:  { label: 'Vlandia',     primary: '#F0C23A', secondary: '#B8232F', kingdom: 'Kingdom of Vlandia' },
  };

  // Who the clan is fighting. Khuzait players fight Sturgia instead of themselves.
  function enemyOf(culture) {
    return culture === 'khuzait'
      ? { faction: 'Kingdom of Sturgia', lord: 'Godun', lord2: 'Raganvad', lord3: 'Olek' }
      : { faction: 'Khuzait Khanate', lord: 'Sein Buyuruk', lord2: 'Monchug', lord3: 'Ilatha' };
  }

  /* ------------------------------------------------------------------ theme */

  // Walk a colour darker (or lighter) until it reaches the wanted contrast on a background.
  function towardContrast(color, bg, ratio, dir) {
    let c = color;
    for (let i = 0; i < 20 && getContrastRatio(c, bg) < ratio; i++) {
      c = dir === 'darker' ? darken(c, 0.06) : lighten(c, 0.08);
    }
    return c;
  }

  // Darker tone of the same hue for text and thin strokes on light paper.
  function hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, sat, l];
  }
  function hslToHex(h, sat, l) {
    const f = (k) => {
      const kk = (k + h / 30) % 12, a = sat * Math.min(l, 1 - l);
      const v = l - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1));
      return Math.round(v * 255).toString(16).padStart(2, '0');
    };
    return '#' + f(0) + f(8) + f(4);
  }
  function inkOn(color, bg, ratio) {
    let [h, sat, l] = hexToHsl(color);
    if (h >= 38 && h <= 62) h -= 6; // yellows go amber, not olive, when they darken
    let c = color;
    for (let i = 0; i < 40 && getContrastRatio(c, bg) < ratio; i++) { l -= 0.02; c = hslToHex(h, Math.min(1, sat * 1.02), l); }
    return c;
  }

  function makeTheme(mode, cultureKey) {
    const c = CULTURES[cultureKey];
    const dark = mode === 'dark';
    const bg = dark ? '#121110' : '#F6F5F3';
    const paper = dark ? '#1C1B19' : '#FFFFFF';
    // Primary stays the bright culture colour for fills (chips, FAB, ring) with dark text on top.
    // `ink` is the same hue at text contrast: used for coloured text, icons, bars and lines.
    const primary = dark ? towardContrast(c.primary, paper, 4.5, 'lighter') : c.primary;
    const ink = dark ? primary : inkOn(c.primary, bg, 4.5);
    const secondary = dark ? towardContrast(c.secondary, paper, 4.5, 'lighter') : inkOn(c.secondary, bg, 4.5);
    return createTheme({
      palette: {
        mode,
        contrastThreshold: 4.5,
        primary: { main: primary },
        ink: { main: ink },
        secondary: { main: secondary },
        background: { default: bg, paper },
        divider: dark ? 'rgba(255,248,240,0.09)' : 'rgba(30,24,16,0.10)',
        text: dark
          ? { primary: 'rgba(255,250,244,0.94)', secondary: 'rgba(255,250,244,0.68)' }
          : { primary: 'rgba(24,20,16,0.92)', secondary: 'rgba(24,20,16,0.66)' },
        success: { main: dark ? '#7CC47F' : '#2E7D32' },
        warning: { main: dark ? '#F2B84B' : '#9A5B00' },
        error: { main: dark ? '#F28B82' : '#C62828' },
      },
      shape: { borderRadius: 12 },
      typography: {
        fontFamily: 'Roboto, system-ui, sans-serif',
        h5: { fontWeight: 500, letterSpacing: 0 },
        h6: { fontWeight: 500, letterSpacing: 0 },
        subtitle1: { fontWeight: 500 },
        subtitle2: { fontWeight: 500 },
        overline: { fontWeight: 500, letterSpacing: '0.08em', lineHeight: 1.6 },
        button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0.1 },
      },
      components: {
        MuiCssBaseline: {
          styleOverrides: { body: { WebkitFontSmoothing: 'antialiased' } },
        },
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiCard: {
          defaultProps: { variant: 'outlined' },
          styleOverrides: { root: { transition: 'border-color 150ms' } },
        },
        MuiChip: { styleOverrides: { root: { fontWeight: 500 }, outlinedPrimary: { color: ink, borderColor: alpha(ink, 0.6) } } },
        MuiButton: { styleOverrides: { textPrimary: { color: ink }, outlinedPrimary: { color: ink, borderColor: alpha(ink, 0.5) } } },
        MuiTab: { styleOverrides: { root: { textTransform: 'none', minHeight: 48, fontWeight: 500, fontSize: '0.875rem', '&.Mui-selected': { color: ink } } } },
        MuiTabs: { styleOverrides: { indicator: { backgroundColor: ink, height: 3, borderRadius: '3px 3px 0 0' } } },
        MuiLinearProgress: { styleOverrides: { barColorPrimary: { backgroundColor: ink } } },
        MuiSelect: { styleOverrides: { root: { '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: ink } } } },
        MuiFab: { styleOverrides: { root: { textTransform: 'none' } } },
        MuiBottomNavigationAction: {
          styleOverrides: { root: { minWidth: 0, padding: '6px 2px 8px', '&.Mui-selected': { color: ink } }, label: { fontSize: '0.6875rem', '&.Mui-selected': { fontSize: '0.6875rem' } } },
        },
      },
    });
  }

  /* ------------------------------------------------------------------ data (from demo.json, fixed) */

  const GOLD_S12 = [148200, 150250, 152300, 154350, 152800, 154850, 156900, 158950, 157400, 155250, 161500, 163550, 162000, 164050, 166100, 168150, 166600, 168650, 170700, 171650];
  const SERIES = {
    gold: GOLD_S12,
    influence: [412.0, 414.3, 416.6, 418.9, 421.2, 423.5, 425.8, 428.1, 430.4, 432.7, 435.0, 437.3, 439.6, 441.9, 444.2, 446.5, 448.8, 451.1, 453.4, 455.5],
    troops: [131, 131, 131, 129, 129, 129, 127, 127, 127, 125, 125, 125, 123, 114, 114, 112, 112, 118, 116, 118],
    food: [72, 70.0, 68.2, 66.4, 64.6, 62.8, 61.0, 59.2, 69.4, 55.6, 53.8, 52.0, 50.2, 48.4, 58.6, 44.8, 43.0, 41.2, 39.4, 38.0],
    morale: [68, 68.0, 66.5, 65.0, 69.5, 68.0, 66.5, 74.0, 66.5, 65.0, 63.5, 62.0, 60.5, 68.0, 66.5, 65.0, 63.5, 62.0, 51.5, 61.5],
    renown: [1840.5, 1844.7, 1848.9, 1853.1, 1857.3, 1861.5, 1865.7, 1869.9, 1874.1, 1878.3, 1882.5, 1886.7, 1890.9, 1895.1, 1899.3, 1903.5, 1907.7, 1911.9, 1916.1, 1921.0],
  };

  function sessionsFor(culture) {
    const kingdom = CULTURES[culture].kingdom;
    const en = enemyOf(culture);
    return [
      {
        n: 12, days: [612, 631], dates: 'Summer 1 – Summer 20, 1091', duration: '3h 25m', ended: '2 hours ago',
        gold: [148200, 171650], troops: [131, 118], renown: [1840.5, 1921.0], influence: [412.0, 455.5],
        goldSeries: GOLD_S12,
        events: [
          { kind: 'birth', day: 627, date: 'Summer 16', hero: 'Lucon', mother: 'Elys', father: 'Adwa' },
          { kind: 'battle', day: 630, date: 'Summer 19', result: 'lost', where: 'Field battle near Usek Castle',
            own: { name: 'Party of Adwa', fielded: 118, lost: 22 }, enemy: { name: en.lord2 + ' and ' + en.lord3, fielded: 178, lost: 37 },
            renown: 0, influence: 0, plunder: 0, died: 13, wounded: 9 },
          { kind: 'fief', day: 625, date: 'Summer 14', settlement: 'Usek Castle', how: 'Granted by the king after the siege' },
          { kind: 'battle', day: 624, date: 'Summer 13', result: 'won', where: 'Siege of Usek Castle', title: 'Took Usek Castle by storm',
            own: { name: 'Army of Garios', fielded: 800, lost: 188 }, enemy: { name: 'Garrison of Usek Castle', fielded: 241, lost: 241 },
            renown: 18.2, influence: 22.0, plunder: 0, died: 11, wounded: 19 },
          { kind: 'war', day: 619, date: 'Summer 8', faction: en.faction, kingdom },
          { kind: 'battle', day: 616, date: 'Summer 5', result: 'won', where: 'Field battle near Vostrum',
            own: { name: 'Party of Adwa', fielded: 131, lost: 12 }, enemy: { name: en.lord, fielded: 84, lost: 84 },
            renown: 6.4, influence: 3.1, plunder: 2210, died: 4, wounded: 8 },
          { kind: 'level', day: 616, date: 'Summer 5', hero: 'Adwa', level: 24 },
          { kind: 'marriage', day: 615, date: 'Summer 4', a: 'Adwa', b: 'Elys' },
          { kind: 'trade', day: 613, date: 'Summer 2', settlement: 'Vostrum', earned: 9840, spent: 3120, sold: '24 Silk, 6 Jewelry', bought: '60 Grain' },
        ],
      },
      {
        n: 11, days: [590, 611], dates: 'Spring 23 – Summer 1, 1091', duration: '2h 50m', ended: '3 days ago',
        gold: [131400, 148200], troops: [104, 131], renown: [1772.0, 1840.5], influence: [371.0, 412.0],
        goldSeries: [131400, 132900, 131100, 134800, 136200, 135500, 138900, 140100, 139300, 142600, 144000, 143100, 146500, 148200],
        events: [
          { kind: 'workshop', day: 608, date: 'Spring 41', type: 'Wool Weavery', town: 'Vostrum', cost: 14000, profit: 3120 },
          { kind: 'companion', day: 601, date: 'Spring 34', hero: 'Odval Coalbiter', note: 'Steward 142 · now governor of Lycaron' },
          { kind: 'tournament', day: 596, date: 'Spring 29', town: 'Lycaron', won: true, prize: 'Noble Cavalry Helmet' },
          { kind: 'skill', day: 593, date: 'Spring 26', hero: 'Adwa', skill: 'Leadership', value: 175 },
        ],
      },
      {
        n: 10, days: [571, 589], dates: 'Spring 4 – Spring 22, 1091', duration: '1h 55m', ended: '5 days ago',
        gold: [118300, 131400], troops: [96, 104], renown: [1716.4, 1772.0], influence: [340.0, 371.0],
        goldSeries: [118300, 119800, 121500, 120900, 124300, 126100, 125400, 128800, 130200, 131400],
        events: [
          { kind: 'fief', day: 584, date: 'Spring 17', settlement: 'Lycaron', how: 'Voted to you by the clans of the ' + kingdom },
          { kind: 'companion', day: 576, date: 'Spring 9', hero: 'Tessa of the Wastes', note: 'Scout 118 · rides with your party' },
          { kind: 'crafted', day: 573, date: 'Spring 6', item: 'Two-handed sword', value: 8400 },
        ],
      },
      {
        n: 9, days: [549, 570], dates: 'Winter 25 – Spring 3, 1091', duration: '2h 10m', ended: '1 week ago',
        gold: [102700, 118300], troops: [88, 96], renown: [1650.9, 1716.4], influence: [301.5, 340.0],
        goldSeries: [102700, 104100, 103600, 107200, 109800, 111000, 113400, 112900, 116000, 118300],
        events: [
          { kind: 'workshop', day: 566, date: 'Spring 1', type: 'Smithy', town: 'Lycaron', cost: 15200, profit: 1890 },
          { kind: 'companion', day: 552, date: 'Winter 28', hero: 'Hasra the Swift', note: 'Riding 160 · leads your second party' },
        ],
      },
    ];
  }

  const NOW = {
    day: 631, date: 'Summer 20, 1091', place: 'Lycaron',
    tier: 4, renown: 1921, tierFrom: 900, tierTo: 2350,
    stats: [
      { key: 'gold', label: 'Gold', icon: 'paid', value: 171650, fmt: 'int', delta: '+23,450', series: SERIES.gold, good: true },
      { key: 'influence', label: 'Influence', icon: 'account_balance', value: 455.5, fmt: 'dec', delta: '+43.5', series: SERIES.influence, good: true },
      { key: 'troops', label: 'Troops', icon: 'groups', value: 118, fmt: 'int', sub: 'of 142 · 14 wounded', series: SERIES.troops },
      { key: 'food', label: 'Food', icon: 'restaurant', value: 38, fmt: 'int', sub: '6 days left', series: SERIES.food, warn: true },
      { key: 'morale', label: 'Morale', icon: 'sentiment_satisfied', value: 61.5, fmt: 'dec', sub: 'steady', series: SERIES.morale },
      { key: 'health', label: 'Health', icon: 'favorite', value: 82, fmt: 'int', sub: 'of 120', bar: 82 / 120 },
    ],
    warnings: [
      { severity: 'error', icon: 'gpp_maybe', text: 'Loyalty in Usek Castle is 21', hint: 'Below 25 the castle can revolt' },
      { severity: 'warning', icon: 'restaurant', text: 'Your party has food for 6 days', hint: 'Losing 6.2 food a day' },
      { severity: 'warning', icon: 'person_off', text: 'Usek Castle has no governor', hint: 'Loyalty and security grow slower' },
    ],
  };

  const NAV = [
    { key: 'now', label: 'Now', icon: 'today' },
    { key: 'sessions', label: 'Sessions', icon: 'timer' },
    { key: 'realm', label: 'Realm', icon: 'castle' },
    { key: 'family', label: 'Family', icon: 'family_restroom' },
    { key: 'plans', label: 'Plans', icon: 'flag' },
    { key: 'history', label: 'History', icon: 'history' },
  ];

  const FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'battles', label: 'Battles', kinds: ['battle', 'tournament'] },
    { key: 'trade', label: 'Trade', kinds: ['trade', 'workshop', 'crafted'] },
    { key: 'family', label: 'Family', kinds: ['birth', 'marriage', 'companion'] },
    { key: 'realm', label: 'Realm', kinds: ['fief', 'war'] },
  ];

  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmt = (v, kind) => (kind === 'dec' ? nf1.format(v) : nf0.format(v));
  const signed = (v, kind) => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v), kind);
  const TAB = { fontVariantNumeric: 'tabular-nums' };

  /* ------------------------------------------------------------------ small parts */

  function Icon({ name, size = 20, filled = false, sx }) {
    return html`<${Box} component="span" className=${'material-symbols-rounded' + (filled ? ' filled' : '')}
      aria-hidden="true" sx=${{ fontSize: size, width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...sx }}>${name}<//>`;
  }

  function Logo({ size = 40 }) {
    return html`<${Box} sx=${{
      width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', flexShrink: 0,
      boxShadow: (t) => `0 0 0 2px ${t.palette.primary.main}, 0 0 0 4px ${t.palette.background.paper}`,
      bgcolor: 'common.black',
    }}>
      <img src="../../embleem.png" alt="BannerSnort" style=${{ position: 'absolute', left: '50%', top: '50%', width: '110%', height: '110%', transform: 'translate(-50%, -50%)', display: 'block' }} />
    <//>`;
  }

  function Sparkline({ data, height = 32, color = 'ink.main', fill = true, strokeWidth = 1.75 }) {
    const w = 100;
    const min = Math.min(...data), max = Math.max(...data);
    const span = max - min || 1;
    const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - 2 - ((v - min) / span) * (height - 4)]);
    const line = pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ');
    const area = `0,${height} ${line} ${w},${height}`;
    return html`<${Box} component="svg" viewBox=${`0 0 ${w} ${height}`} preserveAspectRatio="none"
      sx=${{ width: '100%', height, display: 'block', color, overflow: 'visible' }} aria-hidden="true">
      ${fill && html`<polygon points=${area} fill="currentColor" opacity="0.14" />`}
      <polyline points=${line} fill="none" stroke="currentColor" stroke-width=${strokeWidth} stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
    <//>`;
  }

  function IconBadge({ name, tone = 'primary', size = 40 }) {
    return html`<${Box} sx=${{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      bgcolor: (t) => tone === 'neutral' ? t.palette.action.hover : alpha(t.palette[tone].main, t.palette.mode === 'dark' ? 0.16 : 0.10),
      color: tone === 'neutral' ? 'text.secondary' : tone === 'primary' ? 'ink.main' : `${tone}.main`,
    }}><${Icon} name=${name} size=${Math.round(size * 0.5)} /><//>`;
  }

  function DayLabel({ day, date }) {
    return html`<${Typography} variant="caption" color="text.secondary" sx=${{ ...TAB, whiteSpace: 'nowrap' }}>Day ${day} · ${date}<//>`;
  }

  /* ------------------------------------------------------------------ cards */

  function FeedCard({ children, sx }) {
    return html`<${Card} sx=${{ '&:hover': { borderColor: (t) => alpha(t.palette.primary.main, 0.45) }, ...sx }}>${children}<//>`;
  }

  function FromTo({ label, from, to, kind = 'int' }) {
    const d = to - from;
    return html`<${Box} sx=${{ minWidth: 0 }}>
      <${Typography} variant="overline" color="text.secondary" component="div">${label}<//>
      <${Typography} variant="subtitle1" component="div" sx=${{ ...TAB, lineHeight: 1.3 }}>${fmt(to, kind)}<//>
      <${Typography} variant="caption" component="div" sx=${{ ...TAB, color: d >= 0 ? 'success.main' : 'text.secondary' }}>
        ${signed(d, kind)}
      <//>
      <${Typography} variant="caption" component="div" color="text.secondary" sx=${TAB}>from ${fmt(from, kind)}<//>
    <//>`;
  }

  function SessionCard({ s, latest, onShare, onOpenHistory, compact, hideShare }) {
    return html`<${FeedCard}>
      <${CardContent} sx=${{ p: { xs: 2, sm: 3 }, pb: '8px !important' }}>
        <${Stack} direction="row" spacing=${2} alignItems="flex-start">
          <${IconBadge} name="hourglass_bottom" size=${44} />
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Stack} direction="row" spacing=${1} alignItems="center">
              <${Typography} variant="overline" color="ink.main">Session ${s.n}<//>
              ${latest && html`<${Chip} label="Latest" size="small" color="primary" variant="outlined" sx=${{ height: 20, fontSize: 11 }} />`}
            <//>
            <${Typography} variant="h6" component="h2" sx=${{ ...TAB, lineHeight: 1.25 }}>Days ${s.days[0]}–${s.days[1]} · ${s.duration}<//>
            <${Typography} variant="body2" color="text.secondary">${s.dates} · ended ${s.ended}<//>
          <//>
        <//>
        <${Box} sx=${{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2, mt: 2.5 }}>
          <${FromTo} label="Gold" from=${s.gold[0]} to=${s.gold[1]} />
          <${FromTo} label="Troops" from=${s.troops[0]} to=${s.troops[1]} />
          <${FromTo} label="Renown" from=${s.renown[0]} to=${s.renown[1]} kind="dec" />
        <//>
        ${!compact && html`<${Box} sx=${{ mt: 2.5 }}>
          <${Sparkline} data=${s.goldSeries} height=${56} />
          <${Stack} direction="row" justifyContent="space-between" sx=${{ mt: 0.5 }}>
            <${Typography} variant="caption" color="text.secondary" sx=${TAB}>Day ${s.days[0]}<//>
            <${Typography} variant="caption" color="text.secondary">Gold through the session<//>
            <${Typography} variant="caption" color="text.secondary" sx=${TAB}>Day ${s.days[1]}<//>
          <//>
        <//>`}
      <//>
      <${CardActions} sx=${{ px: { xs: 1, sm: 2 }, pb: 1.5 }}>
        ${!hideShare && html`<${Button} size="small" startIcon=${html`<${Icon} name="ios_share" size=${18} />`} onClick=${onShare}>Share session<//>`}
        ${onOpenHistory && html`<${Button} size="small" color="inherit" sx=${{ color: 'text.secondary' }} onClick=${onOpenHistory}
          endIcon=${html`<${Icon} name="chevron_right" size=${18} />`}>${s.events.length} moments<//>`}
      <//>
    <//>`;
  }

  function ForceBar({ side, name, fielded, lost, max, mine }) {
    const width = (fielded / max) * 100;
    const standing = ((fielded - lost) / fielded) * 100;
    const tone = mine ? 'ink.main' : 'text.secondary';
    return html`<${Box}>
      <${Stack} direction="row" justifyContent="space-between" alignItems="baseline" spacing=${1}>
        <${Typography} variant="body2" noWrap sx=${{ minWidth: 0 }}>
          <${Box} component="span" sx=${{ color: 'text.secondary', mr: 0.75 }}>${side}<//>${name}
        <//>
        <${Typography} variant="body2" sx=${{ ...TAB, whiteSpace: 'nowrap' }}>
          ${fmt(fielded)} <${Box} component="span" sx=${{ color: 'text.secondary' }}>· lost ${fmt(lost)}<//>
        <//>
      <//>
      <${Box} sx=${{ mt: 0.75, height: 10, borderRadius: 5, bgcolor: 'action.hover', overflow: 'hidden' }}>
        <${Box} sx=${{ width: width + '%', height: '100%', display: 'flex' }}>
          <${Box} sx=${{ width: standing + '%', bgcolor: tone }} />
          <${Box} sx=${{ flex: 1, bgcolor: tone, opacity: 0.32 }} />
        <//>
      <//>
    <//>`;
  }

  function ResultChip({ won, size = 'small' }) {
    return won
      ? html`<${Chip} size=${size} color="primary" label="Victory" icon=${html`<${Icon} name="military_tech" size=${16} />`} />`
      : html`<${Chip} size=${size} variant="outlined" label="Defeat" icon=${html`<${Icon} name="flag" size=${16} />`} sx=${{ color: 'text.secondary' }} />`;
  }

  function battleTitle(e) {
    if (e.title) return e.title;
    return (e.result === 'won' ? 'Victory over ' : 'Defeated by ') + e.enemy.name;
  }

  function BattleCard({ e }) {
    const max = Math.max(e.own.fielded, e.enemy.fielded);
    const won = e.result === 'won';
    const gains = [];
    if (e.renown) gains.push({ icon: 'star', label: '+' + nf1.format(e.renown) + ' renown' });
    if (e.influence) gains.push({ icon: 'account_balance', label: '+' + nf1.format(e.influence) + ' influence' });
    if (e.plunder) gains.push({ icon: 'paid', label: '+' + nf0.format(e.plunder) + ' plunder' });
    gains.push({ icon: 'personal_injury', label: e.died + ' died · ' + e.wounded + ' wounded' });
    return html`<${FeedCard}>
      <${CardContent} sx=${{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
        <${Stack} direction="row" spacing=${2} alignItems="flex-start">
          <${IconBadge} name="swords" tone=${won ? 'primary' : 'neutral'} />
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Stack} direction="row" spacing=${1} alignItems="center" justifyContent="space-between">
              <${ResultChip} won=${won} />
              <${DayLabel} day=${e.day} date=${e.date} />
            <//>
            <${Typography} variant="subtitle1" component="h3" sx=${{ mt: 1, lineHeight: 1.3 }}>
              ${battleTitle(e)}
            <//>
            <${Typography} variant="body2" color="text.secondary">${e.where}<//>
          <//>
        <//>
        <${Stack} spacing=${1.5} sx=${{ mt: 2 }}>
          <${ForceBar} side="You" name=${e.own.name} fielded=${e.own.fielded} lost=${e.own.lost} max=${max} mine=${true} />
          <${ForceBar} side="Foe" name=${e.enemy.name} fielded=${e.enemy.fielded} lost=${e.enemy.lost} max=${max} mine=${false} />
        <//>
        <${Stack} direction="row" useFlexGap flexWrap="wrap" spacing=${1} sx=${{ mt: 2 }}>
          ${gains.map((g) => html`<${Chip} key=${g.label} size="small" variant="outlined" label=${g.label}
            icon=${html`<${Icon} name=${g.icon} size=${16} />`} sx=${{ ...TAB, borderColor: 'divider' }} />`)}
        <//>
      <//>
    <//>`;
  }

  // Title, body, icon and tone for every non-battle moment.
  function describe(e) {
    switch (e.kind) {
      case 'birth': return { icon: 'child_care', tone: 'secondary', title: `${e.hero} was born`, body: `Son of ${e.father} and ${e.mother}. The clan now counts 7 members.` };
      case 'fief': return { icon: 'castle', tone: 'primary', title: `${e.settlement} is yours`, body: e.how + '.' };
      case 'war': return { icon: 'crisis_alert', tone: 'secondary', title: /^Kingdom of /.test(e.faction) ? `War declared on ${e.faction.replace(/^Kingdom of /, '')}` : `War declared on the ${e.faction}`, body: `The ${e.kingdom} is now at war with the ${e.faction}.` };
      case 'level': return { icon: 'keyboard_double_arrow_up', tone: 'primary', title: `${e.hero} reached level ${e.level}`, body: 'One new perk to choose.' };
      case 'marriage': return { icon: 'favorite', tone: 'secondary', title: `${e.a} married ${e.b}`, body: `${e.b} joins clan dey Adwa.` };
      case 'trade': return { icon: 'storefront', tone: 'primary', title: `Traded in ${e.settlement}`, body: `Sold ${e.sold} · bought ${e.bought}`, amount: e.earned - e.spent };
      case 'workshop': return { icon: 'factory', tone: 'primary', title: `Bought a ${e.type} in ${e.town}`, body: `Paid ${nf0.format(e.cost)} · earns about ${nf0.format(e.profit)} a week` };
      case 'companion': return { icon: 'person_add', tone: 'secondary', title: `${e.hero} joined the clan`, body: e.note };
      case 'tournament': return { icon: 'emoji_events', tone: 'primary', title: e.won ? `Won the tournament in ${e.town}` : `Tournament in ${e.town}`, body: e.won ? `Prize: ${e.prize}` : `Won by ${e.winner}` };
      case 'skill': return { icon: 'trending_up', tone: 'primary', title: `${e.skill} reached ${e.value}`, body: `${e.hero} keeps learning.` };
      case 'crafted': return { icon: 'hardware', tone: 'primary', title: `Forged a ${e.item}`, body: `Worth ${nf0.format(e.value)} gold` };
      default: return { icon: 'circle', tone: 'primary', title: e.kind, body: '' };
    }
  }

  function EventCard({ e }) {
    const d = describe(e);
    return html`<${FeedCard}>
      <${CardContent} sx=${{ p: { xs: 2, sm: 2.5 }, '&:last-child': { pb: { xs: 2, sm: 2.5 } } }}>
        <${Stack} direction="row" spacing=${2} alignItems="flex-start">
          <${IconBadge} name=${d.icon} tone=${d.tone} />
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Stack} direction="row" spacing=${1} justifyContent="space-between" alignItems="baseline">
              <${Typography} variant="subtitle1" component="h3" sx=${{ lineHeight: 1.35 }}>${d.title}<//>
              ${d.amount != null && html`<${Typography} variant="subtitle1" sx=${{ ...TAB, color: 'success.main', whiteSpace: 'nowrap' }}>${signed(d.amount)}<//>`}
            <//>
            <${Typography} variant="body2" color="text.secondary">${d.body}<//>
            <${Box} sx=${{ mt: 0.75 }}><${DayLabel} day=${e.day} date=${e.date} /><//>
          <//>
        <//>
      <//>
    <//>`;
  }

  /* ------------------------------------------------------------------ filters */

  function matches(filter, e) {
    const f = FILTERS.find((x) => x.key === filter);
    return !f.kinds || f.kinds.includes(e.kind);
  }

  function FilterChips({ value, onChange, counts }) {
    return html`<${Stack} direction="row" spacing=${1} className="no-scrollbar"
      sx=${{ overflowX: 'auto', mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 }, py: 0.5 }} role="tablist" aria-label="Filter the chronicle">
      ${FILTERS.map((f) => {
        const on = value === f.key;
        return html`<${Chip} key=${f.key} role="tab" aria-selected=${on}
          label=${html`<span>${f.label} <${Box} component="span" sx=${{ ...TAB, opacity: 0.72, ml: 0.25 }}>${counts[f.key]}<//></span>`}
          color=${on ? 'primary' : 'default'} variant=${on ? 'filled' : 'outlined'} clickable onClick=${() => onChange(f.key)}
          icon=${on ? html`<${Icon} name="check" size=${18} />` : undefined}
          sx=${{ flexShrink: 0, height: 36, borderRadius: '8px', px: 0.5, ...(on ? {} : { borderColor: 'divider' }) }} />`;
      })}
    <//>`;
  }

  function countBy(events) {
    const c = {};
    FILTERS.forEach((f) => { c[f.key] = events.filter((e) => matches(f.key, e)).length; });
    return c;
  }

  /* ------------------------------------------------------------------ right now */

  function StatTile({ s, wide }) {
    return html`<${Box} sx=${{ p: 1.5, pb: 1.25, borderRadius: '8px', bgcolor: 'action.hover', minWidth: 0, height: '100%' }}>
      <${Stack} direction="row" spacing=${0.75} alignItems="center" sx=${{ color: 'text.secondary' }}>
        <${Icon} name=${s.icon} size=${16} />
        <${Typography} variant="caption" sx=${{ fontWeight: 500 }}>${s.label}<//>
      <//>
      <${Typography} variant="h6" component="div" sx=${{ ...TAB, mt: 0.5, lineHeight: 1.2, color: s.warn ? 'warning.main' : 'text.primary' }}>${fmt(s.value, s.fmt)}<//>
      <${Typography} variant="caption" component="div" noWrap sx=${{ ...TAB, color: s.good ? 'success.main' : s.warn ? 'warning.main' : 'text.secondary' }}>${s.delta || s.sub}<//>
      <${Box} sx=${{ mt: 0.75, height: 16, display: 'flex', alignItems: 'flex-end' }}>
        ${s.series
          ? html`<${Sparkline} data=${s.series} height=${16} fill=${false} strokeWidth=${1.5} color=${s.warn ? 'warning.main' : 'ink.main'} />`
          : html`<${LinearProgress} variant="determinate" value=${s.bar * 100} sx=${{ width: '100%', height: 6, borderRadius: 3, mb: 0.5 }} />`}
      <//>
    <//>`;
  }

  function WarningRow({ w }) {
    return html`<${Stack} direction="row" spacing=${1.5} alignItems="flex-start" sx=${{ py: 1 }}>
      <${Icon} name=${w.icon} size=${20} filled=${true} sx=${{ color: w.severity + '.main', mt: '1px' }} />
      <${Box} sx=${{ minWidth: 0 }}>
        <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>${w.text}<//>
        <${Typography} variant="caption" color="text.secondary">${w.hint}<//>
      <//>
    <//>`;
  }

  function RightNowPanel() {
    return html`<${Card} component="aside" aria-label="Right now">
      <${CardContent} sx=${{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <${Typography} variant="overline" color="text.secondary" component="div">Right now<//>
        <${Typography} variant="subtitle1" sx=${TAB}>Day ${NOW.day} · ${NOW.date}<//>
        <${Stack} direction="row" spacing=${0.5} alignItems="center" sx=${{ color: 'text.secondary' }}>
          <${Icon} name="location_on" size=${16} /><${Typography} variant="body2">In ${NOW.place}<//>
        <//>
        <${Divider} sx=${{ mt: 2, mb: 1.5 }} />
        <${Typography} variant="subtitle2">Needs attention<//>
        <${Box}>${NOW.warnings.map((w) => html`<${WarningRow} key=${w.text} w=${w} />`)}<//>
        <${Divider} sx=${{ mt: 1, mb: 2 }} />
        <${Box} sx=${{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          ${NOW.stats.map((s) => html`<${StatTile} key=${s.key} s=${s} />`)}
        <//>
      <//>
    <//>`;
  }

  function MobileNow() {
    const [open, setOpen] = useState(false);
    const first = NOW.warnings[0];
    return html`<${Box}>
      <${Stack} direction="row" spacing=${1} className="no-scrollbar"
        sx=${{ overflowX: 'auto', mx: -2, px: 2, pb: 0.5, scrollSnapType: 'x mandatory', scrollPaddingLeft: 16 }} aria-label="Key numbers">
        ${NOW.stats.map((s) => html`<${Box} key=${s.key} sx=${{ flex: '0 0 132px', scrollSnapAlign: 'start' }}>
          <${Paper} variant="outlined" sx=${{ borderRadius: '12px', overflow: 'hidden', height: '100%' }}><${StatTile} s=${s} /><//>
        <//>`)}
      <//>
      <${Card} sx=${{ mt: 1.5 }}>
        <${ButtonBase} onClick=${() => setOpen(!open)} aria-expanded=${open}
          sx=${{ width: '100%', textAlign: 'left', px: 2, py: 1.5, display: 'flex', gap: 1.5, alignItems: 'center', justifyContent: 'flex-start' }}>
          <${Box} sx=${{ position: 'relative' }}>
            <${Icon} name="notifications" size=${22} filled=${true} sx=${{ color: 'warning.main' }} />
          <//>
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>${NOW.warnings.length} things need attention<//>
            <${Typography} variant="caption" color="text.secondary" noWrap component="div">${open ? 'Day ' + NOW.day + ' · in ' + NOW.place : first.text + ' · +' + (NOW.warnings.length - 1) + ' more'}<//>
          <//>
          <${Icon} name=${open ? 'expand_less' : 'expand_more'} size=${24} sx=${{ color: 'text.secondary' }} />
        <//>
        <${Collapse} in=${open}>
          <${Divider} />
          <${Box} sx=${{ px: 2, py: 0.5 }}>${NOW.warnings.map((w) => html`<${WarningRow} key=${w.text} w=${w} />`)}<//>
        <//>
      <//>
    <//>`;
  }

  /* ------------------------------------------------------------------ screens */

  function NowScreen({ sessions, filter, setFilter, onShare, goHistory, mobile }) {
    const s = sessions[0];
    const counts = countBy(s.events);
    const shown = s.events.filter((e) => matches(filter, e)).sort((a, b) => b.day - a.day);
    const fl = FILTERS.find((f) => f.key === filter);
    return html`<${Stack} spacing=${2}>
      ${mobile && html`<${MobileNow} />`}
      <${Box}>
        ${!mobile && html`<${Typography} variant="h5" component="h1" sx=${{ mb: 0.5 }}>Chronicle<//>`}
        ${!mobile && html`<${Typography} variant="body2" color="text.secondary" sx=${{ mb: 2 }}>What happened in your campaign, newest first.<//>`}
        <${FilterChips} value=${filter} onChange=${setFilter} counts=${{ ...counts, all: counts.all + 1 }} />
      <//>
      ${filter === 'all' && html`<${SessionCard} s=${s} latest=${true} onShare=${onShare} onOpenHistory=${goHistory} hideShare=${mobile} />`}
      ${shown.map((e, i) => (e.kind === 'battle' ? html`<${BattleCard} key=${i} e=${e} />` : html`<${EventCard} key=${i} e=${e} />`))}
      ${shown.length === 0 && html`<${EmptyState} icon="filter_alt_off" title=${'No ' + fl.label.toLowerCase() + ' this session'}
        text="Play on and it will show up here." action="Show everything" onAction=${() => setFilter('all')} />`}
      <${Button} variant="outlined" color="inherit" onClick=${goHistory}
        sx=${{ borderColor: 'divider', color: 'text.secondary', py: 1.25 }} startIcon=${html`<${Icon} name="history" size=${20} />`}>
        Earlier: Session ${sessions[1].n} and before
      <//>
    <//>`;
  }

  function SessionsScreen({ sessions, onShare, goHistory }) {
    return html`<${Stack} spacing=${2}>
      <${Box}>
        <${Typography} variant="h5" component="h1">Sessions<//>
        <${Typography} variant="body2" color="text.secondary">Every time you played, from the first upload to the last.<//>
      <//>
      ${sessions.map((s, i) => html`<${SessionCard} key=${s.n} s=${s} latest=${i === 0} onShare=${onShare} onOpenHistory=${goHistory} />`)}
    <//>`;
  }

  function HistoryRow({ e, last }) {
    const battle = e.kind === 'battle';
    const d = battle ? null : describe(e);
    const won = battle && e.result === 'won';
    return html`<${Stack} direction="row" spacing=${2} sx=${{ position: 'relative' }}>
      <${Box} sx=${{ position: 'relative', width: 32, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
        ${!last && html`<${Box} sx=${{ position: 'absolute', top: 36, bottom: -4, width: 2, bgcolor: 'divider', borderRadius: 1 }} />`}
        <${IconBadge} name=${battle ? 'swords' : d.icon} tone=${battle ? (won ? 'primary' : 'neutral') : d.tone} size=${32} />
      <//>
      <${Box} sx=${{ flex: 1, minWidth: 0, pb: last ? 0.5 : 2.5, pt: 0.5 }}>
        <${Stack} direction="row" spacing=${1} justifyContent="space-between" alignItems="baseline">
          <${Typography} variant="body1" sx=${{ fontWeight: 500, minWidth: 0 }}>
            ${battle ? battleTitle(e) : d.title}
          <//>
          <${Typography} variant="caption" color="text.secondary" sx=${{ ...TAB, whiteSpace: 'nowrap' }}>Day ${e.day}<//>
        <//>
        <${Typography} variant="body2" color="text.secondary">
          ${battle ? `${e.where} · ${fmt(e.own.fielded)} against ${fmt(e.enemy.fielded)} · lost ${e.own.lost}` : d.body}
        <//>
      <//>
    <//>`;
  }

  function HistoryScreen({ sessions, filter, setFilter, onShare, mobile }) {
    const all = sessions.flatMap((s) => s.events);
    const counts = countBy(all);
    const [closed, setClosed] = useState({});
    return html`<${Stack} spacing=${2}>
      <${Box}>
        <${Typography} variant="h5" component="h1">History<//>
        <${Typography} variant="body2" color="text.secondary" sx=${{ mb: 2 }}>The whole campaign, one session at a time.<//>
        <${FilterChips} value=${filter} onChange=${setFilter} counts=${counts} />
      <//>
      ${sessions.map((s) => {
        const ev = s.events.filter((e) => matches(filter, e)).sort((a, b) => b.day - a.day);
        const isClosed = !!closed[s.n];
        const dg = s.gold[1] - s.gold[0];
        return html`<${Card} key=${s.n} component="section" sx=${{ overflow: 'visible' }}>
          <${ButtonBase} onClick=${() => setClosed({ ...closed, [s.n]: !isClosed })} aria-expanded=${!isClosed}
            sx=${{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 2, px: { xs: 2, sm: 2.5 }, py: 2,
              borderRadius: '12px', position: 'sticky', top: mobile ? 64 : 112, zIndex: 1, bgcolor: 'background.paper',
              '&:hover': { bgcolor: 'action.hover' } }}>
            <${Box} sx=${{ flex: 1, minWidth: 0 }}>
              <${Typography} variant="overline" color="ink.main" component="div">Session ${s.n}<//>
              <${Typography} variant="subtitle1" sx=${{ ...TAB, lineHeight: 1.3 }}>Days ${s.days[0]}–${s.days[1]} · ${s.duration}<//>
            <//>
            <${Box} sx=${{ textAlign: 'right', display: { xs: 'none', sm: 'block' } }}>
              <${Typography} variant="body2" sx=${{ ...TAB, color: dg >= 0 ? 'success.main' : 'text.secondary' }}>${signed(dg)} gold<//>
              <${Typography} variant="caption" color="text.secondary" sx=${TAB}>${signed(s.troops[1] - s.troops[0])} troops · ${signed(s.renown[1] - s.renown[0], 'dec')} renown<//>
            <//>
            <${Icon} name=${isClosed ? 'expand_more' : 'expand_less'} size=${24} sx=${{ color: 'text.secondary' }} />
          <//>
          <${Collapse} in=${!isClosed}>
            <${Divider} />
            <${Box} sx=${{ px: { xs: 2, sm: 2.5 }, pt: 2, pb: 1.5 }}>
              ${ev.length
                ? ev.map((e, i) => html`<${HistoryRow} key=${i} e=${e} last=${i === ev.length - 1} />`)
                : html`<${Typography} variant="body2" color="text.secondary" sx=${{ pb: 1 }}>Nothing of this kind in session ${s.n}.<//>`}
              <${Box} sx=${{ display: 'flex', justifyContent: 'flex-end', mt: 0.5 }}>
                <${Button} size="small" startIcon=${html`<${Icon} name="ios_share" size=${18} />`} onClick=${onShare}>Share session ${s.n}<//>
              <//>
            <//>
          <//>
        <//>`;
      })}
    <//>`;
  }

  function EmptyState({ icon, title, text, action, onAction }) {
    return html`<${Card} sx=${{ borderStyle: 'dashed' }}>
      <${Stack} alignItems="center" spacing=${1.5} sx=${{ py: 6, px: 3, textAlign: 'center' }}>
        <${IconBadge} name=${icon} size=${56} />
        <${Typography} variant="h6" component="h2">${title}<//>
        <${Typography} variant="body2" color="text.secondary" sx=${{ maxWidth: 380 }}>${text}<//>
        ${action && html`<${Button} variant="outlined" onClick=${onAction} sx=${{ mt: 1 }}>${action}<//>`}
      <//>
    <//>`;
  }

  const LATER = {
    realm: { icon: 'castle', text: 'Your fiefs, their loyalty, food and garrisons, and the kingdom you serve would live here.' },
    family: { icon: 'family_restroom', text: 'Adwa, Elys, little Lucon and the companions, with skills and who governs what.' },
    plans: { icon: 'flag', text: 'Goals you set yourself, like the next clan tier or a second caravan, with progress.' },
  };

  /* ------------------------------------------------------------------ chrome */

  function TierProgress({ dense }) {
    const pct = ((NOW.renown - NOW.tierFrom) / (NOW.tierTo - NOW.tierFrom)) * 100;
    return html`<${Stack} direction="row" spacing=${1} alignItems="center" sx=${{ minWidth: 0 }}>
      <${Typography} variant="caption" color="text.secondary" sx=${{ whiteSpace: 'nowrap', fontWeight: 500 }}>Clan tier ${NOW.tier}<//>
      <${Tooltip} title=${`${nf0.format(NOW.renown)} of ${nf0.format(NOW.tierTo)} renown for tier ${NOW.tier + 1}`}>
        <${LinearProgress} variant="determinate" value=${pct} aria-label="Progress to the next clan tier"
          sx=${{ width: dense ? 64 : 96, height: 6, borderRadius: 3, bgcolor: 'action.selected' }} />
      <//>
      ${!dense && html`<${Typography} variant="caption" color="text.secondary" sx=${{ ...TAB, whiteSpace: 'nowrap' }}>${nf0.format(NOW.renown)} / ${nf0.format(NOW.tierTo)}<//>`}
    <//>`;
  }

  function Swatch({ k, size = 12 }) {
    const c = CULTURES[k];
    return html`<${Box} component="span" sx=${{ width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'inline-block',
      background: `linear-gradient(135deg, ${c.primary} 0 50%, ${c.secondary} 50% 100%)` }} />`;
  }

  function CulturePicker({ value, onChange, compact }) {
    const [anchor, setAnchor] = useState(null);
    const items = Object.keys(CULTURES);
    if (compact) {
      return html`<${React.Fragment}>
        <${Tooltip} title="Culture">
          <${IconButton} onClick=${(ev) => setAnchor(ev.currentTarget)} aria-label=${'Culture: ' + CULTURES[value].label}>
            <${Swatch} k=${value} size=${20} />
          <//>
        <//>
        <${Menu} anchorEl=${anchor} open=${!!anchor} onClose=${() => setAnchor(null)}>
          ${items.map((k) => html`<${MenuItem} key=${k} selected=${k === value} onClick=${() => { onChange(k); setAnchor(null); }} sx=${{ gap: 1.5, minWidth: 180 }}>
            <${Swatch} k=${k} size=${16} />${CULTURES[k].label}
          <//>`)}
        <//>
      <//>`;
    }
    return html`<${Select} size="small" value=${value} onChange=${(ev) => onChange(ev.target.value)} aria-label="Culture"
      renderValue=${(k) => html`<${Stack} direction="row" spacing=${1} alignItems="center"><${Swatch} k=${k} /><span>${CULTURES[k].label}</span><//>`}
      sx=${{ minWidth: 150, borderRadius: 5, '& .MuiSelect-select': { py: 0.75 } }}>
      ${items.map((k) => html`<${MenuItem} key=${k} value=${k} sx=${{ gap: 1.5 }}><${Swatch} k=${k} size=${14} />${CULTURES[k].label}<//>`)}
    <//>`;
  }

  function TopBar({ mobile, culture, setCulture, mode, setMode, tab, setTab }) {
    const kingdom = CULTURES[culture].kingdom;
    return html`<${AppBar} position="sticky" elevation=${0} color="inherit"
      sx=${{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
      <${Toolbar} sx=${{ gap: 2, minHeight: { xs: 64 }, px: { xs: 2, md: 3 }, width: '100%', maxWidth: { md: 1072 + 48 }, mx: 'auto' }}>
        <${Logo} size=${mobile ? 36 : 40} />
        <${Box} sx=${{ minWidth: 0, flex: mobile ? 1 : 'none' }}>
          <${Stack} direction="row" spacing=${1} alignItems="baseline">
            <${Typography} variant="subtitle1" component="div" noWrap sx=${{ fontWeight: 700, lineHeight: 1.2 }}>dey Adwa<//>
            ${!mobile && html`<${Typography} variant="caption" color="text.secondary" noWrap>${kingdom}<//>`}
          <//>
          <${TierProgress} dense=${mobile} />
        <//>
        ${!mobile && html`<${Box} sx=${{ flex: 1 }} />`}
        <${CulturePicker} value=${culture} onChange=${setCulture} compact=${mobile} />
        <${Tooltip} title=${mode === 'dark' ? 'Light mode' : 'Dark mode'}>
          <${IconButton} onClick=${() => setMode(mode === 'dark' ? 'light' : 'dark')} aria-label="Toggle light and dark" sx=${{ ml: mobile ? -1.5 : 0 }}>
            <${Icon} name=${mode === 'dark' ? 'light_mode' : 'dark_mode'} size=${22} />
          <//>
        <//>
      <//>
      ${!mobile && html`<${Tabs} value=${tab} onChange=${(_, v) => setTab(v)} variant="standard" sx=${{ width: '100%', maxWidth: 1072, mx: 'auto', '& .MuiTabs-flexContainer': { ml: -2 } }} aria-label="Sections">
        ${NAV.map((n) => html`<${Tab} key=${n.key} value=${n.key} label=${n.label} iconPosition="start"
          icon=${html`<${Icon} name=${n.icon} size=${20} />`} sx=${{ minHeight: 48, px: 2, gap: 0.5 }} />`)}
      <//>`}
    <//>`;
  }

  /* ------------------------------------------------------------------ app */

  // Start state from the URL, e.g. ?culture=vlandia&mode=dark&view=history. Unknown values fall back.
  const START = (() => {
    const q = new URLSearchParams(location.search);
    const pick = (v, ok, dflt) => (ok.includes(v) ? v : dflt);
    return {
      culture: pick(q.get('culture'), Object.keys(CULTURES), 'aserai'),
      mode: pick(q.get('mode'), ['dark', 'light'], 'dark'),
      view: pick(q.get('view'), NAV.map((n) => n.key), 'now'),
    };
  })();

  function App() {
    const [mode, setMode] = useState(START.mode);
    const [culture, setCulture] = useState(START.culture);
    const [tab, setTab] = useState(START.view);
    const [filter, setFilter] = useState('all');
    const [snack, setSnack] = useState(false);
    const theme = useMemo(() => makeTheme(mode, culture), [mode, culture]);
    const mobile = useMediaQuery(theme.breakpoints.down('md'));
    const sessions = useMemo(() => sessionsFor(culture), [culture]);

    useEffect(() => { window.scrollTo(0, 0); }, [tab]);
    useEffect(() => {
      document.documentElement.style.colorScheme = mode;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', theme.palette.background.paper);
    }, [mode, theme]);

    const share = () => {
      const url = 'https://bannersnort.prulwerk.nl/s/adwa/12';
      if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
      setSnack(true);
    };
    const goHistory = () => setTab('history');

    let screen;
    if (tab === 'now') screen = html`<${NowScreen} sessions=${sessions} filter=${filter} setFilter=${setFilter} onShare=${share} goHistory=${goHistory} mobile=${mobile} />`;
    else if (tab === 'sessions') screen = html`<${SessionsScreen} sessions=${sessions} onShare=${share} goHistory=${goHistory} />`;
    else if (tab === 'history') screen = html`<${HistoryScreen} sessions=${sessions} filter=${filter} setFilter=${setFilter} onShare=${share} mobile=${mobile} />`;
    else {
      const n = NAV.find((x) => x.key === tab);
      screen = html`<${Stack} spacing=${2}>
        <${Typography} variant="h5" component="h1">${n.label}<//>
        <${EmptyState} icon=${LATER[tab].icon} title="Not in this prototype" text=${LATER[tab].text} action="Back to the chronicle" onAction=${() => setTab('now')} />
      <//>`;
    }

    const showAside = !mobile && tab === 'now';

    return html`<${ThemeProvider} theme=${theme}>
      <${CssBaseline} />
      <${TopBar} mobile=${mobile} culture=${culture} setCulture=${setCulture} mode=${mode} setMode=${setMode} tab=${tab} setTab=${setTab} />
      <${Box} component="main" sx=${{
        display: 'flex', justifyContent: 'center', gap: 4, alignItems: 'flex-start',
        px: { xs: 2, md: 3 }, pt: { xs: 2, md: 4 }, pb: { xs: 'calc(56px + 96px + env(safe-area-inset-bottom))', md: 12 },
      }}>
        <${Box} sx=${{ width: '100%', maxWidth: 720, minWidth: 0 }}>${screen}<//>
        ${showAside && html`<${Box} sx=${{ width: 320, flexShrink: 0, position: 'sticky', top: 112 + 24 }}><${RightNowPanel} /><//>`}
      <//>

      ${tab === 'now' && mobile && html`<${Fab} variant="extended" color="primary" onClick=${share}
        sx=${{ position: 'fixed', right: 16, bottom: 'calc(64px + 16px + env(safe-area-inset-bottom))', gap: 1 }}>
        <${Icon} name="ios_share" size=${20} />Share session
      <//>`}

      ${mobile && html`<${Paper} elevation=${0} sx=${{ position: 'fixed', left: 0, right: 0, bottom: 0, borderTop: 1, borderColor: 'divider', pb: 'env(safe-area-inset-bottom)', zIndex: 10 }}>
        <${BottomNavigation} value=${tab} onChange=${(_, v) => setTab(v)} showLabels sx=${{ bgcolor: 'background.paper', height: 64 }}>
          ${NAV.map((n) => html`<${BottomNavigationAction} key=${n.key} value=${n.key} label=${n.label}
            icon=${html`<${Box} sx=${{ px: 1.5, py: 0.25, borderRadius: 4, mb: 0.25, display: 'flex',
              bgcolor: tab === n.key ? (t) => alpha(t.palette.primary.main, 0.18) : 'transparent', transition: 'background-color 150ms' }}>
              <${Icon} name=${n.icon} size=${22} filled=${tab === n.key} /><//>`} />`)}
        <//>
      <//>`}

      <${Snackbar} open=${snack} autoHideDuration=${2500} onClose=${() => setSnack(false)} message="Link copied"
        anchorOrigin=${{ vertical: 'bottom', horizontal: 'center' }}
        sx=${{ bottom: { xs: 'calc(64px + 80px + env(safe-area-inset-bottom)) !important', md: '24px !important' } }} />
    <//>`;
  }

  window.chronicleDebug = { makeTheme, CULTURES }; // prototype only: lets a reviewer check contrast from the console
  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
