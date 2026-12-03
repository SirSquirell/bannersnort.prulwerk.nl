/* BannerSnort prototype: "Clan card". Throwaway, not the real site. */
(function () {
  'use strict';

  const { useState, useMemo } = React;
  const M = MaterialUI;
  const {
    createTheme, ThemeProvider, hexToRgb, hslToRgb, decomposeColor, CssBaseline, alpha, darken, getContrastRatio, useMediaQuery,
    Box, Container, Typography, Tabs, Tab, Paper, Card, CardContent, CardActionArea, Avatar,
    Alert, AlertTitle, CircularProgress, LinearProgress, Select, MenuItem, IconButton, Tooltip,
    Chip, Divider, Stack, Grid, ListSubheader,
  } = M;
  const html = htm.bind(React.createElement);

  /* ---------- cultures ---------- */

  const CULTURES = {
    generic:  { label: 'BannerSnort', primary: '#D9AE45', secondary: '#8E2A2E', culture: 'Calradian', kingdom: 'Southern Empire' },
    aserai:   { label: 'Aserai',      primary: '#E39A3B', secondary: '#B4532A', culture: 'Aserai',    kingdom: 'Aserai Sultanate' },
    battania: { label: 'Battania',    primary: '#6DB56B', secondary: '#2F6B45', culture: 'Battanian', kingdom: 'Battania' },
    empire:   { label: 'Empire',      primary: '#A982E0', secondary: '#6A3FA0', culture: 'Imperial',  kingdom: 'Southern Empire' },
    khuzait:  { label: 'Khuzait',     primary: '#45BFB0', secondary: '#1F7A78', culture: 'Khuzait',   kingdom: 'Khuzait Khanate' },
    sturgia:  { label: 'Sturgia',     primary: '#6AA6EA', secondary: '#2B5FA6', culture: 'Sturgian',  kingdom: 'Sturgia' },
    vlandia:  { label: 'Vlandia',     primary: '#F0C23A', secondary: '#B8232F', culture: 'Vlandian',  kingdom: 'Kingdom of Vlandia' },
  };

  // Darken a colour until it reaches the wanted contrast against another colour.
  function darkenUntil(color, against, ratio) {
    for (let a = 0; a <= 0.95; a += 0.01) {
      const c = darken(color, a);
      if (getContrastRatio(c, against) >= ratio) return c;
    }
    return darken(color, 0.95);
  }

  // Same hue, a bit more saturation, lightness lowered until white text holds the ratio.
  // Keeps orange and gold from turning into muddy brown the way a plain darken() does.
  function richUntil(color, ratio) {
    const [r, g, b] = decomposeColor(hexToRgb(color)).values.map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
    let h = 0, s = 0;
    if (d) {
      s = d / (1 - Math.abs(2 * l - 1));
      h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    const sat = Math.min(0.85, s + 0.15);
    for (let L = l; L > 0.05; L -= 0.005) {
      const c = hslToRgb(`hsl(${h.toFixed(1)}, ${(sat * 100).toFixed(1)}%, ${(L * 100).toFixed(1)}%)`);
      if (getContrastRatio(c, '#ffffff') >= ratio) return c;
    }
    return darken(color, 0.8);
  }

  function buildTheme(key, mode) {
    const c = CULTURES[key];
    const dark = mode === 'dark';
    const paperDark = '#1d1c1b';
    const paperLight = '#ffffff';
    // In light mode the brand colour must hold 4.5:1 as text on white paper.
    const primary = dark ? c.primary : darkenUntil(c.primary, paperLight, 5);
    // Header: lightest stop keeps white text (also at 85% opacity) above 4.5:1.
    const headFrom = richUntil(c.primary, 5.6);
    const headTo = darken(c.secondary, 0.62);
    const headMid = darken(headFrom, 0.45);
    const theme = createTheme({
      palette: {
        mode,
        contrastThreshold: 4.5,
        primary: { main: primary },
        secondary: { main: c.secondary, contrastText: getContrastRatio(c.secondary, '#fff') >= 4.5 ? '#fff' : 'rgba(0,0,0,0.87)' },
        background: dark ? { default: '#131211', paper: paperDark } : { default: '#f5f4f2', paper: paperLight },
        divider: dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)',
        header: {
          from: headFrom,
          mid: headMid,
          to: headTo,
          glow: alpha(c.secondary, 0.35),
          ring: c.primary,
          text: '#ffffff',
          textMuted: 'rgba(255,255,255,0.9)',
          tile: 'rgba(0,0,0,0.24)',
          tileBorder: 'rgba(255,255,255,0.12)',
          track: 'rgba(255,255,255,0.22)',
        },
      },
      shape: { borderRadius: 12 },
      typography: {
        fontFamily: 'Roboto, system-ui, sans-serif',
        h3: { fontWeight: 700, letterSpacing: '-0.5px' },
        h4: { fontWeight: 700 },
        h6: { fontWeight: 500 },
        overline: { fontWeight: 500, letterSpacing: '1px' },
        button: { textTransform: 'none', fontWeight: 500 },
      },
      components: {
        MuiCard: { defaultProps: { variant: 'outlined' }, styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
        MuiTab: { styleOverrides: { root: { minHeight: 56, fontSize: '0.95rem' } } },
        MuiAlert: { styleOverrides: { root: { alignItems: 'flex-start' } } },
        MuiCssBaseline: { styleOverrides: { '.num': { fontVariantNumeric: 'tabular-nums' } } },
      },
    });
    return theme;
  }

  /* ---------- data (from demo.json, trimmed) ---------- */

  const DATA = {
    clan: { name: 'dey Adwa', leader: 'Adwa', tier: 4, renown: 1240, nextTier: 1800 },
    date: 'Summer 20, 1091',
    day: 631,
    stats: { gold: 171650, influence: 455, troops: 118, troopLimit: 142, fiefs: 2 },
    goldSeries: [150250, 152300, 154350, 152800, 154850, 156900, 158950, 157400, 155250, 161500, 163550, 162000, 164050, 166100, 168150, 166600, 168650, 170700, 171650],
    alerts: [
      { severity: 'error', icon: 'sentiment_extremely_dissatisfied', title: 'Loyalty in Usek Castle is 21', text: 'Falling 1.9 a day. Below 25 the castle can rebel.' },
      { severity: 'warning', icon: 'nutrition', title: 'Your party has food for 6 days', text: '38 food left, using 6.2 a day. Buy grain in Lycaron.' },
      { severity: 'info', icon: 'person_off', title: 'Usek Castle has no governor', text: 'A governor adds loyalty and security every day.' },
    ],
    party: {
      name: 'Party of Adwa', where: 'Lycaron', troops: 118, healthy: 104, wounded: 14, limit: 142,
      prisoners: 9, morale: 61.5, food: 38, foodChange: -6.2, foodDays: 6, wage: 1420, speed: 5.1,
    },
    people: [
      { id: 'adwa', name: 'Adwa', role: 'Clan leader', age: 31, level: 24, skill: 'One Handed', value: 212, kind: 'family', hp: 82, maxHp: 120, where: 'Leading Party of Adwa' },
      { id: 'ira', name: 'Ira', role: 'Spouse', age: 29, level: 12, skill: 'Charm', value: 90, kind: 'family', hp: 100, maxHp: 100, where: 'In Lycaron' },
      { id: 'elys', name: 'Elys', role: 'Sister', age: 26, level: 9, skill: 'Charm', value: 72, kind: 'family', hp: 100, maxHp: 100, where: 'In Lycaron' },
      { id: 'lucon', name: 'Lucon', role: 'Son', age: 0, level: 0, skill: null, value: null, kind: 'family', hp: 100, maxHp: 100, where: 'In Lycaron' },
      { id: 'hasra', name: 'Hasra the Swift', role: 'Party leader', age: 28, level: 17, skill: 'Scouting', value: 140, kind: 'companion', hp: 100, maxHp: 100, where: 'Leading Party of Hasra' },
      { id: 'odval', name: 'Odval Coalbiter', role: 'Governor of Lycaron', age: 44, level: 19, skill: 'Steward', value: 165, kind: 'companion', hp: 100, maxHp: 110, where: 'In Lycaron' },
      { id: 'tessa', name: 'Tessa of the Wastes', role: 'Surgeon', age: 25, level: 14, skill: 'Medicine', value: 110, kind: 'companion', hp: 0, maxHp: 100, where: 'Held by Monchug', prisoner: true },
    ],
    parents: [
      { id: 'arenicos', name: 'Arenicos', role: 'Father', age: 61, deceased: true, note: 'Died 1084' },
      { id: 'phaedra', name: 'Phaedra', role: 'Mother', age: 57, level: 11, skill: 'Steward', value: 84, where: 'In Lycaron' },
    ],
    fiefs: [
      { name: 'Lycaron', type: 'town', loyalty: 44, loyaltyChange: -0.8, security: 52, securityChange: 0.4, prosperity: 4210, prosperityChange: 3.1, governor: 'Odval Coalbiter', garrison: 184, militia: 310, food: 62, building: 'Fairgrounds', villages: ['Canoros'] },
      { name: 'Usek Castle', type: 'castle', loyalty: 21, loyaltyChange: -1.9, security: 28, securityChange: -0.5, prosperity: 820, prosperityChange: 0.6, governor: null, garrison: 41, militia: 64, food: 140, building: null, villages: [] },
    ],
    finance: {
      income: [
        { label: 'Lycaron taxes', icon: 'location_city', value: 1240 },
        { label: 'Usek Castle taxes', icon: 'fort', value: 210 },
        { label: 'Wool Weavery, Vostrum', icon: 'factory', value: 310 },
        { label: 'Smithy, Lycaron', icon: 'factory', value: 190 },
        { label: 'Caravan to Ortysia', icon: 'local_shipping', value: 260 },
      ],
      expenses: [
        { label: 'Party wages', icon: 'groups', value: -1420 },
        { label: 'Garrison wages', icon: 'shield', value: -312 },
      ],
    },
  };

  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  const signed = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const initials = (name) => name.split(' ').filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');

  /* ---------- small building blocks ---------- */

  const Icon = ({ name, size = 24, filled, sx, className }) => html`
    <${Box} component="span" className=${'material-symbols-rounded' + (filled ? ' filled' : '') + (className ? ' ' + className : '')}
      aria-hidden="true" sx=${{ fontSize: size, ...sx }}>${name}<//>`;

  const Num = ({ children, sx, ...rest }) => html`
    <${Typography} className="num" ...${rest} sx=${{ fontVariantNumeric: 'tabular-nums', ...sx }}>${children}<//>`;

  function SectionTitle({ icon, title, action }) {
    return html`
      <${Stack} direction="row" alignItems="center" spacing=${1} sx=${{ mb: 2 }}>
        <${Icon} name=${icon} size=${22} sx=${{ color: 'primary.main' }} />
        <${Typography} variant="h6" component="h2" sx=${{ flex: 1 }}>${title}<//>
        ${action}
      <//>`;
  }

  function Ring({ value, size = 88, color = 'primary', label, sub }) {
    return html`
      <${Stack} alignItems="center" spacing=${1} sx=${{ minWidth: 0 }}>
        <${Box} sx=${{ position: 'relative', display: 'inline-flex' }}>
          <${CircularProgress} variant="determinate" value=${100} size=${size} thickness=${4}
            sx=${{ color: 'action.selected', position: 'absolute' }} />
          <${CircularProgress} variant="determinate" value=${Math.max(2, Math.min(100, value))} size=${size} thickness=${4}
            color=${color} sx=${{ '& circle': { strokeLinecap: 'round' } }} />
          <${Box} sx=${{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
            <${Num} variant="h6" component="span" sx=${{ lineHeight: 1.1 }}>${sub}<//>
          <//>
        <//>
        <${Typography} variant="body2" color="text.secondary">${label}<//>
      <//>`;
  }

  function Sparkline({ values, height = 48 }) {
    const w = 240;
    const min = Math.min(...values), max = Math.max(...values);
    const pts = values.map((v, i) => [i * (w / (values.length - 1)), height - 4 - ((v - min) / (max - min || 1)) * (height - 8)]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = line + ` L${w} ${height} L0 ${height} Z`;
    const last = pts[pts.length - 1];
    return html`
      <${Box} component="svg" viewBox=${`0 0 ${w} ${height}`} preserveAspectRatio="none"
        sx=${{ width: '100%', height, display: 'block', overflow: 'visible' }} role="img" aria-label="Gold over the last 18 days">
        <${Box} component="path" d=${area} sx=${{ fill: (t) => alpha(t.palette.primary.main, 0.14) }} />
        <${Box} component="path" d=${line} sx=${{ fill: 'none', stroke: (t) => t.palette.primary.main, strokeWidth: 2, vectorEffect: 'non-scaling-stroke' }} />
        <${Box} component="circle" cx=${last[0]} cy=${last[1]} r="3.5" sx=${{ fill: (t) => t.palette.primary.main }} />
      <//>`;
  }

  /* ---------- header ---------- */

  function Logo({ size }) {
    return html`
      <${Box} sx=${{
        width: size, height: size, flexShrink: 0, borderRadius: '50%', p: size > 90 ? '5px' : '3px',
        bgcolor: 'header.ring', boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
      }}>
        <${Box} sx=${{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', position: 'relative', bgcolor: 'common.black' }}>
          <${Box} component="img" src="../../embleem.png" alt="BannerSnort emblem: a boar with a moustache"
            sx=${{ position: 'absolute', width: '110%', height: '110%', left: '-5%', top: '-5%', display: 'block' }} />
        <//>
      <//>`;
  }

  function CulturePicker({ value, onChange }) {
    return html`
      <${Select} size="small" value=${value} onChange=${(e) => onChange(e.target.value)}
        inputProps=${{ 'aria-label': 'Culture theme' }}
        renderValue=${(v) => html`
          <${Stack} direction="row" spacing=${1} alignItems="center">
            <${Box} sx=${{ width: 12, height: 12, borderRadius: '50%', bgcolor: 'header.ring', boxShadow: '0 0 0 2px rgba(255,255,255,0.6)' }} />
            <span>${CULTURES[v].label}</span>
          <//>`}
        sx=${{
          color: 'header.text', minWidth: { xs: 132, sm: 160 }, bgcolor: 'header.tile', borderRadius: 999,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: 'header.tileBorder' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'header.textMuted' },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: 'header.text' },
          '& .MuiSvgIcon-root': { color: 'header.text' },
        }}>
        ${Object.keys(CULTURES).map((k) => html`
          <${MenuItem} key=${k} value=${k}>
            <${Stack} direction="row" spacing=${1.5} alignItems="center">
              <${Box} sx=${{ width: 14, height: 14, borderRadius: '50%', bgcolor: CULTURES[k].primary, boxShadow: (t) => `inset 0 0 0 3px ${CULTURES[k].secondary}` }} />
              <span>${CULTURES[k].label}</span>
            <//>
          <//>`)}
      <//>`;
  }

  function HeaderStat({ icon, label, value, sub }) {
    return html`
      <${Box} sx=${{
        bgcolor: 'header.tile', border: 1, borderColor: 'header.tileBorder', borderRadius: 2,
        px: { xs: 1.5, md: 2 }, py: { xs: 1, md: 1.5 }, minWidth: 0,
      }}>
        <${Stack} direction="row" spacing=${0.75} alignItems="center" sx=${{ color: 'header.textMuted' }}>
          <${Icon} name=${icon} size=${18} />
          <${Typography} variant="overline" sx=${{ lineHeight: 1.6 }}>${label}<//>
        <//>
        <${Stack} direction="row" alignItems="baseline" spacing=${0.75} sx=${{ minWidth: 0 }}>
          <${Num} sx=${{ fontSize: { xs: '1.375rem', md: '2rem' }, fontWeight: 700, lineHeight: 1.15, color: 'header.text' }}>${value}<//>
          ${sub && html`<${Num} variant="body2" sx=${{ color: 'header.textMuted', whiteSpace: 'nowrap' }}>${sub}<//>`}
        <//>
      <//>`;
  }

  function TierRing({ compact }) {
    const { tier, renown, nextTier } = DATA.clan;
    const pct = (renown / nextTier) * 100;
    const size = compact ? 56 : 76;
    return html`
      <${Stack} direction="row" spacing=${1.5} alignItems="center">
        <${Box} sx=${{ position: 'relative', display: 'inline-flex' }}>
          <${CircularProgress} variant="determinate" value=${100} size=${size} thickness=${4}
            sx=${{ color: 'header.track', position: 'absolute' }} />
          <${CircularProgress} variant="determinate" value=${pct} size=${size} thickness=${4}
            sx=${{ color: 'header.ring', '& circle': { strokeLinecap: 'round' } }} />
          <${Box} sx=${{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <${Typography} sx=${{ fontSize: '0.625rem', letterSpacing: '1px', color: 'header.textMuted', lineHeight: 1, textTransform: 'uppercase' }}>Tier<//>
            <${Num} sx=${{ fontSize: compact ? '1.25rem' : '1.75rem', fontWeight: 700, lineHeight: 1, color: 'header.text' }}>${tier}<//>
          <//>
        <//>
        <${Box}>
          <${Num} variant="body2" sx=${{ color: 'header.text', fontWeight: 500 }}>Renown ${fmt(renown)} / ${fmt(nextTier)}<//>
          <${Num} variant="caption" sx=${{ color: 'header.textMuted' }}>${fmt(nextTier - renown)} to tier ${tier + 1}<//>
        <//>
      <//>`;
  }

  function Header({ culture, setCulture, mode, setMode, phone }) {
    const c = CULTURES[culture];
    const s = DATA.stats;
    return html`
      <${Box} component="header" sx=${{
        color: 'header.text',
        background: (t) => `radial-gradient(120% 140% at 100% 100%, ${t.palette.header.glow} 0%, transparent 55%), linear-gradient(135deg, ${t.palette.header.from} 0%, ${t.palette.header.mid} 55%, ${t.palette.header.to} 100%)`,
        transition: 'background 300ms ease',
      }}>
        <${Container} maxWidth="lg" sx=${{ pt: { xs: 1.5, md: 2 }, pb: { xs: 2, md: 4 } }}>
          <${Stack} direction="row" alignItems="center" spacing=${1} sx=${{ mb: { xs: 1.5, md: 3 } }}>
            <${Typography} variant="subtitle2" sx=${{ flex: 1, fontWeight: 700, letterSpacing: '0.5px', color: 'header.textMuted' }}>BannerSnort<//>
            <${CulturePicker} value=${culture} onChange=${setCulture} />
            <${Tooltip} title=${mode === 'dark' ? 'Switch to light' : 'Switch to dark'}>
              <${IconButton} onClick=${() => setMode(mode === 'dark' ? 'light' : 'dark')}
                aria-label="Toggle light or dark" sx=${{ color: 'header.text', bgcolor: 'header.tile', '&:hover': { bgcolor: 'header.tileBorder' } }}>
                <${Icon} name=${mode === 'dark' ? 'light_mode' : 'dark_mode'} size=${20} />
              <//>
            <//>
          <//>

          <${Stack} direction="row" spacing=${{ xs: 2, md: 3 }} alignItems="center">
            <${Logo} size=${phone ? 64 : 128} />
            <${Box} sx=${{ flex: 1, minWidth: 0 }}>
              <${Typography} variant=${phone ? 'h4' : 'h3'} component="h1" sx=${{ color: 'header.text', lineHeight: 1.1 }}>${DATA.clan.name}<//>
              <${Stack} direction="row" useFlexGap flexWrap="wrap" columnGap=${1.5} rowGap=${0.25} sx=${{ mt: { xs: 0.5, md: 1 }, color: 'header.textMuted', '& .MuiTypography-root': { fontSize: { xs: '0.8125rem', md: '0.875rem' } } }}>
                <${Stack} direction="row" spacing=${0.5} alignItems="center"><${Icon} name="public" size=${18} /><${Typography} variant="body2">${c.culture} culture<//><//>
                <${Stack} direction="row" spacing=${0.5} alignItems="center"><${Icon} name="flag" size=${18} /><${Typography} variant="body2">${c.kingdom}<//><//>
                <${Stack} direction="row" spacing=${0.5} alignItems="center"><${Icon} name="person" size=${18} /><${Typography} variant="body2">Led by ${DATA.clan.leader}<//><//>
              <//>
            <//>
            ${!phone && html`<${TierRing} />`}
          <//>
          ${phone && html`<${Box} sx=${{ mt: 1.5 }}><${TierRing} compact /><//>`}

          <${Box} sx=${{ mt: { xs: 1.5, md: 3 }, display: 'grid', gap: { xs: 1, md: 2 }, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            <${HeaderStat} icon="paid" label="Gold" value=${fmt(s.gold)} />
            <${HeaderStat} icon="account_balance" label="Influence" value=${fmt(s.influence)} />
            <${HeaderStat} icon="groups" label="Troops" value=${fmt(s.troops)} sub=${'/ ' + s.troopLimit} />
            <${HeaderStat} icon="castle" label="Fiefs" value=${s.fiefs} sub="1 town, 1 castle" />
          <//>
        <//>
      <//>`;
  }

  /* ---------- tabs ---------- */

  const TABS = [
    { key: 'now', label: 'Now', icon: 'today' },
    { key: 'sessions', label: 'Sessions', icon: 'sports_esports' },
    { key: 'realm', label: 'Realm', icon: 'flag' },
    { key: 'family', label: 'Family', icon: 'family_restroom' },
    { key: 'plans', label: 'Plans', icon: 'checklist' },
    { key: 'history', label: 'History', icon: 'monitoring' },
  ];

  const EMPTY = {
    sessions: 'Every play session as a timeline: trades, battles, skill gains and what each one did to your gold and troops.',
    realm: 'Your kingdom at a glance: the ruler, wars, policies and the decisions waiting for a vote.',
    plans: 'Goals you set for the clan, like the next tier or a new fief, and how close you are.',
    history: 'Long-term charts of gold, renown, troops and fiefs across all your sessions.',
  };

  function EmptyState({ tab }) {
    const t = TABS.find((x) => x.key === tab);
    return html`
      <${Paper} variant="outlined" sx=${{ py: { xs: 6, md: 10 }, px: 3, textAlign: 'center' }}>
        <${Box} sx=${{ width: 80, height: 80, mx: 'auto', mb: 3, borderRadius: '50%', display: 'grid', placeItems: 'center',
          bgcolor: (th) => alpha(th.palette.primary.main, 0.14), color: 'primary.main' }}>
          <${Icon} name=${t.icon} size=${40} />
        <//>
        <${Typography} variant="h5" component="h2" sx=${{ mb: 1 }}>Not in this prototype<//>
        <${Typography} color="text.secondary" sx=${{ maxWidth: 480, mx: 'auto' }}>
          The ${t.label} tab is part of BannerSnort, but this concept only works out Now and Family. ${EMPTY[tab]}
        <//>
      <//>`;
  }

  /* ---------- Now ---------- */

  function Alerts() {
    return html`
      <${Box} sx=${{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' } }}>
        ${DATA.alerts.map((a) => html`
          <${Alert} key=${a.title} severity=${a.severity} variant="outlined"
            icon=${html`<${Icon} name=${a.icon} size=${22} />`} sx=${{ bgcolor: 'background.paper', height: '100%' }}>
            <${AlertTitle} sx=${{ fontWeight: 500, mb: 0.25 }}>${a.title}<//>
            ${a.text}
          <//>`)}
      <//>`;
  }

  function PartyCard() {
    const p = DATA.party;
    const statRow = (icon, label, value) => html`
      <${Stack} direction="row" alignItems="center" spacing=${1.5} sx=${{ py: 1 }}>
        <${Icon} name=${icon} size=${20} sx=${{ color: 'text.secondary' }} />
        <${Typography} variant="body2" sx=${{ flex: 1 }}>${label}<//>
        <${Num} variant="body2" sx=${{ fontWeight: 500, textAlign: 'right' }}>${value}<//>
      <//>`;
    return html`
      <${Card}>
        <${CardContent} sx=${{ p: 3, '&:last-child': { pb: 3 } }}>
          <${SectionTitle} icon="swords" title="Party"
            action=${html`<${Chip} size="small" icon=${html`<${Icon} name="location_on" size=${16} />`} label=${'In ' + p.where} />`} />
          <${Box} sx=${{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mb: 3 }}>
            <${Ring} value=${(p.foodDays / 20) * 100} color="warning" sub=${p.foodDays + 'd'} label="Food" />
            <${Ring} value=${p.morale} sub=${Math.round(p.morale)} label="Morale" />
            <${Ring} value=${(p.healthy / p.troops) * 100} sub=${Math.round((p.healthy / p.troops) * 100) + '%'} label="Healthy" />
          </${Box}>
          <${Stack} direction="row" justifyContent="space-between" sx=${{ mb: 1 }}>
            <${Typography} variant="body2" color="text.secondary">Party size<//>
            <${Num} variant="body2" sx=${{ fontWeight: 500 }}>${p.troops} / ${p.limit}<//>
          <//>
          <${LinearProgress} variant="determinate" value=${(p.troops / p.limit) * 100} sx=${{ height: 8, borderRadius: 4, mb: 2 }} />
          <${Divider} />
          ${statRow('healing', 'Wounded', p.wounded)}
          ${statRow('lock', 'Prisoners', p.prisoners)}
          ${statRow('nutrition', 'Food', `${p.food} (${signed(p.foodChange, 1)}/day)`)}
          ${statRow('payments', 'Wages', `${fmt(p.wage)} / day`)}
          ${statRow('speed', 'Speed', p.speed.toFixed(1))}
        <//>
      <//>`;
  }

  function PersonCard({ person, selected, onSelect, dense }) {
    const out = person.prisoner;
    return html`
      <${Card} sx=${{
        height: '100%', borderColor: selected ? 'primary.main' : 'divider',
        boxShadow: (t) => selected ? `0 0 0 1px ${t.palette.primary.main}` : 'none',
        bgcolor: (t) => selected ? alpha(t.palette.primary.main, 0.08) : t.palette.background.paper,
        transition: 'border-color 150ms, background-color 150ms',
      }}>
        <${CardActionArea} onClick=${() => onSelect && onSelect(person.id)} aria-pressed=${!!selected}
          sx=${{ height: '100%', p: dense ? 1.5 : 2, display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-start', gap: 1.5 }}>
          <${Avatar} sx=${{ bgcolor: person.deceased ? 'action.disabledBackground' : 'primary.main', color: person.deceased ? 'text.secondary' : 'primary.contrastText', width: 44, height: 44, fontWeight: 500 }}>
            ${initials(person.name)}
          <//>
          <${Box} sx=${{ minWidth: 0, flex: 1 }}>
            <${Typography} sx=${{ fontWeight: 500, lineHeight: 1.3 }} noWrap>${person.name}<//>
            <${Typography} variant="body2" color="text.secondary">
              ${person.role} · ${person.deceased ? person.note : person.age === 0 ? 'newborn' : 'age ' + person.age}
            <//>
            <${Stack} direction="row" spacing=${1} sx=${{ mt: 1 }} useFlexGap flexWrap="wrap">
              ${out
                ? html`<${Chip} size="small" color="error" variant="outlined" icon=${html`<${Icon} name="lock" size=${16} />`} label="Prisoner" />`
                : null}
              ${person.skill
                ? html`<${Chip} size="small" variant="outlined" label=${html`<span>${person.skill} <b className="num">${person.value}</b></span>`} />`
                : !person.deceased && html`<${Typography} variant="caption" color="text.secondary">Too young for skills<//>`}
            <//>
          <//>
        <//>
      <//>`;
  }

  function FiefMetric({ label, value, max, change, display, danger }) {
    return html`
      <${Box} sx=${{ py: 1 }}>
        <${Stack} direction="row" alignItems="baseline" sx=${{ mb: 0.75 }}>
          <${Typography} variant="body2" sx=${{ flex: 1 }}>${label}<//>
          <${Num} variant="body2" sx=${{ fontWeight: 700, color: danger ? 'error.main' : 'text.primary' }}>${display || fmt(value)}<//>
          <${Num} variant="caption" sx=${{ width: 52, textAlign: 'right', color: change < 0 ? (danger ? 'error.main' : 'text.secondary') : 'text.secondary' }}>${signed(change, 1)}<//>
        <//>
        <${LinearProgress} variant="determinate" value=${Math.min(100, (value / max) * 100)} color=${danger ? 'error' : 'primary'}
          sx=${{ height: 6, borderRadius: 3 }} />
      <//>`;
  }

  function FiefCard({ fief }) {
    const town = fief.type === 'town';
    return html`
      <${Card} sx=${{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <${Box} sx=${{
          px: 2.5, py: 2, color: 'header.text', display: 'flex', alignItems: 'center', gap: 1.5,
          background: (t) => `linear-gradient(120deg, ${t.palette.header.from} 0%, ${t.palette.header.to} 100%)`,
        }}>
          <${Box} sx=${{ width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'header.tile' }}>
            <${Icon} name=${town ? 'location_city' : 'fort'} size=${24} />
          <//>
          <${Box} sx=${{ flex: 1, minWidth: 0 }}>
            <${Typography} variant="h6" component="h3" sx=${{ lineHeight: 1.2, color: 'header.text' }} noWrap>${fief.name}<//>
            <${Typography} variant="body2" sx=${{ color: 'header.textMuted' }}>${town ? 'Town' : 'Castle'}${fief.villages.length ? ' · ' + fief.villages.length + ' village' : ''}<//>
          <//>
          <${Stack} alignItems="flex-end">
            <${Num} sx=${{ fontWeight: 700, color: 'header.text' }}>${fief.garrison}<//>
            <${Typography} variant="caption" sx=${{ color: 'header.textMuted' }}>garrison<//>
          <//>
        <//>
        <${CardContent} sx=${{ p: 2.5, flex: 1, display: 'flex', flexDirection: 'column', '&:last-child': { pb: 2 } }}>
          <${FiefMetric} label="Loyalty" value=${fief.loyalty} max=${100} change=${fief.loyaltyChange} danger=${fief.loyalty < 25} />
          <${FiefMetric} label="Security" value=${fief.security} max=${100} change=${fief.securityChange} />
          <${FiefMetric} label="Prosperity" value=${fief.prosperity} max=${town ? 6000 : 1500} change=${fief.prosperityChange} />
          <${Box} sx=${{ flex: 1 }} />
          <${Divider} sx=${{ my: 1.5 }} />
          <${Stack} direction="row" alignItems="center" spacing=${1.5}>
            ${fief.governor
              ? html`<${Avatar} sx=${{ width: 32, height: 32, fontSize: '0.8rem', bgcolor: 'primary.main', color: 'primary.contrastText' }}>${initials(fief.governor)}<//>`
              : html`<${Avatar} sx=${{ width: 32, height: 32, bgcolor: 'action.selected', color: 'text.secondary' }}><${Icon} name="person_off" size=${18} /><//>`}
            <${Box} sx=${{ flex: 1, minWidth: 0 }}>
              <${Typography} variant="caption" color="text.secondary" sx=${{ display: 'block', lineHeight: 1.3 }}>Governor<//>
              <${Typography} variant="body2" sx=${{ fontWeight: 500 }} color=${fief.governor ? 'text.primary' : 'text.secondary'} noWrap>${fief.governor || 'Nobody assigned'}<//>
            <//>
            <${Box} sx=${{ textAlign: 'right' }}>
              <${Typography} variant="caption" color="text.secondary" sx=${{ display: 'block', lineHeight: 1.3 }}>Building<//>
              <${Typography} variant="body2" color=${fief.building ? 'text.primary' : 'text.secondary'}>${fief.building || 'Idle'}<//>
            <//>
          <//>
        <//>
      <//>`;
  }

  function FinanceCard() {
    const f = DATA.finance;
    const inc = f.income.reduce((a, b) => a + b.value, 0);
    const exp = f.expenses.reduce((a, b) => a + b.value, 0);
    const net = inc + exp;
    const series = DATA.goldSeries;
    const delta = series[series.length - 1] - series[0];
    const row = (r) => html`
      <${Stack} key=${r.label} direction="row" alignItems="center" spacing=${1.5}
        sx=${{ py: 0.75, px: 1, mx: -1, borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}>
        <${Icon} name=${r.icon} size=${18} sx=${{ color: 'text.secondary' }} />
        <${Typography} variant="body2" sx=${{ flex: 1, minWidth: 0 }} noWrap>${r.label}<//>
        <${Num} variant="body2" sx=${{ textAlign: 'right', fontWeight: 500 }}>${signed(r.value)}<//>
      <//>`;
    const sub = (t, total) => html`
      <${Stack} direction="row" sx=${{ mt: 2, mb: 0.5 }}>
        <${Typography} variant="overline" color="text.secondary" sx=${{ flex: 1 }}>${t}<//>
        <${Num} variant="overline" color="text.secondary">${signed(total)}<//>
      <//>`;
    return html`
      <${Card}>
        <${CardContent} sx=${{ p: 3, '&:last-child': { pb: 3 } }}>
          <${SectionTitle} icon="account_balance_wallet" title="Finance" />
          <${Stack} direction="row" alignItems="baseline" spacing=${1}>
            <${Num} variant="h4" component="p">${fmt(series[series.length - 1])}<//>
            <${Typography} color="text.secondary">gold<//>
          <//>
          <${Num} variant="body2" color="text.secondary" sx=${{ mb: 1.5 }}>${signed(delta)} in the last 18 days<//>
          <${Sparkline} values=${series} />
          ${sub('Income per day', inc)}
          ${f.income.map(row)}
          ${sub('Expenses per day', exp)}
          ${f.expenses.map(row)}
          <${Box} sx=${{ mt: 2, p: 1.5, borderRadius: 2, display: 'flex', alignItems: 'center',
            bgcolor: (t) => alpha(t.palette.primary.main, 0.12) }}>
            <${Typography} sx=${{ flex: 1, fontWeight: 500 }}>Net per day<//>
            <${Num} variant="h6" color="primary">${signed(net)}<//>
          <//>
        <//>
      <//>`;
  }

  function NowTab({ phone }) {
    const [sel, setSel] = useState(null);
    const toggle = (id) => setSel((s) => (s === id ? null : id));
    return html`
      <${Stack} spacing=${3}>
        <${Alerts} />
        <${Box} sx=${{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,2fr) minmax(0,1fr)' }, alignItems: 'start' }}>
          <${Box}>
            <${Stack} spacing=${3}>
              <${Box} component="section">
                <${SectionTitle} icon="castle" title="Fiefs" />
                <${Box} sx=${{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  ${DATA.fiefs.map((f) => html`<${FiefCard} key=${f.name} fief=${f} />`)}
                <//>
              <//>
              <${Box} component="section">
                <${SectionTitle} icon="diversity_3" title="Family & companions"
                  action=${html`<${Num} variant="body2" color="text.secondary" sx=${{ display: { xs: 'none', sm: 'block' } }}>4 family · 3 of 6 companions<//>`} />
                <${Box} sx=${{ display: 'grid', gap: { xs: 1, sm: 2 }, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' } }}>
                  ${DATA.people.map((p) => html`<${PersonCard} key=${p.id} person=${p} selected=${sel === p.id} onSelect=${toggle} dense=${phone} />`)}
                <//>
              <//>
            <//>
          <//>
          <${Box}>
            <${Stack} spacing=${3}>
              <${PartyCard} />
              <${FinanceCard} />
            <//>
          <//>
        <//>
      <//>`;
  }

  /* ---------- Family (tree by generation) ---------- */

  // Desktop tree: one CSS grid, 5 columns (card, link, card, link, card), lines drawn with 2px boxes.
  const LINE = { bgcolor: 'divider' };
  function HLine() { return html`<${Box} aria-hidden="true" sx=${{ flex: 1, height: 2, ...LINE }} />`; }
  function Heart() {
    return html`
      <${Box} sx=${{ flex: 1, display: 'flex', alignItems: 'center', alignSelf: 'center', color: 'primary.main' }} aria-label="married">
        <${HLine} /><${Icon} name="favorite" filled size=${18} sx=${{ mx: 0.5 }} /><${HLine} />
      <//>`;
  }
  function VLine({ col, row }) {
    return html`<${Box} aria-hidden="true" sx=${{ gridColumn: col, gridRow: row, height: 32, display: 'flex', justifyContent: 'center' }}>
      <${Box} sx=${{ width: 2, ...LINE }} /><//>`;
  }
  // Sibling link: horizontal line with the line from the parents arriving in the middle.
  function SiblingLink() {
    return html`
      <${Box} aria-hidden="true" sx=${{ gridColumn: 2, gridRow: 3, position: 'relative', display: 'flex', alignItems: 'center' }}>
        <${HLine} />
        <${Box} sx=${{ position: 'absolute', left: 'calc(50% - 1px)', top: 0, height: '50%', width: 2, ...LINE }} />
      <//>`;
  }

  function FamilyTree({ byId, sel, onSelect }) {
    const card = (id, col, row) => html`
      <${Box} sx=${{ gridColumn: col, gridRow: row, minWidth: 0 }}>
        <${PersonCard} person=${byId[id]} selected=${sel === id} onSelect=${onSelect} />
      <//>`;
    return html`
      <${Box} sx=${{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 40px minmax(0,1fr) 40px minmax(0,1fr)', alignItems: 'stretch' }}>
        ${card('arenicos', 1, 1)}
        <${Box} sx=${{ gridColumn: 2, gridRow: 1, display: 'flex' }}><${Heart} /><//>
        ${card('phaedra', 3, 1)}
        <${VLine} col=${2} row=${2} />
        ${card('elys', 1, 3)}
        <${SiblingLink} />
        ${card('adwa', 3, 3)}
        <${Box} sx=${{ gridColumn: 4, gridRow: 3, display: 'flex' }}><${Heart} /><//>
        ${card('ira', 5, 3)}
        <${VLine} col=${4} row=${4} />
        <${Box} sx=${{ gridColumn: '3 / 6', gridRow: 5, justifySelf: 'center', width: 'calc(50% - 20px)', minWidth: 0 }}>
          <${PersonCard} person=${byId.lucon} selected=${sel === 'lucon'} onSelect=${onSelect} />
        <//>
      <//>`;
  }

  // Phone: the same family as a list per generation, with a rail on the left.
  function FamilyList({ byId, sel, onSelect }) {
    const gens = [
      ['Parents', ['arenicos', 'phaedra']],
      ["Adwa's generation", ['adwa', 'ira', 'elys']],
      ['Children', ['lucon']],
    ];
    return html`
      <${Stack} spacing=${2}>
        ${gens.map(([label, ids], i) => html`
          <${Box} key=${label} sx=${{ pl: 2, borderLeft: 2, borderColor: i === 1 ? 'primary.main' : 'divider' }}>
            <${Typography} variant="overline" color="text.secondary" sx=${{ display: 'block', mb: 1 }}>${label}<//>
            <${Stack} spacing=${1}>
              ${ids.map((id) => html`<${PersonCard} key=${id} person=${byId[id]} selected=${sel === id} onSelect=${onSelect} dense />`)}
            <//>
          <//>`)}
      <//>`;
  }

  function DetailPanel({ id }) {
    const all = [...DATA.parents, ...DATA.people];
    const p = all.find((x) => x.id === id);
    if (!p) {
      return html`
        <${Card}>
          <${CardContent} sx=${{ p: 3, textAlign: 'center' }}>
            <${Icon} name="touch_app" size=${32} sx=${{ color: 'text.secondary', mb: 1 }} />
            <${Typography} sx=${{ fontWeight: 500 }}>Pick someone<//>
            <${Typography} variant="body2" color="text.secondary">Select a card in the tree to see health, location and level.<//>
          <//>
        <//>`;
    }
    const line = (label, value) => html`
      <${Stack} direction="row" sx=${{ py: 1 }}>
        <${Typography} variant="body2" color="text.secondary" sx=${{ flex: 1 }}>${label}<//>
        <${Num} variant="body2" sx=${{ fontWeight: 500, textAlign: 'right' }}>${value}<//>
      <//>`;
    return html`
      <${Card}>
        <${CardContent} sx=${{ p: 3, '&:last-child': { pb: 3 } }}>
          <${Stack} direction="row" spacing=${2} alignItems="center" sx=${{ mb: 2 }}>
            <${Avatar} sx=${{ width: 56, height: 56, bgcolor: p.deceased ? 'action.disabledBackground' : 'primary.main', color: p.deceased ? 'text.secondary' : 'primary.contrastText', fontSize: '1.25rem' }}>${initials(p.name)}<//>
            <${Box}>
              <${Typography} variant="h6">${p.name}<//>
              <${Typography} variant="body2" color="text.secondary">${p.role}<//>
            <//>
          <//>
          <${Divider} />
          ${p.deceased
            ? line('Status', p.note)
            : html`
              ${line('Age', p.age)}
              ${line('Level', p.level || '—')}
              ${line('Best skill', p.skill ? `${p.skill} ${p.value}` : '—')}
              ${line('Where', p.where)}
              ${p.maxHp ? html`
                <${Box} sx=${{ pt: 1 }}>
                  <${Stack} direction="row" sx=${{ mb: 0.75 }}>
                    <${Typography} variant="body2" color="text.secondary" sx=${{ flex: 1 }}>Health<//>
                    <${Num} variant="body2" sx=${{ fontWeight: 500 }}>${p.hp} / ${p.maxHp}<//>
                  <//>
                  <${LinearProgress} variant="determinate" value=${(p.hp / p.maxHp) * 100} color=${p.hp / p.maxHp < 0.3 ? 'error' : 'primary'} sx=${{ height: 6, borderRadius: 3 }} />
                <//>` : null}`}
        <//>
      <//>`;
  }

  function FamilyTab({ phone }) {
    const [sel, setSel] = useState('adwa');
    const toggle = (id) => setSel((s) => (s === id ? null : id));
    const byId = Object.fromEntries([...DATA.parents, ...DATA.people].map((p) => [p.id, p]));
    const companions = DATA.people.filter((p) => p.kind === 'companion');
    return html`
      <${Box} sx=${{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,2fr) minmax(0,1fr)' }, alignItems: 'start' }}>
        <${Box}>
          <${Card}>
            <${CardContent} sx=${{ p: { xs: 2, md: 3 }, '&:last-child': { pb: { xs: 2, md: 3 } } }}>
              <${SectionTitle} icon="family_history" title="Family tree"
                action=${html`<${Typography} variant="body2" color="text.secondary">3 generations<//>`} />
              ${phone
                ? html`<${FamilyList} byId=${byId} sel=${sel} onSelect=${toggle} />`
                : html`<${FamilyTree} byId=${byId} sel=${sel} onSelect=${toggle} />`}
            <//>
          <//>
          <${Box} component="section" sx=${{ mt: 3 }}>
            <${SectionTitle} icon="handshake" title="Companions"
              action=${html`<${Num} variant="body2" color="text.secondary">3 of 6<//>`} />
            <${Box} sx=${{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
              ${companions.map((p) => html`<${PersonCard} key=${p.id} person=${p} selected=${sel === p.id} onSelect=${toggle} />`)}
            <//>
          <//>
        <//>
        <${Box}>
          <${Box} sx=${{ position: { md: 'sticky' }, top: { md: 80 } }}>
            <${DetailPanel} id=${sel} />
            <${Card} sx=${{ mt: 3 }}>
              <${CardContent} sx=${{ p: 3, '&:last-child': { pb: 3 } }}>
                <${SectionTitle} icon="groups" title="Clan size" />
                ${[['Family members', 5, null], ['Companions', 3, 6], ['Parties', 2, 3]].map(([l, v, m]) => html`
                  <${Box} key=${l} sx=${{ py: 1 }}>
                    <${Stack} direction="row" sx=${{ mb: m ? 0.75 : 0 }}>
                      <${Typography} variant="body2" sx=${{ flex: 1 }}>${l}<//>
                      <${Num} variant="body2" sx=${{ fontWeight: 500 }}>${m ? `${v} / ${m}` : v}<//>
                    <//>
                    ${m && html`<${LinearProgress} variant="determinate" value=${(v / m) * 100} sx=${{ height: 6, borderRadius: 3 }} />`}
                  <//>`)}
              <//>
            <//>
          <//>
        <//>
      <//>`;
  }

  /* ---------- app ---------- */

  function App() {
    // URL params set the starting state: ?culture=vlandia&mode=dark&view=family. Unknown values fall back to the default.
    const q = new URLSearchParams(location.search);
    const [culture, setCulture] = useState(CULTURES[q.get('culture')] ? q.get('culture') : 'aserai');
    const [mode, setMode] = useState(q.get('mode') === 'light' ? 'light' : 'dark');
    const [tab, setTab] = useState(TABS.some((t) => t.key === q.get('view')) ? q.get('view') : 'now');
    const theme = useMemo(() => buildTheme(culture, mode), [culture, mode]);
    const phone = useMediaQuery(theme.breakpoints.down('sm'));

    return html`
      <${ThemeProvider} theme=${theme}>
        <${CssBaseline} />
        <${Header} culture=${culture} setCulture=${setCulture} mode=${mode} setMode=${setMode} phone=${phone} />
        <${Paper} square elevation=${0} sx=${{
          position: 'sticky', top: 0, zIndex: 'appBar', borderBottom: 1, borderColor: 'divider',
          bgcolor: 'background.paper',
        }}>
          <${Container} maxWidth="lg" disableGutters=${phone}>
            <${Tabs} value=${tab} onChange=${(e, v) => { setTab(v); window.scrollTo({ top: 0 }); }}
              variant="scrollable" scrollButtons=${phone ? false : 'auto'} aria-label="Sections">
              ${TABS.map((t) => html`
                <${Tab} key=${t.key} value=${t.key} label=${t.label} iconPosition="start"
                  icon=${html`<${Icon} name=${t.icon} size=${20} />`} sx=${{ minWidth: { xs: 'auto', sm: 120 }, px: { xs: 2, sm: 3 }, '& .MuiTab-iconWrapper': { mr: 1 } }} />`)}
            <//>
          <//>
        <//>
        <${Container} maxWidth="lg" component="main" sx=${{ py: { xs: 2, md: 4 }, px: { xs: 2, md: 3 } }}>
          ${tab === 'now' ? html`<${NowTab} phone=${phone} />` : tab === 'family' ? html`<${FamilyTab} phone=${phone} />` : html`<${EmptyState} tab=${tab} />`}
          <${Typography} variant="caption" color="text.secondary" component="p" sx=${{ mt: 4, textAlign: 'center' }}>
            Last update: ${DATA.date}, day ${DATA.day} · Prototype "Clan card" with example data
          <//>
        <//>
      <//>`;
  }

  ReactDOM.createRoot(document.getElementById('root')).render(html`<${App} />`);
})();
