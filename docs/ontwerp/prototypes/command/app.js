/* BannerSnort, concept "Command": a classic Material dashboard. Throwaway prototype. */
(function () {
  'use strict';

  const e = React.createElement;
  const html = htm.bind(e);
  const { useState, useMemo, useEffect, Fragment } = React;
  const {
    ThemeProvider, CssBaseline, useTheme, useMediaQuery, alpha, TextField,
    Box, Stack, Grid, Paper, Card, CardContent, CardHeader, Typography, Divider, Alert, AlertTitle,
    AppBar, Toolbar, Drawer, List, ListItem, ListItemButton, ListItemIcon, ListItemText, ListItemAvatar,
    BottomNavigation, BottomNavigationAction, IconButton, Tooltip, Button, Menu, MenuItem, Chip, Avatar,
    LinearProgress, Table, TableHead, TableBody, TableRow, TableCell, TableContainer,
  } = MaterialUI;

  /* ------------------------------------------------------------------ cultures (kits live in theme.js) */

  const KIT_KEYS = ['generic', 'aserai', 'battania', 'empire', 'khuzait', 'sturgia', 'vlandia'];
  // Example of a culture the site does not know: a mod reports only its colours.
  const UNKNOWN_EXAMPLE = { seed: '#3E7CB1', seed2: null, label: 'Unknown culture (mod)' };

  function kitFor(src) {
    if (src.type === 'unknown') return window.kitFromColors(src.seed, src.seed2, src.label);
    return window.KITS[src.key] || window.KITS.aserai;
  }
  let WORLD = null; // the active kit, set by App on every render
  const warsFor = (kingdom) => (kingdom === 'Independent' ? [] : kingdom === 'Khuzait Khanate' ? ['Southern Empire'] : ['Khuzait Khanate']);
  const displaySx = (extra) => (t) => ({ ...t.typography.display, ...extra });

  /* ------------------------------------------------------------------ data (from demo.json, trimmed) */

  const CLAN = {
    name: 'dey Adwa', leader: 'Adwa', level: 24,
    day: 631, date: 'Summer 20, 1091',
    tier: 4, renown: 1921.0, tierFrom: 900, tierTo: 2350,
    influence: 455.5, parties: 2, partyLimit: 3, companions: 4, companionLimit: 6,
    wars: ['Khuzait Khanate'],
  };

  // Values at the end of each of the last sessions, oldest first; the last value is "now".
  const KPIS = [
    { key: 'gold', label: 'Gold', icon: 'paid', unit: 'denars', series: [84100, 96300, 108900, 121400, 148200, 171650], sub: 'Clan treasury' },
    { key: 'influence', label: 'Influence', icon: 'account_balance', series: [341, 358, 371, 380, 412, 455.5], sub: 'kingdom' },
    { key: 'troops', label: 'Troops', icon: 'groups', series: [91, 97, 104, 122, 131, 118], sub: '104 healthy · 14 wounded' },
    { key: 'food', label: 'Food', icon: 'grocery', series: [52, 44, 61, 47, 55, 38], sub: '−6.2 per day · 6 days left' },
    { key: 'morale', label: 'Morale', icon: 'sentiment_satisfied', series: [72, 68, 74, 70, 66, 61.5], sub: 'of 100' },
    { key: 'health', label: 'Health', icon: 'favorite', series: [100, 92, 100, 84, 100, 68], suffix: '%', sub: 'Adwa · 82 / 120 HP' },
  ];

  const ALERTS = [
    { severity: 'error', title: 'Loyalty in Usek Castle is 21', text: 'Falling 1.9 per day. Below 25 the castle can rebel.' },
    { severity: 'warning', title: 'Your party has food for 6 days', text: '38 food left, −6.2 per day. Buy grain in Lycaron.' },
    { severity: 'info', title: 'Usek Castle has no governor', text: 'Assign a companion to raise loyalty and security.' },
  ];

  const FINANCE = {
    income: [
      { label: 'Taxes · Lycaron', value: 1340 },
      { label: 'Wool Weavery · Vostrum', value: 446 },
      { label: 'Caravan of dey Adwa', value: 380 },
      { label: 'Smithy · Lycaron', value: 270 },
      { label: 'Taxes · Usek Castle', value: 185 },
    ],
    expenses: [
      { label: 'Party wages', value: 1420 },
      { label: 'Garrison · Lycaron', value: 590 },
      { label: 'Garrison · Usek Castle', value: 140 },
      { label: 'Caravan wages', value: 90 },
    ],
  };

  const FIEFS = [
    { name: 'Lycaron', type: 'Town', loyalty: 44, loyaltyChange: -0.8, security: 52, securityChange: 0.4, prosperity: 4210, prosperityMax: 6000, prosperityChange: 3.1, governor: 'Odval Coalbiter', garrison: 184 },
    { name: 'Usek Castle', type: 'Castle', loyalty: 21, loyaltyChange: -1.9, security: 28, securityChange: -0.5, prosperity: 820, prosperityMax: 1500, prosperityChange: 0.6, governor: null, garrison: 41 },
  ];

  const MEMBERS = [
    { name: 'Adwa', role: 'Clan leader', where: 'Leads Party of Adwa', hp: 82, maxHp: 120 },
    { name: 'Hasra the Swift', role: 'Companion', where: 'Leads Party of Hasra', hp: 100, maxHp: 100 },
    { name: 'Odval Coalbiter', role: 'Companion', where: 'Governor of Lycaron', hp: 100, maxHp: 110 },
    { name: 'Tessa of the Wastes', role: 'Companion', where: 'Incapacitated', hp: 0, maxHp: 100 },
    { name: 'Elys', role: 'Spouse', where: 'In Lycaron', hp: 100, maxHp: 100 },
    { name: 'Ira', role: 'Sister', where: 'In Lycaron', hp: 100, maxHp: 100 },
    { name: 'Lucon', role: 'Son · newborn', where: 'In Lycaron', hp: 100, maxHp: 100 },
  ];

  const SESSIONS = [
    {
      id: 's4', when: 'Thu 3 Dec', time: '19:05 – 21:35', length: '2 h 30 min', range: 'Summer 1 – 20, 1091', days: 19,
      gold: [148200, 171650], troops: [131, 118], renown: [1840.5, 1921.0],
      battles: [
        { result: 'won', kind: 'Field battle', date: 'Summer 5', enemy: 'Sein Buyuruk', own: { leader: 'Party of Adwa', parties: 1, remaining: 119, casualties: 12 }, foe: { leader: 'Sein Buyuruk', parties: 1, remaining: 0, casualties: 84 }, renown: 6.4, influence: 3.1, plunder: 2210 },
        { result: 'won', kind: 'Siege', date: 'Summer 13', enemy: 'Garrison of Usek Castle', own: { leader: 'Army of Garios', parties: 2, remaining: 612, casualties: 188 }, foe: { leader: 'Garrison of Usek Castle', parties: 1, remaining: 0, casualties: 241 }, renown: 18.2, influence: 22.0, plunder: 0 },
        { result: 'lost', kind: 'Field battle', date: 'Summer 19', enemy: 'Monchug', own: { leader: 'Party of Adwa', parties: 1, remaining: 96, casualties: 22 }, foe: { leader: 'Monchug', parties: 2, remaining: 141, casualties: 37 }, renown: 0, influence: 0, plunder: 0 },
      ],
      log: [
        { type: 'trade', text: 'Trade in Vostrum: +9,840 / −3,120', date: 'Summer 2' },
        { type: 'skill', text: 'Adwa: Trade reached 126', date: 'Summer 3' },
        { type: 'family', text: 'Adwa married Elys', date: 'Summer 4' },
        { type: 'battle', text: 'Won against Sein Buyuruk', date: 'Summer 5' },
        { type: 'skill', text: 'Adwa reached level 24', date: 'Summer 5' },
        { type: 'realm', text: 'War with Khuzait Khanate', date: 'Summer 8' },
        { type: 'other', text: 'Tournament in Vostrum won by Garios', date: 'Summer 9' },
        { type: 'other', text: 'Crafted: Two-handed sword', date: 'Summer 11' },
        { type: 'battle', text: 'Won against the garrison of Usek Castle', date: 'Summer 13' },
        { type: 'realm', text: 'Gained: Usek Castle', date: 'Summer 14' },
        { type: 'family', text: 'Lucon was born', date: 'Summer 16' },
        { type: 'other', text: 'Tournament won in Lycaron', date: 'Summer 17' },
        { type: 'skill', text: 'Odval Coalbiter: Steward reached 165', date: 'Summer 18' },
        { type: 'battle', text: 'Lost against Monchug', date: 'Summer 19', bad: true },
      ],
    },
    {
      id: 's3', when: 'Mon 30 Nov', time: '20:10 – 22:23', length: '2 h 13 min', range: 'Spring 12 – Summer 1, 1091', days: 22,
      gold: [121400, 148200], troops: [122, 131], renown: [1790.0, 1840.5],
      battles: [
        { result: 'won', kind: 'Field battle', date: 'Spring 15', enemy: 'Forest Bandits', own: { leader: 'Party of Adwa', parties: 1, remaining: 120, casualties: 2 }, foe: { leader: 'Forest Bandits', parties: 1, remaining: 0, casualties: 26 }, renown: 1.2, influence: 0.4, plunder: 340 },
        { result: 'won', kind: 'Field battle', date: 'Spring 21', enemy: 'Tulak', own: { leader: 'Party of Adwa', parties: 1, remaining: 117, casualties: 9 }, foe: { leader: 'Tulak', parties: 1, remaining: 0, casualties: 63 }, renown: 5.1, influence: 2.4, plunder: 1650 },
        { result: 'lost', kind: 'Field battle', date: 'Summer 1', enemy: 'Monchug', own: { leader: 'Party of Hasra', parties: 1, remaining: 18, casualties: 21 }, foe: { leader: 'Monchug', parties: 1, remaining: 104, casualties: 12 }, renown: 0, influence: 0, plunder: 0 },
      ],
      log: [
        { type: 'trade', text: 'Trade in Lycaron: +4,200 / −1,980', date: 'Spring 13' },
        { type: 'battle', text: 'Won against Forest Bandits', date: 'Spring 15' },
        { type: 'realm', text: 'Joined the army of Garios', date: 'Spring 18' },
        { type: 'battle', text: 'Won against Tulak', date: 'Spring 21' },
        { type: 'skill', text: 'Hasra the Swift: Scouting reached 110', date: 'Spring 24' },
        { type: 'trade', text: 'Trade in Ortysia: +6,900 / −2,600', date: 'Spring 27' },
        { type: 'battle', text: 'Lost against Monchug', date: 'Summer 1', bad: true },
      ],
    },
    {
      id: 's2', when: 'Fri 27 Nov', time: '21:00 – 22:41', length: '1 h 41 min', range: 'Spring 1 – 12, 1091', days: 11,
      gold: [108900, 121400], troops: [104, 122], renown: [1752.0, 1790.0],
      battles: [
        { result: 'won', kind: 'Hideout', date: 'Spring 6', enemy: 'Sea Raiders', own: { leader: 'Party of Adwa', parties: 1, remaining: 9, casualties: 1 }, foe: { leader: 'Sea Raiders', parties: 1, remaining: 0, casualties: 18 }, renown: 3.0, influence: 0, plunder: 980 },
      ],
      log: [
        { type: 'realm', text: 'Recruited 22 troops in Lycaron', date: 'Spring 2' },
        { type: 'battle', text: 'Cleared a Sea Raiders hideout', date: 'Spring 6' },
        { type: 'other', text: 'Smithy opened in Lycaron', date: 'Spring 9' },
      ],
    },
    {
      id: 's1', when: 'Tue 24 Nov', time: '19:30 – 20:22', length: '52 min', range: 'Winter 15, 1090 – Spring 1, 1091', days: 7,
      gold: [96300, 108900], troops: [97, 104], renown: [1705.0, 1752.0],
      battles: [],
      log: [
        { type: 'trade', text: 'Trade in Vostrum: +5,100 / −1,400', date: 'Winter 17' },
        { type: 'skill', text: 'Adwa: Riding reached 188', date: 'Winter 20' },
      ],
    },
  ];

  const LOG_TYPES = {
    battle: { label: 'Battles', icon: 'swords' },
    realm: { label: 'Realm', icon: 'castle' },
    family: { label: 'Family', icon: 'diversity_1' },
    trade: { label: 'Trade', icon: 'storefront' },
    skill: { label: 'Progress', icon: 'trending_up' },
    other: { label: 'Other', icon: 'more_horiz' },
  };

  const NAV = [
    { key: 'now', label: 'Now', icon: 'space_dashboard' },
    { key: 'sessions', label: 'Sessions', icon: 'history' },
    { key: 'realm', label: 'Realm', icon: 'castle', blurb: 'Kingdom, wars, policies and the fiefs of every clan you deal with.' },
    { key: 'family', label: 'Family', icon: 'family_restroom', blurb: 'Every clan member with skills, focus points, spouses and heirs.' },
    { key: 'plans', label: 'Plans', icon: 'flag', blurb: 'Goals you set for the clan, checked against each upload.' },
    { key: 'history', label: 'History', icon: 'auto_stories', blurb: 'The whole campaign on one timeline, session by session.' },
  ];

  /* ------------------------------------------------------------------ helpers */

  const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const fmt = (n) => nf.format(n);
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + nf.format(Math.abs(n));
  const initials = (name) => name.split(' ').filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
  const NUM = { fontVariantNumeric: 'tabular-nums' };

  function Icon({ name, size = 20, filled, sx }) {
    return html`<${Box} component="span" className=${'material-symbols-rounded' + (filled ? ' filled' : '')}
      sx=${{ fontSize: size, width: size, height: size, overflow: 'hidden', flexShrink: 0, ...sx }} aria-hidden="true">${name}<//>`;
  }

  // Preload an image; render it only once it is known to load, so a missing file never shows as broken.
  const imageCache = {};
  // Files that exist in img/, read from the local server's directory listing at start-up.
  // Lets the prototype skip images that have not been delivered yet without a 404 in the console.
  let IMG_FILES = null;
  const known = (src) => !IMG_FILES || !src.startsWith('img/') || IMG_FILES.has(src.slice(4));
  function useImage(src) {
    const [state, setState] = useState(() => (src && imageCache[src]) || 'loading');
    useEffect(() => {
      if (!src) { setState('fail'); return undefined; }
      if (!known(src)) { setState('fail'); return undefined; }
      if (imageCache[src]) { setState(imageCache[src]); return undefined; }
      let alive = true;
      setState('loading');
      const im = new Image();
      im.onload = () => { imageCache[src] = 'ok'; if (alive) setState('ok'); };
      im.onerror = () => { imageCache[src] = 'fail'; if (alive) setState('fail'); };
      im.src = src;
      return () => { alive = false; };
    }, [src]);
    return state;
  }

  // Badge: a css disc in the theme's deep tint, the boar cut round inside it, a ring in primary.
  // Without img/zwijn.png it falls back to the full emblem, cropped round.
  function Logo({ size = 48 }) {
    const boar = useImage('img/zwijn.png');
    const ring = (t) => `0 0 0 2px ${t.palette.background.paper}, 0 0 0 4px ${t.palette.badge.ring}`;
    if (boar === 'ok') {
      return html`<${Box} sx=${{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', flexShrink: 0,
        bgcolor: 'badge.disc', boxShadow: ring, transition: 'box-shadow 200ms, background-color 200ms' }}>
        <img src="img/zwijn.png" alt="BannerSnort" style=${{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />
      <//>`;
    }
    return html`<${Box} sx=${{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', flexShrink: 0,
      bgcolor: 'badge.disc', boxShadow: ring }}>
      ${boar === 'fail' ? html`<img src="../../embleem.png" alt="BannerSnort"
        style=${{ position: 'absolute', width: '110%', height: '110%', left: '-5%', top: '-5%', display: 'block' }} />` : null}
    <//>`;
  }

  function Sparkline({ data, height = 36 }) {
    const theme = useTheme();
    const w = 120;
    const min = Math.min(...data), max = Math.max(...data);
    const span = max - min || 1;
    const pts = data.map((v, i) => [(i / (data.length - 1)) * w, height - 4 - ((v - min) / span) * (height - 8)]);
    const line = pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ');
    const area = `0,${height} ${line} ${w},${height}`;
    const last = pts[pts.length - 1];
    const ch = theme.palette.chart;
    return html`<svg viewBox=${`0 0 ${w} ${height}`} width="100%" height=${height} preserveAspectRatio="none" aria-hidden="true" style=${{ display: 'block', overflow: 'visible' }}>
      <polygon points=${area} fill=${ch.area} />
      <polyline points=${line} fill="none" stroke=${ch.line} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx=${last[0]} cy=${last[1]} r="3" fill=${ch.line} vectorEffect="non-scaling-stroke" />
    </svg>`;
  }

  function Delta({ value, suffix = '' }) {
    const up = value > 0;
    return html`<${Stack} direction="row" alignItems="center" spacing=${0.25}
      sx=${{ color: up ? 'success.main' : 'text.secondary', ...NUM }}>
      <${Icon} name=${up ? 'arrow_upward' : value < 0 ? 'arrow_downward' : 'remove'} size=${16} />
      <${Typography} variant="caption" sx=${{ fontWeight: 500, ...NUM }}>${signed(value)}${suffix}<//>
    <//>`;
  }

  function SectionCard({ title, subheader, action, children, noPad }) {
    return html`<${Card}>
      <${CardHeader} title=${title} subheader=${subheader} action=${action} />
      ${noPad ? children : html`<${CardContent} sx=${{ pt: 1 }}>${children}<//>`}
    <//>`;
  }

  /* ------------------------------------------------------------------ top bar parts */

  const Dot = ({ col, s = 12 }) => html`<${Box} component="span" sx=${{ width: s, height: s, borderRadius: '50%', bgcolor: col, flexShrink: 0, display: 'inline-block', boxShadow: (t) => `inset 0 0 0 1px ${alpha(t.palette.text.primary, 0.15)}` }} />`;

  function CulturePicker({ source, setSource, compact }) {
    const [anchor, setAnchor] = useState(null);
    const label = WORLD.label;
    const unknownOn = source.type === 'unknown';
    return html`<${Fragment}>
      <${Tooltip} title="Culture">
        <${Button} color="inherit" onClick=${(ev) => setAnchor(ev.currentTarget)} aria-label=${'Culture: ' + label}
          sx=${{ px: compact ? 1 : 1.5, minWidth: 0, gap: 1, border: 1, borderColor: 'divider', color: 'text.primary' }}>
          <${Dot} col="primary.main" />
          ${compact ? null : html`<${Box} component="span" sx=${{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>${label}<//>`}
          <${Icon} name="expand_more" size=${18} />
        <//>
      <//>
      <${Menu} anchorEl=${anchor} open=${Boolean(anchor)} onClose=${() => setAnchor(null)}
        anchorOrigin=${{ vertical: 'bottom', horizontal: 'right' }} transformOrigin=${{ vertical: 'top', horizontal: 'right' }}
        slotProps=${{ paper: { sx: { minWidth: 240, mt: 1 } } }}>
        ${KIT_KEYS.map((k) => {
          const x = window.KITS[k];
          const on = source.type === 'culture' && source.key === k;
          return html`<${MenuItem} key=${k} selected=${on}
            onClick=${() => { setSource({ type: 'culture', key: k }); setAnchor(null); }} sx=${{ gap: 1.5 }}>
            <${Box} component="span" sx=${{ display: 'inline-flex', gap: 0.5 }}><${Dot} col=${x.primary} /><${Dot} col=${x.secondary} /><//>
            <${Box} sx=${{ flex: 1, fontFamily: `'${x.font}', ${x.fallback}`, fontWeight: x.fontWeight, letterSpacing: x.caps ? '0.1em' : 'normal', textTransform: x.caps ? 'uppercase' : 'none', fontSize: x.caps ? '0.8125rem' : '0.9375rem' }}>${x.label}<//>
            ${on ? html`<${Icon} name="check" size=${18} sx=${{ color: 'primary.main' }} />` : null}
          <//>`;
        })}
        <${Divider} />
        <${MenuItem} selected=${unknownOn} onClick=${() => { setSource({ type: 'unknown', ...UNKNOWN_EXAMPLE }); setAnchor(null); }} sx=${{ gap: 1.5 }}>
          <${Dot} col=${UNKNOWN_EXAMPLE.seed} />
          <${Box} sx=${{ flex: 1 }}>
            <div>${UNKNOWN_EXAMPLE.label}</div>
            <${Typography} variant="caption" color="text.secondary">Built from the game's colours<//>
          <//>
          ${unknownOn ? html`<${Icon} name="check" size=${18} sx=${{ color: 'primary.main' }} />` : null}
        <//>
      <//>
    <//>`;
  }

  // The culture ornament as a CSS mask, filled with a theme colour. Renders nothing if the file is missing.
  function Ornament({ height = 16, opacity = 0.6, color = 'primary.main', size, sx, tile }) {
    const key = WORLD.ornament || WORLD.key;
    const src = `img/ornament-${key}.png`;
    const ok = useImage(src) === 'ok';
    if (!ok) return null;
    const m = `url(${src})`;
    // The ornaments are seamless 512px tiles; a band shows a slice of the pattern at 4x its height.
    const msize = size || (tile ? '96px 96px' : `${height * 4}px ${height * 4}px`);
    return html`<${Box} aria-hidden="true" sx=${{
      height: tile ? '100%' : height, width: '100%', bgcolor: color, opacity,
      WebkitMaskImage: m, maskImage: m, WebkitMaskSize: msize, maskSize: msize,
      WebkitMaskRepeat: 'repeat', maskRepeat: 'repeat',
      WebkitMaskPosition: 'center', maskPosition: 'center', ...sx }} />`;
  }

  function ModeToggle({ mode, setMode }) {
    const next = mode === 'dark' ? 'light' : 'dark';
    return html`<${Tooltip} title=${'Switch to ' + next + ' mode'}>
      <${IconButton} onClick=${() => setMode(next)} aria-label=${'Switch to ' + next + ' mode'} sx=${{ color: 'text.secondary' }}>
        <${Icon} name=${mode === 'dark' ? 'light_mode' : 'dark_mode'} />
      <//>
    <//>`;
  }

  function TierProgress({ width = 180, dense }) {
    const pct = ((CLAN.renown - CLAN.tierFrom) / (CLAN.tierTo - CLAN.tierFrom)) * 100;
    return html`<${Box} sx=${{ minWidth: width }}>
      <${Stack} direction="row" justifyContent="space-between" alignItems="baseline" sx=${{ mb: 0.75 }}>
        <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>Clan tier ${CLAN.tier}<//>
        <${Typography} variant="caption" color="text.secondary" sx=${NUM}>
          ${fmt(CLAN.renown)} / ${fmt(CLAN.tierTo)}${dense ? '' : ' renown'}
        <//>
      <//>
      <${LinearProgress} variant="determinate" value=${pct} aria-label="Progress to clan tier 5" />
    <//>`;
  }

  /* ------------------------------------------------------------------ Now */

  function KpiCard({ k }) {
    const s = k.series;
    const now = s[s.length - 1];
    const prev = s[s.length - 2];
    return html`<${Card} sx=${{ transition: 'border-color 150ms', '&:hover': { borderColor: 'primary.main' } }}>
      <${CardContent} sx=${{ p: 2 }}>
        <${Stack} direction="row" alignItems="center" sx=${{ color: 'text.secondary', mb: 1, gap: 1 }}>
          <${Icon} name=${k.icon} size=${18} sx=${{ display: { xs: 'none', sm: 'inline-block' } }} />
          <${Typography} variant="body2" sx=${{ fontWeight: 500, flex: 1 }}>${k.label}<//>
          <${Delta} value=${Math.round((now - prev) * 10) / 10} suffix=${k.suffix ? ' pt' : ''} />
        <//>
        <${Typography} variant="h5" sx=${{ ...NUM, fontSize: { xs: '1.375rem', md: '1.5rem' } }}>${fmt(now)}${k.suffix || ''}<//>
        <${Typography} variant="caption" color="text.secondary" component="div" sx=${{ mb: 1.5, minHeight: { xs: 40, sm: 'auto' } }}>${k.sub === 'kingdom' ? WORLD.kingdom : k.sub}<//>
        <${Sparkline} data=${s} />
      <//>
    <//>`;
  }

  function Row({ label, children, last }) {
    return html`<${Stack} direction="row" alignItems="center" justifyContent="space-between"
      sx=${{ py: 1.25, borderBottom: last ? 0 : 1, borderColor: 'divider', gap: 2 }}>
      <${Typography} variant="body2" color="text.secondary">${label}<//>
      <${Box} sx=${{ textAlign: 'right', ...NUM }}>${children}<//>
    <//>`;
  }

  function Limit({ value, max }) {
    return html`<${Stack} direction="row" alignItems="center" spacing=${1.5} justifyContent="flex-end">
      <${LinearProgress} variant="determinate" value=${(value / max) * 100} sx=${{ width: 56 }} />
      <${Typography} variant="body2" sx=${{ ...NUM, minWidth: 36 }}>${value} / ${max}<//>
    <//>`;
  }

  function ClanCard() {
    return html`<${SectionCard} title="Clan" subheader=${WORLD.kingdom + ' · ' + WORLD.label + (WORLD.key === 'unknown' ? '' : ' culture')}>
      <${Row} label="Leader"><${Typography} variant="body2">${CLAN.leader} <${Box} component="span" sx=${{ color: 'text.secondary' }}>· level ${CLAN.level}<//><//><//>
      <${Row} label="Renown"><${Typography} variant="body2" sx=${NUM}>${fmt(CLAN.renown)}<//><//>
      <${Row} label="Influence"><${Typography} variant="body2" sx=${NUM}>${fmt(CLAN.influence)}<//><//>
      <${Row} label="Parties"><${Limit} value=${CLAN.parties} max=${CLAN.partyLimit} /><//>
      <${Row} label="Companions"><${Limit} value=${CLAN.companions} max=${CLAN.companionLimit} /><//>
      <${Row} label="Fiefs"><${Typography} variant="body2">2 <${Box} component="span" sx=${{ color: 'text.secondary' }}>· 1 town, 1 castle<//><//><//>
      <${Row} label="At war with" last><${Typography} variant="body2">${warsFor(WORLD.kingdom).join(', ') || 'No wars'}<//><//>
    <//>`;
  }

  function BarList({ items, max, tone }) {
    return html`<${Stack} spacing=${1.25}>
      ${items.map((it) => html`<${Box} key=${it.label}>
        <${Stack} direction="row" justifyContent="space-between" sx=${{ mb: 0.5 }}>
          <${Typography} variant="body2">${it.label}<//>
          <${Typography} variant="body2" sx=${{ ...NUM, fontWeight: 500 }}>${tone === 'out' ? '−' : '+'}${fmt(it.value)}<//>
        <//>
        <${Box} sx=${{ height: 6, borderRadius: '3px', bgcolor: 'chart.track' }}>
          <${Box} sx=${{ height: 6, borderRadius: '3px', width: (it.value / max) * 100 + '%',
            bgcolor: tone === 'out' ? 'chart.muted' : 'chart.bar' }} />
        <//>
      <//>`)}
    <//>`;
  }

  function FinanceCard() {
    const inc = FINANCE.income.reduce((a, b) => a + b.value, 0);
    const out = FINANCE.expenses.reduce((a, b) => a + b.value, 0);
    const max = Math.max(...FINANCE.income.map((x) => x.value), ...FINANCE.expenses.map((x) => x.value));
    const net = inc - out;
    const head = (label, total, sign) => html`<${Stack} direction="row" justifyContent="space-between" alignItems="baseline" sx=${{ mb: 1.5 }}>
      <${Typography} variant="overline" color="text.secondary">${label}<//>
      <${Typography} variant="subtitle2" sx=${NUM}>${sign}${fmt(total)}<//>
    <//>`;
    return html`<${SectionCard} title="Finance" subheader="Denars per day, estimated by the game"
      action=${html`<${Box} sx=${{ textAlign: 'right', pr: 1, pt: 0.5 }}>
        <${Typography} variant="caption" color="text.secondary" component="div">Net per day<//>
        <${Typography} variant="h6" sx=${{ ...NUM, color: net >= 0 ? 'primary.main' : 'error.main' }}>${signed(net)}<//>
      <//>`}>
      <${Grid} container spacing=${3}>
        <${Grid} item xs=${12} sm=${6} lg=${12}>${head('Income', inc, '+')}<${BarList} items=${FINANCE.income} max=${max} /><//>
        <${Grid} item xs=${12} sm=${6} lg=${12}>${head('Expenses', out, '−')}<${BarList} items=${FINANCE.expenses} max=${max} tone="out" /><//>
      <//>
    <//>`;
  }

  function Metric({ value, max = 100, danger, change, label }) {
    return html`<${Box} sx=${{ minWidth: 96 }}>
      <${Stack} direction="row" justifyContent="space-between" alignItems="baseline" sx=${{ mb: 0.5, gap: 1 }}>
        <${Typography} variant="body2" sx=${{ ...NUM, fontWeight: 500, color: danger ? 'error.main' : 'text.primary' }}>
          ${danger ? html`<${Icon} name="warning" filled size=${14} sx=${{ verticalAlign: '-2px', mr: 0.5 }} />` : null}${label || fmt(value)}
        <//>
        ${change != null ? html`<${Typography} variant="caption" sx=${{ ...NUM, color: change < 0 && danger ? 'error.main' : 'text.secondary' }}>${signed(change)}/d<//>` : null}
      <//>
      <${LinearProgress} variant="determinate" value=${Math.min(100, (value / max) * 100)} color=${danger ? 'error' : 'primary'} />
    <//>`;
  }

  const governorCell = (f) => f.governor
    ? html`<${Typography} variant="body2">${f.governor}<//>`
    : html`<${Chip} size="small" variant="outlined" label="No governor" icon=${html`<${Icon} name="person_off" size=${16} />`} sx=${{ color: 'text.secondary' }} />`;

  function FiefsCard({ mobile }) {
    if (mobile) {
      return html`<${SectionCard} title="Fiefs" subheader="2 holdings" noPad>
        ${FIEFS.map((f, i) => html`<${Box} key=${f.name} sx=${{ px: 2, py: 2, borderTop: 1, borderColor: 'divider' }}>
          <${Stack} direction="row" justifyContent="space-between" alignItems="center" sx=${{ mb: 1.5 }}>
            <${Box}>
              <${Typography} variant="subtitle1" sx=${{ fontWeight: 500, lineHeight: 1.3 }}>${f.name}<//>
              <${Typography} variant="caption" color="text.secondary">${f.type} · garrison ${f.garrison}<//>
            <//>
            ${governorCell(f)}
          <//>
          <${Grid} container spacing=${2}>
            <${Grid} item xs=${4}><${Typography} variant="caption" color="text.secondary">Loyalty<//><${Metric} value=${f.loyalty} danger=${f.loyalty < 25} /><//>
            <${Grid} item xs=${4}><${Typography} variant="caption" color="text.secondary">Security<//><${Metric} value=${f.security} danger=${f.security < 30} /><//>
            <${Grid} item xs=${4}><${Typography} variant="caption" color="text.secondary">Prosperity<//><${Metric} value=${f.prosperity} max=${f.prosperityMax} /><//>
          <//>
        <//>`)}
      <//>`;
    }
    return html`<${SectionCard} title="Fiefs" subheader="Daily change shown next to each value" noPad>
      <${TableContainer}>
        <${Table} size="medium">
          <${TableHead}>
            <${TableRow}>
              <${TableCell}>Name<//>
              <${TableCell}>Type<//>
              <${TableCell} sx=${{ width: 150 }}>Loyalty<//>
              <${TableCell} sx=${{ width: 150 }}>Security<//>
              <${TableCell} sx=${{ width: 160 }}>Prosperity<//>
              <${TableCell}>Governor<//>
            <//>
          <//>
          <${TableBody}>
            ${FIEFS.map((f) => html`<${TableRow} key=${f.name} hover sx=${{ '&:last-child td': { borderBottom: 0 } }}>
              <${TableCell}>
                <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>${f.name}<//>
                <${Typography} variant="caption" color="text.secondary" sx=${NUM}>Garrison ${f.garrison}<//>
              <//>
              <${TableCell}><${Typography} variant="body2" color="text.secondary">${f.type}<//><//>
              <${TableCell}><${Metric} value=${f.loyalty} change=${f.loyaltyChange} danger=${f.loyalty < 25} /><//>
              <${TableCell}><${Metric} value=${f.security} change=${f.securityChange} danger=${f.security < 30} /><//>
              <${TableCell}><${Metric} value=${f.prosperity} max=${f.prosperityMax} change=${f.prosperityChange} /><//>
              <${TableCell}>${governorCell(f)}<//>
            <//>`)}
          <//>
        <//>
      <//>
    <//>`;
  }

  function MembersCard() {
    return html`<${SectionCard} title="Clan members" subheader=${MEMBERS.length + ' people · 4 companions'} noPad>
      <${List} disablePadding>
        ${MEMBERS.map((m) => {
          const pct = Math.round((m.hp / m.maxHp) * 100);
          const down = m.hp === 0;
          return html`<${ListItem} key=${m.name} sx=${{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
            <${ListItemAvatar} sx=${{ minWidth: 52 }}>
              <${Avatar} sx=${{
                width: 36, height: 36, fontSize: '0.875rem', fontWeight: 500,
                bgcolor: (t) => m.role === 'Clan leader' ? t.palette.primary.main : alpha(t.palette.primary.main, 0.16),
                color: (t) => m.role === 'Clan leader' ? t.palette.primary.contrastText : t.palette.primary.main,
              }}>${initials(m.name)}<//>
            <//>
            <${ListItemText}
              primary=${m.name}
              secondary=${html`<${Fragment}><div>${m.role}</div><div>${m.where}</div><//>`}
              primaryTypographyProps=${{ variant: 'body2', fontWeight: 500, noWrap: true }}
              secondaryTypographyProps=${{ variant: 'caption', component: 'div', sx: { color: down ? 'error.main' : 'text.secondary', lineHeight: 1.4 } }} />
            <${Box} sx=${{ width: 88, ml: 2, flexShrink: 0 }}>
              <${Typography} variant="caption" component="div" sx=${{ ...NUM, textAlign: 'right', mb: 0.5, color: down ? 'error.main' : 'text.secondary' }}>${m.hp} / ${m.maxHp}<//>
              <${LinearProgress} variant="determinate" value=${pct} color=${down || pct < 40 ? 'error' : 'primary'} aria-label=${'Health ' + pct + '%'} />
            <//>
          <//>`;
        })}
      <//>
    <//>`;
  }

  // Mood band on Now: the culture scene (dusk in dark mode, day in light) behind a compact header.
  // A veil in the page colour keeps the text side calm.
  function SceneBand({ mobile }) {
    const theme = useTheme();
    const dark = theme.palette.mode === 'dark';
    const key = WORLD.scene || WORLD.key;
    const dusk = useImage(dark ? `img/scene-${key}-dusk.jpg` : null);
    const day = useImage(`img/scene-${key}.jpg`);
    const usingDusk = dark && dusk === 'ok';
    const src = usingDusk ? `img/scene-${key}-dusk.jpg` : day === 'ok' ? `img/scene-${key}.jpg` : null;
    const wide = useMediaQuery(theme.breakpoints.up('lg'));
    const bgc = theme.palette.background.default;
    const p = theme.palette.primary.main;
    // Veil under the text, measured against the lightest pixel in the text zone of every scene:
    // day scenes 0.9 (dark) / 0.88 (light); dusk scenes are dark already, 0.6 wide and 0.7 narrow
    // (lightest case, Empire and Vlandia: secondary text 4.8:1 and 5.3:1).
    const textA = dark ? (usingDusk ? (wide ? 0.6 : 0.7) : 0.9) : 0.88;
    const midA = dark ? (usingDusk ? 0.4 : 0.72) : 0.6, farA = dark ? (usingDusk ? 0.08 : 0.38) : 0.2;
    const veil = !wide
      ? `linear-gradient(90deg, ${alpha(bgc, textA)} 0%, ${alpha(bgc, textA)} 72%, ${alpha(bgc, midA)} 100%)`
      : `linear-gradient(90deg, ${alpha(bgc, textA)} 0%, ${alpha(bgc, textA)} 38%, ${alpha(bgc, midA)} 58%, ${alpha(bgc, farA)} 100%)`;
    const floor = `linear-gradient(0deg, ${alpha(bgc, 0.85)} 0%, ${alpha(bgc, 0)} 45%)`;
    const fallback = `linear-gradient(110deg, ${alpha(p, 0.1)} 0%, ${alpha(p, 0.3)} 100%), ${theme.palette.badge.disc}`;
    const pct = ((CLAN.renown - CLAN.tierFrom) / (CLAN.tierTo - CLAN.tierFrom)) * 100;
    return html`<${Box}>
      <${Box} sx=${{ position: 'relative', overflow: 'hidden', borderRadius: 1, height: { xs: 132, md: 200 },
        border: 1, borderColor: 'divider', background: src ? bgc : fallback }}>
        ${src ? html`<img src=${src} alt="" style=${{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'right center' }} />` : null}
        ${src && WORLD.tintScene ? html`<${Box} sx=${{ position: 'absolute', inset: 0, bgcolor: 'tint', mixBlendMode: 'color', opacity: 0.75 }} />` : null}
        <${Box} sx=${{ position: 'absolute', inset: 0, background: `${floor}, ${veil}` }} />
        <${Stack} direction="row" alignItems="center" spacing=${mobile ? 2 : 3}
          sx=${{ position: 'relative', height: '100%', px: { xs: 2, md: 4 }, maxWidth: { xs: '100%', md: '72%', lg: '52%' } }}>
          <${Logo} size=${mobile ? 56 : 88} />
          <${Box} sx=${{ minWidth: 0 }}>
            <${Typography} variant="overline" color="text.secondary" component="div" sx=${{ lineHeight: 1.4 }} noWrap>${WORLD.label}${WORLD.key === 'unknown' ? '' : ' culture'}<//>
            <${Typography} component="h1" noWrap sx=${displaySx({ fontSize: mobile ? '1.375rem' : '2.125rem', lineHeight: 1.15 })}>${CLAN.name}<//>
            <${Typography} variant="body2" color="text.secondary" noWrap>${WORLD.kingdom} · ${CLAN.leader}, level ${CLAN.level}<//>
            ${mobile ? null : html`<${Stack} direction="row" alignItems="center" spacing=${1.5} sx=${{ mt: 1.5 }}>
              <${Chip} size="small" color="primary" label=${'Clan tier ' + CLAN.tier} />
              <${LinearProgress} variant="determinate" value=${pct} sx=${{ width: 120 }} aria-label="Progress to clan tier 5" />
              <${Typography} variant="caption" color="text.secondary" noWrap sx=${NUM}>${fmt(CLAN.renown)} / ${fmt(CLAN.tierTo)}<//>
            <//>`}
          <//>
        <//>
      <//>
      <${Ornament} height=${16} opacity=${0.6} sx=${{ mt: 1 }} />
    <//>`;
  }

  function NowScreen({ mobile }) {
    return html`<${Stack} spacing=${3}>
      <${SceneBand} mobile=${mobile} />
      <${Stack} spacing=${1}>
        ${ALERTS.map((a) => html`<${Alert} key=${a.title} severity=${a.severity} variant="standard"
          action=${mobile ? null : html`<${Button} color="inherit" size="small">View<//>`}>
          <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>${a.title}<//>
          <${Typography} variant="caption" component="div" sx=${{ opacity: 0.9 }}>${a.text}<//>
        <//>`)}
      <//>

      <${Box}><${Grid} container spacing=${2}>
        ${KPIS.map((k) => html`<${Grid} item xs=${6} sm=${4} xl=${2} key=${k.key}><${KpiCard} k=${k} /><//>`)}
      <//><//>

      <${Box}><${Grid} container spacing=${2}>
        <${Grid} item xs=${12} sm=${6} lg=${3} sx=${{ order: 1 }}><${ClanCard} /><//>
        <${Grid} item xs=${12} lg=${5} sx=${{ order: { xs: 3, lg: 2 } }}><${FinanceCard} /><//>
        <${Grid} item xs=${12} sm=${6} lg=${4} sx=${{ order: { xs: 2, lg: 3 } }}><${MembersCard} /><//>
      <//><//>

      <${FiefsCard} mobile=${mobile} />
    <//>`;
  }

  /* ------------------------------------------------------------------ Sessions */

  function FromTo({ label, icon, from, to }) {
    const d = Math.round((to - from) * 10) / 10;
    return html`<${Paper} variant="outlined" sx=${{ p: 2, height: '100%' }}>
      <${Stack} direction="row" alignItems="center" spacing=${1} sx=${{ color: 'text.secondary', mb: 1 }}>
        <${Icon} name=${icon} size=${18} />
        <${Typography} variant="body2" sx=${{ fontWeight: 500 }}>${label}<//>
      <//>
      <${Stack} direction="row" alignItems="center" spacing=${1} sx=${{ flexWrap: 'wrap', ...NUM }}>
        <${Typography} variant="body1" color="text.secondary" sx=${NUM}>${fmt(from)}<//>
        <${Icon} name="arrow_forward" size=${16} sx=${{ color: 'text.secondary' }} />
        <${Typography} variant="h6" sx=${NUM}>${fmt(to)}<//>
      <//>
      <${Delta} value=${d} />
    <//>`;
  }

  function Side({ title, side, align }) {
    const start = side.remaining + side.casualties;
    return html`<${Box} sx=${{ textAlign: align, minWidth: 0 }}>
      <${Typography} variant="caption" color="text.secondary" component="div">${title}<//>
      <${Typography} variant="body2" noWrap sx=${{ fontWeight: 500 }}>${side.leader}<//>
      <${Typography} variant="caption" color="text.secondary" component="div" sx=${NUM}>
        ${side.parties > 1 ? side.parties + ' parties · ' : ''}${fmt(start)} men
      <//>
    <//>`;
  }

  function BattleCard({ b }) {
    const won = b.result === 'won';
    const ownStart = b.own.remaining + b.own.casualties;
    const foeStart = b.foe.remaining + b.foe.casualties;
    const total = ownStart + foeStart;
    return html`<${Card}>
      <${CardContent}>
        <${Stack} direction="row" justifyContent="space-between" alignItems="center" sx=${{ mb: 1.5 }}>
          <${Chip} size="small" label=${won ? 'Victory' : 'Defeat'} color=${won ? 'primary' : 'error'} variant=${won ? 'filled' : 'outlined'}
            icon=${html`<${Icon} name=${won ? 'military_tech' : 'flag'} size=${16} />`} />
          <${Typography} variant="caption" color="text.secondary">${b.kind} · ${b.date}<//>
        <//>
        <${Typography} variant="subtitle1" sx=${{ fontWeight: 500, mb: 2, lineHeight: 1.3 }}>vs ${b.enemy}<//>
        <${Stack} direction="row" justifyContent="space-between" spacing=${2} sx=${{ mb: 1 }}>
          <${Side} title="Your side" side=${b.own} align="left" />
          <${Side} title="Enemy" side=${b.foe} align="right" />
        <//>
        <${Box} sx=${{ display: 'flex', height: 8, borderRadius: '4px', overflow: 'hidden', mb: 1.5, gap: '2px' }} aria-hidden="true">
          <${Box} sx=${{ width: (ownStart / total) * 100 + '%', bgcolor: 'primary.main' }} />
          <${Box} sx=${{ flex: 1, bgcolor: 'chart.muted' }} />
        <//>
        <${Table} size="small" sx=${{ '& td': { px: 0, py: 0.75 } }}>
          <${TableBody}>
            <${TableRow}>
              <${TableCell}><${Typography} variant="caption" color="text.secondary">Losses<//><//>
              <${TableCell} align="left"><${Typography} variant="body2" sx=${{ ...NUM, fontWeight: 500 }}>${fmt(b.own.casualties)}<//><//>
              <${TableCell} align="right"><${Typography} variant="body2" sx=${{ ...NUM, fontWeight: 500 }}>${fmt(b.foe.casualties)}<//><//>
            <//>
            <${TableRow} sx=${{ '& td': { borderBottom: 0 } }}>
              <${TableCell}><${Typography} variant="caption" color="text.secondary">Remaining<//><//>
              <${TableCell} align="left"><${Typography} variant="body2" sx=${NUM}>${fmt(b.own.remaining)}<//><//>
              <${TableCell} align="right"><${Typography} variant="body2" sx=${NUM}>${fmt(b.foe.remaining)}<//><//>
            <//>
          <//>
        <//>
        <${Divider} sx=${{ my: 1.5 }} />
        <${Typography} variant="caption" color="text.secondary" component="div" sx=${NUM}>
          ${won
            ? `Renown +${fmt(b.renown)} · Influence +${fmt(b.influence)}${b.plunder ? ' · Plunder ' + fmt(b.plunder) : ''}`
            : 'No renown or influence gained'}
        <//>
      <//>
    <//>`;
  }

  function SessionLog({ log }) {
    const [filter, setFilter] = useState('all');
    const counts = log.reduce((a, x) => ((a[x.type] = (a[x.type] || 0) + 1), a), {});
    const shown = filter === 'all' ? log : log.filter((x) => x.type === filter);
    return html`<${Card}>
      <${CardHeader} title="Log" subheader=${log.length + ' events'} />
      <${Box} sx=${{ px: 2, pb: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <${Chip} label=${'All ' + log.length} onClick=${() => setFilter('all')}
          color=${filter === 'all' ? 'primary' : 'default'} variant=${filter === 'all' ? 'filled' : 'outlined'} />
        ${Object.keys(LOG_TYPES).filter((t) => counts[t]).map((t) => html`<${Chip} key=${t}
          label=${LOG_TYPES[t].label + ' ' + counts[t]} onClick=${() => setFilter(t)}
          icon=${html`<${Icon} name=${LOG_TYPES[t].icon} size=${16} />`}
          color=${filter === t ? 'primary' : 'default'} variant=${filter === t ? 'filled' : 'outlined'} />`)}
      <//>
      <${List} disablePadding>
        ${shown.map((x, i) => html`<${ListItem} key=${i} sx=${{ px: 2, py: 1, borderTop: 1, borderColor: 'divider', '&:hover': { bgcolor: 'action.hover' } }}>
          <${ListItemIcon} sx=${{ minWidth: 44 }}>
            <${Avatar} sx=${{ width: 28, height: 28, bgcolor: 'action.selected', color: x.bad ? 'error.main' : 'text.secondary' }}>
              <${Icon} name=${LOG_TYPES[x.type].icon} size=${16} />
            <//>
          <//>
          <${ListItemText} primary=${x.text} primaryTypographyProps=${{ variant: 'body2' }} />
          <${Typography} variant="caption" color="text.secondary" sx=${{ ...NUM, ml: 2, flexShrink: 0 }}>${x.date}<//>
        <//>`)}
      <//>
    <//>`;
  }

  function SessionDetail({ s, onBack }) {
    const won = s.battles.filter((b) => b.result === 'won').length;
    return html`<${Stack} spacing=${2}>
      <${Stack} direction="row" alignItems="center" spacing=${1}>
        ${onBack ? html`<${IconButton} onClick=${onBack} aria-label="Back to sessions" edge="start"><${Icon} name="arrow_back" /><//>` : null}
        <${Box} sx=${{ minWidth: 0 }}>
          <${Typography} variant="h5" sx=${{ fontSize: { xs: '1.25rem', md: '1.5rem' } }}>${s.range}<//>
          <${Typography} variant="body2" color="text.secondary">${s.when} · ${s.time} · ${s.length} · ${s.days} days in game<//>
        <//>
      <//>
      <${Box}><${Grid} container spacing=${2}>
        <${Grid} item xs=${12} sm=${4}><${FromTo} label="Gold" icon="paid" from=${s.gold[0]} to=${s.gold[1]} /><//>
        <${Grid} item xs=${6} sm=${4}><${FromTo} label="Troops" icon="groups" from=${s.troops[0]} to=${s.troops[1]} /><//>
        <${Grid} item xs=${6} sm=${4}><${FromTo} label="Renown" icon="star" from=${s.renown[0]} to=${s.renown[1]} /><//>
      <//><//>
      <${Stack} direction="row" alignItems="baseline" justifyContent="space-between" sx=${{ pt: 1 }}>
        <${Typography} variant="h6">Battles<//>
        <${Typography} variant="body2" color="text.secondary" sx=${NUM}>
          ${s.battles.length ? `${won} won · ${s.battles.length - won} lost` : ''}
        <//>
      <//>
      ${s.battles.length
        ? html`<${Box}><${Grid} container spacing=${2}>
            ${s.battles.map((b, i) => html`<${Grid} item xs=${12} md=${6} xl=${4} key=${i}><${BattleCard} b=${b} /><//>`)}
          <//><//>`
        : html`<${Paper} variant="outlined" sx=${{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
            <${Icon} name="shield" size=${28} />
            <${Typography} variant="body2" sx=${{ mt: 1 }}>No battles this session. A quiet ${s.days} days of trading.<//>
          <//>`}
      <${SessionLog} key=${s.id} log=${s.log} />
    <//>`;
  }

  function SessionList({ selected, onSelect }) {
    return html`<${Card}>
      <${CardHeader} title="Sessions" subheader=${SESSIONS.length + ' uploads this campaign'} />
      <${List} disablePadding sx=${{ px: 1, pb: 1 }}>
        ${SESSIONS.map((s, i) => {
          const dg = s.gold[1] - s.gold[0];
          return html`<${ListItemButton} key=${s.id} selected=${s.id === selected} onClick=${() => onSelect(s.id)}
            sx=${{ borderRadius: 1, mb: 0.5, alignItems: 'flex-start', py: 1.25 }}>
            <${ListItemText}
              primary=${html`<${Stack} direction="row" justifyContent="space-between" spacing=${1}>
                <span>${s.when}${i === 0 ? ' · latest' : ''}</span>
                <${Box} component="span" sx=${{ ...NUM, color: 'text.secondary', fontWeight: 400 }}>${s.length}<//>
              <//>`}
              secondary=${html`<${Fragment}>
                <${Box} component="span" sx=${{ display: 'block' }}>${s.range}<//>
                <${Box} component="span" sx=${{ display: 'block', ...NUM }}>
                  ${s.battles.length ? s.battles.length + (s.battles.length === 1 ? ' battle' : ' battles') : 'No battles'} · gold ${signed(dg)}
                <//>
              <//>`}
              primaryTypographyProps=${{ variant: 'body2', fontWeight: 500, component: 'div' }}
              secondaryTypographyProps=${{ variant: 'caption', component: 'div' }} />
          <//>`;
        })}
      <//>
    <//>`;
  }

  function SessionsScreen({ mobile }) {
    const [sel, setSel] = useState(SESSIONS[0].id);
    const [open, setOpen] = useState(false);
    const s = SESSIONS.find((x) => x.id === sel);
    if (mobile) {
      return open
        ? html`<${SessionDetail} s=${s} onBack=${() => setOpen(false)} />`
        : html`<${SessionList} selected=${sel} onSelect=${(id) => { setSel(id); setOpen(true); window.scrollTo(0, 0); }} />`;
    }
    return html`<${Grid} container spacing=${3} alignItems="flex-start">
      <${Grid} item xs=${12} md=${4} lg=${3.5} sx=${{ position: 'sticky', top: 88 }}>
        <${SessionList} selected=${sel} onSelect=${setSel} />
      <//>
      <${Grid} item xs=${12} md=${8} lg=${8.5}><${SessionDetail} s=${s} /><//>
    <//>`;
  }

  /* ------------------------------------------------------------------ placeholders */

  function EmptyScreen({ item }) {
    return html`<${Box} sx=${{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
      <${Stack} alignItems="center" spacing=${2} sx=${{ maxWidth: 360, width: '100%', textAlign: 'center' }}>
        <${Box} sx=${{ position: 'relative', width: 160, height: 96, display: 'grid', placeItems: 'center' }}>
          <${Box} sx=${{ position: 'absolute', inset: 0 }}><${Ornament} tile opacity=${0.12} size="48px 48px" /><//>
          <${Avatar} sx=${{ width: 72, height: 72, bgcolor: 'background.default', color: 'primary.main', border: 2, borderColor: 'primary.main' }}>
            <${Icon} name=${item.icon} size=${36} />
          <//>
        <//>
        <${Typography} component="h2" sx=${displaySx({ fontSize: '1.375rem' })}>${item.label}<//>
        <${Typography} variant="body2" color="text.secondary">${item.blurb}<//>
        <${Chip} variant="outlined" label="Not in this prototype" />
      <//>
    <//>`;
  }

  /* ------------------------------------------------------------------ shell */

  const DRAWER = 256;

  function NavDrawer({ page, setPage, onSignOut }) {
    return html`<${Drawer} variant="permanent"
      sx=${{ width: DRAWER, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER, boxSizing: 'border-box', borderRight: 1, borderColor: 'divider', bgcolor: 'background.paper', borderRadius: 0 } }}>
      <${Box} sx=${{ position: 'relative' }}>
        <${Box} sx=${{ position: 'absolute', inset: 0, overflow: 'hidden' }}><${Ornament} tile opacity=${0.07} size="64px 64px" /><//>
        <${Stack} direction="row" alignItems="center" spacing=${2} sx=${{ position: 'relative', px: 2.5, py: 3 }}>
          <${Logo} size=${48} />
          <${Box} sx=${{ minWidth: 0 }}>
            <${Typography} noWrap sx=${displaySx({ fontSize: '1.125rem', lineHeight: 1.25 })}>${CLAN.name}<//>
            <${Typography} variant="caption" color="text.secondary" noWrap component="div">${CLAN.leader} · level ${CLAN.level}<//>
          <//>
        <//>
      <//>
      <${Divider} />
      <${List} sx=${{ px: 1.5, py: 1.5 }}>
        ${NAV.map((n) => html`<${ListItemButton} key=${n.key} selected=${page === n.key} onClick=${() => setPage(n.key)} sx=${{ mb: 0.5, py: 1 }}>
          <${ListItemIcon} sx=${{ minWidth: 40 }}><${Icon} name=${n.icon} filled=${page === n.key} /><//>
          <${ListItemText} primary=${n.label} primaryTypographyProps=${{ variant: 'body2', fontWeight: 500 }} />
        <//>`)}
      <//>
      <${Box} sx=${{ mt: 'auto', px: 2.5, py: 2, borderTop: 1, borderColor: 'divider' }}>
        <${Typography} variant="caption" color="text.secondary" component="div">Last upload<//>
        <${Typography} variant="body2" sx=${NUM}>Thu 3 Dec, 21:35<//>
        <${Typography} variant="caption" color="text.secondary" component="div" sx=${NUM}>Day ${CLAN.day} · ${CLAN.date}<//>
        <${Button} onClick=${onSignOut} size="small" color="inherit" startIcon=${html`<${Icon} name="logout" size=${18} />`}
          sx=${{ mt: 1.5, ml: -1, color: 'text.secondary' }}>Sign out<//>
      <//>
    <//>`;
  }

  function TopBar({ mobile, page, mode, setMode, source, setSource }) {
    const title = NAV.find((n) => n.key === page).label;
    const picker = html`<${CulturePicker} source=${source} setSource=${setSource} compact=${mobile} />`;
    if (mobile) {
      // On the phone the clan name lives in the band on Now; the bar carries the page title.
      return html`<${AppBar} position="sticky" elevation=${0} color="inherit"
        sx=${{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', borderRadius: 0 }}>
        <${Toolbar} sx=${{ gap: 1.5, minHeight: 64 }}>
          <${Logo} size=${36} />
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Typography} noWrap sx=${displaySx({ fontSize: '1.25rem', lineHeight: 1.2 })}>${title}<//>
            <${Typography} variant="caption" color="text.secondary" noWrap component="div">${page === 'now' ? WORLD.label : CLAN.name} · ${CLAN.date}<//>
          <//>
          ${picker}
          <${ModeToggle} mode=${mode} setMode=${setMode} />
        <//>
        <${Box} sx=${{ px: 2, pb: 1.5 }}><${TierProgress} dense /><//>
      <//>`;
    }
    return html`<${AppBar} position="sticky" elevation=${0} color="inherit"
      sx=${{ bgcolor: (t) => alpha(t.palette.background.default, 0.9), backdropFilter: 'blur(8px)', borderBottom: 1, borderColor: 'divider', borderRadius: 0 }}>
      <${Toolbar} sx=${{ gap: 3, minHeight: 72, px: { md: 3 } }}>
        <${Box} sx=${{ flex: 1, minWidth: 0 }}>
          <${Typography} component="h1" noWrap sx=${displaySx({ fontSize: '1.375rem', lineHeight: 1.2 })}>${title}<//>
          <${Typography} variant="caption" color="text.secondary" noWrap component="div">
            ${CLAN.name} · ${WORLD.kingdom} · Day ${CLAN.day}, ${CLAN.date}
          <//>
        <//>
        <${TierProgress} width=${220} />
        <${Divider} orientation="vertical" flexItem sx=${{ my: 2 }} />
        <${Stack} direction="row" alignItems="center" spacing=${1}>
          ${picker}
          <${ModeToggle} mode=${mode} setMode=${setMode} />
        <//>
      <//>
    <//>`;
  }

  const PRIMARY_TABS = ['now', 'sessions', 'realm', 'family'];
  const MORE_TABS = ['plans', 'history'];

  function PhoneNav({ page, go, onSignOut }) {
    const [anchor, setAnchor] = useState(null);
    const inMore = MORE_TABS.includes(page);
    const label = { '& .MuiBottomNavigationAction-label': { fontSize: '0.75rem', mt: 0.5 }, '& .MuiBottomNavigationAction-label.Mui-selected': { fontSize: '0.75rem', fontWeight: 500 } };
    return html`<${Paper} elevation=${0} sx=${{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1100, borderTop: 1, borderColor: 'divider', borderRadius: 0 }}>
      <${BottomNavigation} showLabels value=${inMore ? 'more' : page} sx=${{ height: 64, bgcolor: 'background.paper' }}
        onChange=${(ev, v) => { if (v === 'more') setAnchor(ev.currentTarget); else go(v); }}>
        ${PRIMARY_TABS.map((k) => { const n = NAV.find((x) => x.key === k);
          return html`<${BottomNavigationAction} key=${k} value=${k} label=${n.label} sx=${{ minWidth: 0, px: 0, ...label }}
            icon=${html`<${Icon} name=${n.icon} size=${22} filled=${page === k} />`} />`; })}
        <${BottomNavigationAction} value="more" label="More" sx=${{ minWidth: 0, px: 0, ...label }} aria-haspopup="menu"
          icon=${html`<${Icon} name="more_horiz" size=${22} />`} />
      <//>
      <${Menu} anchorEl=${anchor} open=${Boolean(anchor)} onClose=${() => setAnchor(null)}
        anchorOrigin=${{ vertical: 'top', horizontal: 'right' }} transformOrigin=${{ vertical: 'bottom', horizontal: 'right' }}
        slotProps=${{ paper: { sx: { minWidth: 200, mb: 1 } } }}>
        ${MORE_TABS.map((k) => { const n = NAV.find((x) => x.key === k);
          return html`<${MenuItem} key=${k} selected=${page === k} onClick=${() => { setAnchor(null); go(k); }} sx=${{ gap: 1.5, py: 1.25 }}>
            <${Icon} name=${n.icon} filled=${page === k} sx=${{ color: page === k ? 'primary.main' : 'text.secondary' }} />${n.label}
          <//>`; })}
        <${Divider} />
        <${MenuItem} onClick=${() => { setAnchor(null); onSignOut(); }} sx=${{ gap: 1.5, py: 1.25 }}>
          <${Icon} name="logout" sx=${{ color: 'text.secondary' }} />Sign out
        <//>
      <//>
    <//>`;
  }

  /* ------------------------------------------------------------------ login (always the generic look) */

  function Emblem({ size = 72 }) {
    return html`<${Box} sx=${{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', position: 'relative', flexShrink: 0,
      boxShadow: (t) => `0 0 0 2px ${t.palette.background.paper}, 0 0 0 4px ${t.palette.primary.main}` }}>
      <img src="../../embleem.png" alt="BannerSnort" style=${{ position: 'absolute', width: '110%', height: '110%', left: '-5%', top: '-5%', display: 'block' }} />
    <//>`;
  }

  function LoginScreen({ onSignIn }) {
    const theme = useTheme();
    const home = useImage('img/home.jpg');
    const bgc = theme.palette.background.default;
    const p = theme.palette.primary.main;
    const fallback = `radial-gradient(120% 90% at 85% 30%, ${alpha(p, 0.28)} 0%, ${alpha(p, 0)} 60%), linear-gradient(160deg, ${theme.palette.badge.disc} 0%, ${bgc} 70%)`;
    return html`<${Box} sx=${{ position: 'relative', minHeight: '100vh', overflow: 'hidden', bgcolor: 'background.default', background: home === 'ok' ? undefined : fallback }}>
      ${home === 'ok' ? html`<img src="img/home.jpg" alt="" style=${{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center right' }} />` : null}
      <${Box} sx=${{ position: 'absolute', inset: 0, background: {
        xs: `linear-gradient(180deg, ${alpha(bgc, 0.55)} 0%, ${alpha(bgc, 0.92)} 55%)`,
        md: `linear-gradient(90deg, ${alpha(bgc, 0.94)} 0%, ${alpha(bgc, 0.85)} 36%, ${alpha(bgc, 0.25)} 70%, ${alpha(bgc, 0.1)} 100%)` } }} />
      <${Box} sx=${{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: { xs: 'center', md: 'flex-start' }, px: { xs: 2, md: '8vw' }, py: 4 }}>
        <${Paper} component="form" onSubmit=${(ev) => { ev.preventDefault(); onSignIn(); }}
          sx=${{ width: '100%', maxWidth: 400, p: { xs: 3, md: 4 }, border: 1, borderColor: 'divider', bgcolor: (t) => alpha(t.palette.background.paper, 0.94) }}>
          <${Stack} alignItems="center" spacing=${1.5} sx=${{ mb: 3, textAlign: 'center' }}>
            <${Emblem} size=${88} />
            <${Typography} component="h1" sx=${displaySx({ fontSize: '2rem', lineHeight: 1.1, mt: 1 })}>BannerSnort<//>
            <${Typography} variant="body2" color="text.secondary">Your clan, tracked while you play.<//>
          <//>
          <${Stack} spacing=${2}>
            <${TextField} label="Page code" name="page" autoComplete="off" fullWidth />
            <${TextField} label="Password" name="password" type="password" autoComplete="off" fullWidth />
            <${Button} type="submit" variant="contained" size="large" disableElevation fullWidth sx=${{ py: 1.25 }}>Sign in<//>
          <//>
        <//>
      <//>
    <//>`;
  }

  /* ------------------------------------------------------------------ app */

  function initialState() {
    const q = new URLSearchParams(window.location.search);
    const pick = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);
    const seed = window.normHex(q.get('seed'));
    const seed2 = window.normHex(q.get('seed2'));
    const source = seed
      ? { type: 'unknown', seed, seed2, label: 'Unknown culture (mod)' }
      : { type: 'culture', key: pick(q.get('culture'), KIT_KEYS, 'aserai') };
    return {
      source,
      mode: pick(q.get('mode'), ['dark', 'light'], 'dark'),
      page: pick(q.get('view'), [...NAV.map((n) => n.key), 'login'], 'now'),
    };
  }

  function App() {
    const init = useMemo(initialState, []);
    const [mode, setMode] = useState(init.mode);
    const [source, setSource] = useState(init.source);
    const [page, setPage] = useState(init.page);

    const kit = kitFor(source);
    WORLD = kit;
    const theme = useMemo(() => window.buildTheme(kit, mode), [kit, mode]);
    const loginTheme = useMemo(() => window.buildTheme(window.KITS.generic, 'dark'), []);
    const mobile = useMediaQuery(theme.breakpoints.down('md'), { noSsr: true });
    const go = (p) => { setPage(p); window.scrollTo(0, 0); };
    const signOut = () => go('login');

    if (page === 'login') {
      WORLD = window.KITS.generic;
      return html`<${ThemeProvider} theme=${loginTheme}><${CssBaseline} /><${LoginScreen} onSignIn=${() => go('now')} /><//>`;
    }

    const item = NAV.find((n) => n.key === page);
    let body;
    if (page === 'now') body = html`<${NowScreen} mobile=${mobile} />`;
    else if (page === 'sessions') body = html`<${SessionsScreen} mobile=${mobile} />`;
    else body = html`<${EmptyScreen} item=${item} />`;

    return html`<${ThemeProvider} theme=${theme}>
      <${CssBaseline} />
      <${Box} sx=${{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
        ${mobile ? null : html`<${NavDrawer} page=${page} setPage=${go} onSignOut=${signOut} />`}
        <${Box} sx=${{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <${TopBar} mobile=${mobile} page=${page} mode=${mode} setMode=${setMode} source=${source} setSource=${setSource} />
          <${Box} component="main" sx=${{ p: { xs: 2, md: 3 }, pb: { xs: 11, md: 4 }, maxWidth: 1440, width: '100%', mx: 'auto' }}>
            ${body}
          <//>
        <//>
      <//>
      ${mobile ? html`<${PhoneNav} page=${page} go=${go} onSignOut=${signOut} />` : null}
    <//>`;
  }

  async function start() {
    if (start.done) return;
    start.done = true;
    try {
      const res = await fetch('img/', { cache: 'no-store' });
      if (res.ok) {
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        IMG_FILES = new Set([...doc.querySelectorAll('a[href]')].map((a) => decodeURIComponent(a.getAttribute('href'))));
      }
    } catch (err) { IMG_FILES = null; }
    ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
  }
  if (window.__mcuDone) start();
  else {
    window.addEventListener('mcu-ready', start);
    setTimeout(start, 4000); // never wait forever on the CDN
  }
})();
