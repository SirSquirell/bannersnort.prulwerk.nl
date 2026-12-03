// BannerSnort: pagina. Geen afhankelijkheden, geen build.
//
// Veiligheidsregel voor dit bestand: alles wat uit het spel komt (namen van clans, helden,
// steden, quests, sleutels uit `extra`) is door een speler of een andere mod te beïnvloeden.
// Het gaat daarom uitsluitend via textContent (of een tekstknoop) de pagina in, nooit via
// innerHTML. Geen style-attributen: de CSP verbiedt ze; maten gaan via SVG-attributen.
//
// Elk veld kan ontbreken (oude mod, weggevallen veld). Ontbreekt iets, dan blijft het onderdeel
// weg of staat er "No data yet"; er mag nooit een fout uit komen.
(function () {
  'use strict';

  var API = (window.BANNERSNORT && window.BANNERSNORT.api || '').replace(/\/+$/, '');
  var params = new URLSearchParams(location.search);
  var DEMO = params.has('demo');
  var DEMO_OLD = params.get('demo') === 'old'; // voorbeeld zoals een oude mod het stuurt
  var app = document.getElementById('app');
  var elTitle = document.getElementById('title');
  var elSub = document.getElementById('sub');
  var elTier = document.getElementById('tier');
  var elTabs = document.getElementById('tabs');
  var elBar = document.getElementById('bar');
  var nf = new Intl.NumberFormat('en-US');
  var NO_DATA = 'No data yet.';

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* privévenster */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* idem */ } }
  };

  var S = {
    tab: 'now', data: null, lastUploadAt: 0, sessions: [], sessionId: null, sessionData: {}, notes: '',
    sel: 'clan', metric: 'gold', fief: null, logFilter: 'all', showAllBattles: false, loadingAll: false, demo: null
  };

  // ------------------------------------------------------------ dom-hulp

  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = String(v);
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function svg(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) el.appendChild(arguments[i].nodeType ? arguments[i] : document.createTextNode(String(arguments[i])));
    return el;
  }

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function n(v, digits) {
    if (!isNum(v)) return '–';
    return digits ? v.toLocaleString('en-US', { maximumFractionDigits: digits }) : nf.format(Math.round(v));
  }
  function signed(v, digits) { return isNum(v) ? (v > 0 ? '+' : '') + n(v, digits) : '–'; }
  function txt(v, fallback) { return typeof v === 'string' && v ? v : (fallback == null ? '–' : fallback); }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function strs(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }) : []; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  function has(v) { return v !== undefined && v !== null; }
  function sum(list, f) { return list.reduce(function (s, x) { var v = f(x); return s + (isNum(v) ? v : 0); }, 0); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function plural(k, one, many) { return n(k) + ' ' + (k === 1 ? one : many); }
  // Eventvelden staan plat in het event; sommige versies zetten ze onder `data`.
  function ev(e, k) { return has(e[k]) ? e[k] : obj(e.data)[k]; }

  function ago(unix) {
    if (!isNum(unix) || !unix) return 'unknown';
    var s = Math.max(0, Math.floor(Date.now() / 1000) - unix);
    if (s < 90) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' minutes ago';
    if (s < 172800) return Math.round(s / 3600) + ' hours ago';
    return Math.round(s / 86400) + ' days ago';
  }
  function realDate(unix) {
    if (!isNum(unix) || !unix) return '–';
    return new Date(unix * 1000).toLocaleString('en-US', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  // Speelduur is een schatting: van de eerste tot de laatste upload, pauzes tellen mee.
  function about(sec) {
    if (!isNum(sec) || sec <= 0) return null;
    var m = Math.max(5, Math.round(sec / 300) * 5);
    if (m < 60) return 'about ' + m + ' min';
    var hh = Math.floor(m / 60), mm = m % 60;
    return 'about ' + hh + ' h' + (mm ? ' ' + mm + ' min' : '');
  }
  function dayLabel(e) { return isNum(e.day) ? 'day ' + n(Math.floor(e.day)) : ''; }

  // ------------------------------------------------------------ api

  function api(path, opts) {
    if (DEMO) return demoApi(path, opts);
    opts = opts || {};
    var headers = { 'Content-Type': 'application/json' };
    var token = store.get('bs.token');
    if (token && !opts.noAuth) headers.Authorization = 'Bearer ' + token;
    return fetch(API + path, { method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (res.status === 401 && !opts.noAuth) { store.del('bs.token'); showLogin('Your login has expired. Please log in again.'); throw new Error('401'); }
          if (!res.ok) throw new Error(body.error || ('Error ' + res.status));
          return body;
        });
      });
  }

  function demoApi(path, opts) {
    var load = S.demo ? Promise.resolve(S.demo) : fetch('demo.json').then(function (r) { return r.json(); }).then(function (d) { S.demo = d; return d; });
    return load.then(function (d) {
      var extra = obj(d.sessionData);
      var oldId = Object.keys(extra)[0];
      if (path === '/v1/state') return { lastUploadAt: d.lastUploadAt, data: DEMO_OLD && oldId ? extra[oldId] : d.data };
      if (path === '/v1/sessions') return { sessions: DEMO_OLD ? arr(d.sessions).filter(function (s) { return s.id === oldId; }) : d.sessions };
      if (path.indexOf('/v1/session?') === 0) {
        var id = new URLSearchParams(path.split('?')[1]).get('id');
        return { data: extra[id] || d.data };
      }
      if (path === '/v1/notes') { if (opts && opts.method === 'PUT') d.notes = opts.body.notes; return { notes: d.notes || '' }; }
      return {};
    });
  }

  function loadSession(id) {
    return api('/v1/session?id=' + encodeURIComponent(id)).then(function (r) { S.sessionData[id] = r.data || {}; return S.sessionData[id]; });
  }
  // Haalt de sessies op die nog niet geladen zijn, één voor één (zuinig met de dienst).
  function loadAllSessions() {
    if (S.loadingAll) return;
    var todo = S.sessions.filter(function (s) { return !S.sessionData[s.id]; }).map(function (s) { return s.id; });
    if (!todo.length) return;
    S.loadingAll = true; render();
    var next = function () {
      if (!todo.length) { S.loadingAll = false; render(); return; }
      loadSession(todo.shift()).then(next, function () { S.loadingAll = false; render(); });
    };
    next();
  }
  function loadedCount() { return S.sessions.filter(function (s) { return S.sessionData[s.id]; }).length; }
  function loadMoreNote(what) {
    var total = S.sessions.length, have = loadedCount();
    if (have >= total) return null;
    return h('p', { class: 'note' }, what + ' from ' + have + ' of ' + total + ' sessions. ',
      h('button', { class: 'btn btn-small', disabled: S.loadingAll, onclick: loadAllSessions, text: S.loadingAll ? 'Loading…' : 'Load older sessions' }));
  }

  // ------------------------------------------------------------ inloggen

  function pageFromHash() {
    var m = /c=([A-Za-z0-9]{16})/.exec(location.hash);
    return m ? m[1].toUpperCase() : (store.get('bs.page') || '');
  }

  function resetChrome() {
    elTitle.textContent = 'BannerSnort';
    elSub.textContent = '';
    clear(elTier); clear(elTabs); clear(elBar);
  }

  function showLogin(message) {
    resetChrome();
    elSub.textContent = 'Clan tracker for Bannerlord';
    clear(app);
    var err = h('p', { class: 'error', role: 'alert', text: message || '' });
    var page = h('input', { id: 'page', name: 'page', autocomplete: 'username', autocapitalize: 'characters', spellcheck: 'false', maxlength: '16', value: pageFromHash() });
    var pass = h('input', { id: 'pass', name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '200' });
    var btn = h('button', { class: 'btn btn-ok', type: 'submit', text: 'Log in' });
    var form = h('form', { class: 'login', onsubmit: function (e) {
      e.preventDefault();
      err.textContent = '';
      if (!API) { err.textContent = 'The storage service is not connected to this page yet.'; return; }
      btn.disabled = true;
      api('/v1/login', { method: 'POST', noAuth: true, body: { page: page.value.trim().toUpperCase(), password: pass.value } })
        .then(function (r) {
          store.set('bs.token', r.token);
          store.set('bs.page', page.value.trim().toUpperCase());
          history.replaceState(null, '', location.pathname);
          start();
        })
        .catch(function (e2) { err.textContent = e2.message; btn.disabled = false; });
    } },
      h('h2', { text: 'Log in' }),
      h('p', { text: 'The state of your clan, for when you are away from the game. Your page code and password are in the config file of the mod.' }),
      h('label', { class: 'field' }, h('span', { text: 'Page code' }), page),
      h('label', { class: 'field' }, h('span', { text: 'Password' }), pass),
      err, h('div', { class: 'actions' }, btn, h('a', { href: '?demo=1', text: 'View an example' })));
    app.appendChild(form);
    (page.value ? pass : page).focus();
  }

  function logout() { store.del('bs.token'); showLogin(''); }

  // ------------------------------------------------------------ start

  function start() {
    resetChrome();
    clear(app);
    app.appendChild(h('p', { class: 'loading', text: 'Loading…' }));
    Promise.all([api('/v1/state'), api('/v1/sessions'), api('/v1/notes')]).then(function (r) {
      S.data = r[0].data || null;
      S.lastUploadAt = r[0].lastUploadAt || 0;
      S.sessions = arr(r[1].sessions);
      S.notes = typeof r[2].notes === 'string' ? r[2].notes : '';
      if (S.data) { S.sessionId = obj(S.data.session).id; if (S.sessionId) S.sessionData[S.sessionId] = S.data; }
      render();
    }).catch(function (e) {
      if (e.message === '401') return;
      clear(app);
      app.appendChild(h('p', { class: 'error', text: 'Loading failed: ' + e.message }));
    });
  }

  var TABS = [['now', 'Now'], ['sessions', 'Sessions'], ['realm', 'Realm'], ['family', 'Family'], ['plans', 'Plans'], ['history', 'History']];

  function render() {
    clear(app);
    if (DEMO) app.appendChild(h('p', { class: 'demo' }, DEMO_OLD ? 'Example data as an older mod sends it, without the newer fields.' : 'Example data. This is not a real campaign.',
      h('a', { href: DEMO_OLD ? '?demo=1' : '?demo=old', text: DEMO_OLD ? 'Show full example' : 'Show as an older mod' })));

    if (!S.data) {
      resetChrome();
      app.appendChild(h('section', { class: 'detail sec' }, h('h2', { class: 'det-title', text: 'Nothing received yet' }),
        h('p', { class: 'det-sub', text: 'The mod has not uploaded anything. Start a campaign with BannerSnort enabled and come back.' })));
      if (!DEMO) app.appendChild(h('p', null, h('button', { class: 'btn btn-small', onclick: logout, text: 'Log out' })));
      return;
    }
    var snap = obj(S.data.snapshot);
    renderTop(snap);
    var view = { now: viewNow, sessions: viewSessions, realm: viewRealm, family: viewFamily, plans: viewPlan, history: viewHistory }[S.tab];
    app.appendChild(view(snap));
    renderBar(snap);
  }

  // Renown waarop een clantier begint (spelregel, niet uit de upload).
  var TIER_RENOWN = [0, 50, 150, 350, 900, 2350, 4900];

  function renderTop(snap) {
    var key = obj(snap.key), c = obj(snap.clan), hero = obj(snap.hero);
    elTitle.textContent = txt(c.name, txt(hero.name, 'Your clan'));
    var bits = [];
    if (hero.name && c.name) bits.push(hero.name);
    if (isNum(key.day)) bits.push('day ' + n(Math.floor(key.day)));
    bits.push('updated ' + ago(S.lastUploadAt));
    elSub.textContent = bits.join(' · ');

    clear(elTier);
    var tier = isNum(c.tier) ? c.tier : key.tier, renown = isNum(c.renown) ? c.renown : key.renown;
    if (isNum(tier)) {
      elTier.appendChild(h('b', { text: 'Clan tier ' + n(tier) }));
      var lo = TIER_RENOWN[tier], hi = TIER_RENOWN[tier + 1];
      if (isNum(renown) && isNum(lo) && isNum(hi)) {
        elTier.appendChild(meter((renown - lo) / (hi - lo), 'Renown towards tier ' + (tier + 1)));
        elTier.appendChild(h('span', { class: 'num', text: n(renown) + ' / ' + n(hi) + ' renown' }));
      } else if (isNum(renown)) elTier.appendChild(h('span', { class: 'num', text: n(renown) + ' renown' }));
    }
    if (!DEMO) elTier.appendChild(h('div', null, h('button', { class: 'btn btn-small', onclick: logout, text: 'Log out' })));

    clear(elTabs);
    elTabs.setAttribute('role', 'tablist');
    TABS.forEach(function (t) {
      elTabs.appendChild(h('button', { class: 'tab', role: 'tab', 'aria-selected': String(S.tab === t[0]), text: t[1],
        onclick: function () { S.tab = t[0]; render(); } }));
    });
  }

  // Eenvoudige iconen in één kleur, eigen vormen.
  var ICONS = {
    gold: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 2.5a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
    influence: 'M3 1h2v14H3zM5 2h9l-2.5 3.5L14 9H5z',
    troops: 'M2 9a6 6 0 0 1 12 0v5h-3v-4H9v5H7v-5H5v4H2z',
    food: 'M1 7h14a7 6 0 0 1-14 0zM5 2h1.5v4H5zM9.5 2H11v4H9.5z',
    morale: 'M8 1c3 3.5 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3.5 2.5-5 0 2 .8 3 1.8 3.2C7 6 7 3.5 8 1z',
    health: 'M6 1h4v5h5v4h-5v5H6v-5H1V6h5z'
  };
  function icon(name) { return svg('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] })); }

  function renderBar(snap) {
    var p = obj(snap.party), c = obj(snap.clan), hero = obj(snap.hero), key = obj(snap.key);
    var gold = isNum(hero.gold) ? hero.gold : key.gold;
    var items = [
      ['gold', 'Gold', n(gold), 'money'],
      ['influence', 'Influence', n(isNum(c.influence) ? c.influence : key.influence)],
      ['troops', 'Troops', n(isNum(p.troops) ? p.troops : key.troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : '')],
      ['food', 'Food', isNum(p.foodDays) ? n(p.foodDays) + ' days' : '–'],
      ['morale', 'Morale', n(p.morale)],
      ['health', 'Health', isNum(hero.hp) ? n(hero.hp) + (isNum(hero.maxHp) ? ' / ' + n(hero.maxHp) : '') : '–']
    ];
    clear(elBar);
    elBar.appendChild(h('div', { class: 'bar-in', role: 'group', 'aria-label': 'Key figures' }, items.map(function (it) {
      return h('div', { class: 'stat' + (it[3] ? ' ' + it[3] : ''), title: it[1] }, icon(it[0]),
        h('span', { class: 'lbl', 'aria-hidden': 'true', text: it[1] }), h('span', { class: 'sr', text: it[1] + ': ' }), h('span', { text: it[2] }));
    })));
  }

  // ------------------------------------------------------------ onderdelen

  function section(title, body, aside) {
    return h('section', { class: 'sec' }, h('h2', null, title, aside ? h('span', { class: 'muted', text: aside }) : null), body);
  }
  function empty(t) { return h('p', { class: 'empty', text: t || NO_DATA }); }
  // Cijferpaneel: rijen [label, waarde, extra klasse, toelichting].
  function kv(title, rows) {
    rows = rows.filter(Boolean);
    return h('dl', { class: 'kv' }, title ? h('div', { class: 'kv-h', text: title }) : null, rows.map(function (r) {
      return h('div', null, h('dt', { text: r[0] }), h('dd', { class: r[2] || null }, r[1], r[3] ? h('small', { text: r[3] }) : null));
    }));
  }
  function headRow(text) { return h('li', null, h('div', { class: 'row-head', text: text })); }
  // Een rij: hoofdtekst, toelichting, rechts een getal of status.
  function row(main, sub, right, opts) {
    opts = opts || {};
    var inner = [opts.mark || null,
      h('span', { class: 'row-main' }, main, sub ? h('small', { text: sub }) : null),
      has(right) && right !== '' ? h('span', { class: 'row-right' + (opts.rightCls ? ' ' + opts.rightCls : '') }, right, opts.rightSub ? h('small', { text: opts.rightSub }) : null) : null];
    if (opts.onclick) return h('li', null, h('button', { class: 'row', type: 'button', 'aria-current': String(!!opts.current), onclick: opts.onclick }, inner));
    return h('li', null, h('div', { class: 'row' }, inner));
  }
  function rows(list) { return h('ul', { class: 'rows' }, list); }
  function meter(frac, label) {
    var f = Math.max(0, Math.min(1, isNum(frac) ? frac : 0));
    return svg('svg', { class: 'meter', viewBox: '0 0 100 6', preserveAspectRatio: 'none', role: 'img', 'aria-label': label + ': ' + Math.round(f * 100) + '%' },
      svg('rect', { class: 'm-bg', width: 100, height: 6 }), svg('rect', { class: 'm-fg', width: (f * 100).toFixed(1), height: 6 }),
      svg('rect', { class: 'm-rim', x: 0.5, y: 0.5, width: 99, height: 5, 'vector-effect': 'non-scaling-stroke' }));
  }
  function blocks(v, max) {
    var el = h('span', { class: 'blocks', role: 'img', 'aria-label': 'Focus ' + n(v) + ' of ' + max });
    for (var i = 1; i <= max; i++) el.appendChild(h('i', { class: i <= v ? 'on' : null }));
    return el;
  }
  function table(cols, list) {
    if (!list.length) return empty('None.');
    return h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, cols.map(function (c) { return h('th', { class: c.num ? 'n' : null, text: c.label }); }))),
      h('tbody', null, list.map(function (r) {
        return h('tr', null, cols.map(function (c) {
          var td = h('td', { class: ((c.num ? 'n ' : '') + (c.tone ? (c.tone(r) || '') : '')) || null });
          append(td, c.cell(r));
          return td;
        }));
      }))));
  }
  function withSub(main, sub) { return [main, sub ? h('small', { text: sub }) : null]; }
  function tone(v, bad, warn) { return !isNum(v) ? '' : v < bad ? 'down' : v < warn ? 'warn' : ''; }

  // ------------------------------------------------------------ oorlogen

  // `wars`: oorlogen van jouw koninkrijk, met sterkte. `warPairs`: alle oorlogen tussen
  // koninkrijken. Beide zijn optioneel.
  function warInfo(snap) {
    var k = obj(snap.kingdom), mine = arr(snap.wars).filter(function (w) { return typeof w.name === 'string'; });
    var pairs = arr(snap.warPairs).filter(function (w) { return typeof w.a === 'string' && typeof w.b === 'string'; });
    var known = {};
    mine.forEach(function (w) { known[w.name] = true; });
    var others = [];
    pairs.forEach(function (w) {
      if (k.name && (w.a === k.name || w.b === k.name)) {
        var foe = w.a === k.name ? w.b : w.a;
        if (!known[foe]) { known[foe] = true; mine.push({ name: foe }); }
      } else others.push(w);
    });
    return { kingdom: k, mine: mine, others: others, hasPairs: has(snap.warPairs) };
  }

  // ------------------------------------------------------------ waarschuwingen

  function alerts(snap) {
    var out = [], p = obj(snap.party);
    function add(level, text) { out.push({ level: level, text: text }); }
    if (isNum(p.foodDays) && p.foodDays <= 3) add('bad', 'Your party has food for ' + plural(p.foodDays, 'day', 'days') + '.');
    else if (isNum(p.foodDays) && p.foodDays <= 7) add('warn', 'Your party has food for ' + plural(p.foodDays, 'day', 'days') + '.');
    if (isNum(p.morale) && p.morale < 30) add('bad', 'Party morale is ' + n(p.morale) + '.');
    if (isNum(p.wounded) && isNum(p.troops) && p.troops > 0 && p.wounded / p.troops > 0.3) add('warn', n(p.wounded) + ' of your ' + n(p.troops) + ' troops are wounded.');
    arr(snap.fiefs).forEach(function (f) {
      var name = txt(f.name);
      if (f.underSiege) add('bad', name + ' is under siege.');
      if (isNum(f.loyalty) && f.loyalty < 25) add('bad', 'Loyalty in ' + name + ' is ' + n(f.loyalty) + ' (' + signed(f.loyaltyChange, 1) + ' per day). Rebellion threatens.');
      else if (isNum(f.loyalty) && f.loyalty < 50 && f.loyaltyChange < 0) add('warn', 'Loyalty in ' + name + ' is falling: ' + n(f.loyalty) + ' (' + signed(f.loyaltyChange, 1) + ' per day).');
      if (isNum(f.food) && isNum(f.foodChange) && f.foodChange < 0) {
        var days = f.food / -f.foodChange;
        if (days < 10) add(days < 4 ? 'bad' : 'warn', 'Food in ' + name + ' runs out in ' + plural(Math.round(days), 'day', 'days') + '.');
      }
      if (isNum(f.security) && f.security < 30) add('warn', 'Security in ' + name + ' is ' + n(f.security) + '.');
      if ('governor' in f && !f.governor) add('warn', name + ' has no governor.');
      if ('building' in f && !f.building) add('warn', 'Nothing is being built in ' + name + '.');
    });
    arr(snap.members).forEach(function (m) { if (m.prisoner) add('bad', txt(m.name) + ' is a prisoner.'); });
    arr(snap.quests).forEach(function (q) {
      if (isNum(q.daysLeft) && q.daysLeft < 5) add('warn', 'Quest "' + txt(q.title) + '" expires in ' + n(q.daysLeft, 1) + ' days.');
    });
    var wi = warInfo(snap);
    wi.mine.forEach(function (w) {
      if (isNum(w.strength) && isNum(wi.kingdom.strength) && w.strength > wi.kingdom.strength * 1.25) add('warn', txt(w.name) + ' is clearly stronger than your kingdom (' + n(w.strength) + ' against ' + n(wi.kingdom.strength) + ').');
    });
    out.sort(function (a, b) { return (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1); });
    return out;
  }
  function alertRows(snap, withHead) {
    var list = alerts(snap);
    if (!list.length) return withHead ? [] : [row('Nothing needs attention.')];
    return (withHead ? [headRow('Attention (' + list.length + ')')] : []).concat(list.map(function (a) {
      return row(a.text, null, null, { mark: h('span', { class: 'mark ' + a.level, role: 'img', 'aria-label': a.level === 'bad' ? 'Urgent' : 'Warning', text: '!' }) });
    }));
  }

  // ------------------------------------------------------------ tab: now

  function viewNow(snap) {
    var p = obj(snap.party), c = obj(snap.clan);
    var members = arr(snap.members).filter(function (m) { return !m.isChild; });
    var fiefs = arr(snap.fiefs);
    function pick(id) { return function () { S.sel = id; render(); if (window.innerWidth < 800) { var d = document.getElementById('detail'); if (d) d.scrollIntoView(); } }; }
    var list = alertRows(snap, true);
    list.push(headRow('Clan'));
    list.push(row('Overview', null, isNum(c.tier) ? 'Tier ' + n(c.tier) : '', { onclick: pick('clan'), current: S.sel === 'clan' }));
    list.push(row('Party', where(p), isNum(p.troops) ? n(p.troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : '') : '', { onclick: pick('party'), current: S.sel === 'party' }));
    if (members.length) {
      list.push(headRow('Members (' + members.length + ')'));
      members.forEach(function (m, i) {
        list.push(row(txt(m.name), memberRole(m), m.prisoner ? 'prisoner' : txt(m.settlement, txt(m.party, 'travelling')),
          { onclick: pick('m' + i), current: S.sel === 'm' + i, rightCls: m.prisoner ? 'down' : null }));
      });
    }
    if (fiefs.length) {
      list.push(headRow('Fiefs (' + fiefs.length + ')'));
      fiefs.forEach(function (f, i) {
        list.push(row(txt(f.name), f.type === 'town' ? 'Town' : f.type === 'castle' ? 'Castle' : null,
          isNum(f.loyalty) ? 'loyalty ' + n(f.loyalty) : '', { onclick: pick('f' + i), current: S.sel === 'f' + i, rightCls: tone(f.loyalty, 25, 50) }));
      });
    }
    var detail;
    if (S.sel[0] === 'm' && members[+S.sel.slice(1)]) detail = memberDetail(members[+S.sel.slice(1)], snap);
    else if (S.sel[0] === 'f' && fiefs[+S.sel.slice(1)]) detail = fiefDetail(fiefs[+S.sel.slice(1)]);
    else if (S.sel === 'party') detail = partyDetail(snap);
    else detail = clanDetail(snap);
    return h('div', { class: 'split' }, h('div', { class: 'box' }, rows(list)), h('div', { class: 'detail', id: 'detail' }, detail));
  }

  function where(p) { return p.inSettlement ? 'In ' + p.inSettlement : (p.lastSettlement ? 'Last in ' + p.lastSettlement : null); }

  function memberRole(m) {
    var bits = [];
    if (m.isMain) bits.push('You');
    else if (m.isCompanion) bits.push('Companion');
    else bits.push(m.isChild ? 'Child' : 'Family');
    if (m.governorOf) bits.push('governor of ' + m.governorOf);
    else if (m.leadsParty && !m.isMain) bits.push('leads a party');
    return bits.join(' · ');
  }

  function clanDetail(snap) {
    var c = obj(snap.clan), p = obj(snap.party), hero = obj(snap.hero);
    var ws = arr(snap.workshops), cv = arr(snap.caravans), quests = arr(snap.quests);
    var wsProfit = sum(ws, function (w) { return w.profit; });
    var income = ws.map(function (w) { return row(txt(w.type), 'Workshop in ' + txt(w.town), h('span', { class: 'gold', text: n(w.profit) })); })
      .concat(cv.map(function (x) { return row(txt(x.name, 'Caravan'), x.target ? 'Heading to ' + x.target : 'Caravan', h('span', { class: 'gold', text: n(x.gold) })); }));
    return [
      h('h2', { class: 'det-title', text: txt(c.name, 'Your clan') }),
      h('p', { class: 'det-sub', text: [isNum(c.tier) ? 'Clan tier ' + n(c.tier) : null, c.kingdom ? (c.isMercenary ? 'mercenary for ' : 'vassal of ') + c.kingdom : null].filter(Boolean).join(' · ') }),
      h('div', { class: 'duo' },
        kv('Clan', [
          ['Renown', n(c.renown)], ['Influence', n(c.influence)],
          isNum(c.parties) ? ['Parties', n(c.parties) + (isNum(c.partyLimit) ? ' / ' + n(c.partyLimit) : '')] : null,
          isNum(c.companions) ? ['Companions', n(c.companions) + (isNum(c.companionLimit) ? ' / ' + n(c.companionLimit) : '')] : null,
          ['Fiefs', n(arr(snap.fiefs).length)]
        ]),
        kv('Finance', [
          ['Gold', n(hero.gold), 'gold'],
          isNum(p.wage) ? ['Wages per day', '−' + n(p.wage), 'gold'] : null,
          ws.length ? ['Workshops', n(wsProfit), 'gold', plural(ws.length, 'workshop', 'workshops')] : null,
          cv.length ? ['Caravans', n(sum(cv, function (x) { return x.gold; })), 'gold', plural(cv.length, 'caravan', 'caravans')] : null
        ])),
      section('Income', income.length ? rows(income) : empty('No workshops or caravans.')),
      section('Quests', quests.length ? rows(quests.map(function (q) {
        return row(txt(q.title), q.giver ? 'From ' + q.giver : null, isNum(q.daysLeft) ? n(q.daysLeft, 1) + ' days' : '', { rightCls: isNum(q.daysLeft) && q.daysLeft < 5 ? 'warn' : null });
      })) : empty('No active quests.'))
    ];
  }

  function partyDetail(snap) {
    var p = obj(snap.party);
    var army = typeof p.army === 'string' ? p.army : obj(p.army).name;
    return [
      h('h2', { class: 'det-title', text: 'Party' }),
      h('p', { class: 'det-sub', text: where(p) || '' }),
      h('div', { class: 'duo' },
        kv('Troops', [
          ['Total', n(p.troops) + (isNum(p.sizeLimit) ? ' / ' + n(p.sizeLimit) : '')],
          ['Healthy', n(p.healthy)], ['Wounded', n(p.wounded), p.wounded ? 'warn' : ''], ['Prisoners', n(p.prisoners)]
        ]),
        kv('Supplies', [
          ['Food', n(p.food, 1), null, isNum(p.foodChange) ? signed(p.foodChange, 1) + ' per day' : null],
          ['Days of food', n(p.foodDays), tone(p.foodDays, 4, 8)],
          ['Morale', n(p.morale), tone(p.morale, 30, 50)],
          isNum(p.wage) ? ['Wages per day', n(p.wage), 'gold'] : null,
          isNum(p.speed) ? ['Speed', n(p.speed, 1)] : null,
          army ? ['Army', army] : null
        ])),
      section('Roster', table([
        { label: 'Troop', cell: function (r) { return withSub(txt(r.name), (r.mounted ? 'mounted' : 'on foot') + (r.ranged ? ', ranged' : '')); } },
        { label: 'Tier', num: true, cell: function (r) { return n(r.tier); } },
        { label: 'Count', num: true, cell: function (r) { return n(r.count); } },
        { label: 'Wounded', num: true, cell: function (r) { return r.wounded ? n(r.wounded) : ''; } }
      ], arr(p.roster)))
    ];
  }

  function memberDetail(m, snap) {
    var skills = arr(m.skills);
    var heroSkills = m.isMain ? arr(obj(snap.hero).skills) : [];
    if (heroSkills.length > skills.length) skills = heroSkills;
    skills = skills.filter(function (s) { return isNum(s.value); }).slice().sort(function (a, b) { return b.value - a.value; });
    var focus = {}, hasFocus = Array.isArray(m.focus);
    arr(m.focus).forEach(function (f) { if (typeof f.name === 'string' && isNum(f.value)) focus[f.name] = f.value; });
    var top = Math.max(300, skills.length ? skills[0].value : 0);
    var status = m.prisoner ? 'Prisoner' : txt(m.settlement, txt(m.party, 'Travelling'));
    return [
      h('h2', { class: 'det-title', text: txt(m.name) }),
      h('p', { class: 'det-sub', text: memberRole(m) }),
      kv(null, [
        ['Level', n(m.level)], isNum(m.age) ? ['Age', n(m.age)] : null,
        isNum(m.hp) ? ['Health', n(m.hp) + (isNum(m.maxHp) ? ' / ' + n(m.maxHp) : ''), isNum(m.maxHp) && m.hp < m.maxHp * 0.5 ? 'warn' : null] : null,
        ['Where', status, m.prisoner ? 'down' : null]
      ]),
      section('Skills', skills.length ? rows(skills.map(function (s) {
        var name = txt(s.name);
        return h('li', null, h('div', { class: 'row skill' },
          h('span', { text: name }), meter(s.value / top, name),
          h('span', { class: 'row-right', text: n(s.value) }),
          hasFocus ? blocks(focus[name] || 0, 5) : h('span')));
      })) : empty(), hasFocus ? 'with focus points' : null),
      hasFocus ? null : h('p', { class: 'note', text: 'Focus points: ' + NO_DATA })
    ];
  }

  function fiefDetail(f) {
    function d(v, dv) { return [n(v), null, isNum(dv) ? signed(dv, 1) + ' / day' : null]; }
    var vil = arr(f.villages);
    return [
      h('h2', { class: 'det-title', text: txt(f.name) }),
      h('p', { class: 'det-sub', text: (f.type === 'town' ? 'Town' : f.type === 'castle' ? 'Castle' : 'Fief') + (f.underSiege ? ' · under siege' : '') }),
      h('div', { class: 'duo' },
        kv('State', [
          ['Prosperity'].concat(d(f.prosperity, f.prosperityChange)),
          ['Loyalty', n(f.loyalty), tone(f.loyalty, 25, 50), isNum(f.loyaltyChange) ? signed(f.loyaltyChange, 1) + ' / day' : null],
          ['Security', n(f.security), tone(f.security, 30, 45), isNum(f.securityChange) ? signed(f.securityChange, 1) + ' / day' : null],
          ['Food', n(f.food), f.foodChange < 0 ? 'warn' : '', isNum(f.foodChange) ? signed(f.foodChange, 1) + ' / day' : null]
        ]),
        kv('Defence', [
          ['Garrison', n(f.garrison)], ['Militia', n(f.militia)],
          ['Governor', txt(f.governor, 'none'), f.governor ? null : 'warn'],
          ['Building', txt(f.building, 'nothing'), f.building ? null : 'warn']
        ])),
      vil.length ? section('Villages', rows(vil.map(function (v) { return row(txt(v.name), v.state && v.state !== 'Normal' ? v.state : null, isNum(v.hearth) ? n(v.hearth) + ' hearth' : ''); }))) : null
    ];
  }

  // ------------------------------------------------------------ tab: sessions

  function battleStats(events) {
    var b = events.filter(function (e) { return e.type === 'battle'; });
    return {
      count: b.length,
      won: b.filter(function (x) { return x.result === 'won'; }).length,
      lost: b.filter(function (x) { return x.result === 'lost'; }).length,
      ownLoss: sum(b, function (x) { return obj(x.own).casualties; }),
      enemyLoss: sum(b, function (x) { return obj(x.enemy).casualties; }),
      died: sum(b, function (x) { return x.died; }),
      wounded: sum(b, function (x) { return x.woundedInBattle; })
    };
  }
  function ratio(w, l) {
    if (!w && !l) return '–';
    return w + ' : ' + l;
  }
  function winShare(w, l) { return w + l ? Math.round(100 * w / (w + l)) + '% won' : null; }

  function viewSessions() {
    if (!S.sessions.length) return h('div', { class: 'detail sec' }, empty('No sessions yet.'));
    if (!S.sessionId || !S.sessions.some(function (s) { return s.id === S.sessionId; })) S.sessionId = S.sessions[0].id;

    // Totaal over alle sessies: winst en verlies uit de samenvattingen, verliezen uit de geladen sessies.
    var tw = sum(S.sessions, function (s) { return s.won; }), tl = sum(S.sessions, function (s) { return s.lost; });
    var tb = sum(S.sessions, function (s) { return s.battles; });
    var played = sum(S.sessions, function (s) { return s.updatedAt - s.startedAt; });
    var firstDay = Math.min.apply(null, S.sessions.map(function (s) { return obj(s.start).day; }).filter(isNum));
    var lastDay = Math.max.apply(null, S.sessions.map(function (s) { return obj(s.end).day; }).filter(isNum));
    var loaded = S.sessions.filter(function (s) { return S.sessionData[s.id]; });
    var lossAll = battleStats([].concat.apply([], loaded.map(function (s) { return arr(obj(S.sessionData[s.id].session).events); })));
    var totals = kv('All sessions', [
      ['Sessions', n(S.sessions.length)],
      isFinite(firstDay) && isFinite(lastDay) ? ['Campaign days', n(lastDay - firstDay), null, 'day ' + n(firstDay) + ' to ' + n(lastDay)] : null,
      ['Time played', about(played) || '–'],
      ['Battles', n(tb), null, tw + ' won, ' + tl + ' lost'],
      ['Ratio', ratio(tw, tl), null, winShare(tw, tl)],
      ['Own casualties', n(lossAll.ownLoss), null, loaded.length < S.sessions.length ? loaded.length + ' of ' + S.sessions.length + ' sessions' : null]
    ]);

    var list = S.sessions.map(function (s) {
      var st = obj(s.start), en = obj(s.end);
      var days = isNum(st.day) && isNum(en.day) ? plural(Math.round(en.day - st.day), 'day', 'days') : null;
      return row(realDate(s.startedAt), [about(s.updatedAt - s.startedAt), days].filter(Boolean).join(' · '),
        isNum(s.battles) ? (s.won || 0) + '–' + (s.lost || 0) : '',
        { onclick: function () { S.sessionId = s.id; S.showAllBattles = false; render(); }, current: s.id === S.sessionId,
          rightSub: isNum(en.gold) && isNum(st.gold) ? signed(en.gold - st.gold) + ' gold' : null });
    });

    var detail = h('div', { class: 'detail', id: 'detail' });
    var data = S.sessionData[S.sessionId];
    if (data) fillSession(detail, data, S.sessions.filter(function (s) { return s.id === S.sessionId; })[0]);
    else {
      detail.appendChild(h('p', { class: 'loading', text: 'Loading…' }));
      loadSession(S.sessionId).then(function () { if (S.tab === 'sessions') render(); })
        .catch(function (e) { clear(detail); detail.appendChild(h('p', { class: 'error', text: e.message })); });
    }
    return h('div', { class: 'split' },
      h('div', null, totals, h('div', { class: 'box sec' }, rows([headRow('Sessions (' + S.sessions.length + ')')].concat(list))), loadMoreNote('Casualties')),
      detail);
  }

  var KIND = { FieldBattle: 'field battle', Siege: 'siege', SiegeOutside: 'siege', SallyOut: 'sally', Raid: 'raid', Hideout: 'hideout', Sea: 'naval battle' };

  function fillSession(root, data, summary) {
    var ses = obj(data.session), st = obj(ses.start), en = obj(obj(data.snapshot).key);
    var events = arr(ses.events);
    var bs = battleStats(events);
    var trades = events.filter(function (e) { return e.type === 'trade'; });
    var balance = sum(trades, function (t) { return (isNum(t.earned) ? t.earned : 0) - (isNum(t.spent) ? t.spent : 0); });
    var end = isNum(data.receivedAt) ? data.receivedAt : obj(summary).updatedAt;
    function line(label, f, digits, cls) {
      if (!isNum(st[f]) && !isNum(en[f])) return null;
      return [label, isNum(st[f]) && isNum(en[f]) ? signed(en[f] - st[f], digits) : '–', cls, n(st[f]) + ' → ' + n(en[f])];
    }
    var days = isNum(st.day) && isNum(en.day) ? en.day - st.day : null;

    root.appendChild(h('h2', { class: 'det-title', text: realDate(ses.startedAt) }));
    root.appendChild(h('p', { class: 'det-sub', text: [
      isNum(st.day) && isNum(en.day) ? 'Day ' + n(Math.floor(st.day)) + ' to ' + n(Math.floor(en.day)) : null,
      isNum(days) ? plural(Math.round(days), 'campaign day', 'campaign days') : null,
      about(end - ses.startedAt) ? about(end - ses.startedAt) + ' played' : null].filter(Boolean).join(' · ') }));

    root.appendChild(h('div', { class: 'duo' },
      kv('Progress', [line('Gold', 'gold', 0, 'gold'), line('Troops', 'troops'), line('Renown', 'renown', 1), line('Influence', 'influence', 1), line('Fiefs', 'fiefs'),
        trades.length ? ['Trade', signed(balance), 'gold', plural(trades.length, 'trade', 'trades')] : null]),
      kv('Battles', [
        ['Fought', n(bs.count)], ['Won', n(bs.won), bs.won ? 'up' : null], ['Lost', n(bs.lost), bs.lost ? 'down' : null],
        ['Ratio', ratio(bs.won, bs.lost), null, winShare(bs.won, bs.lost)],
        ['Own casualties', n(bs.ownLoss), null, bs.died ? n(bs.died) + ' killed in your party' : null],
        ['Enemy casualties', n(bs.enemyLoss)]
      ])));

    var battles = events.filter(function (e) { return e.type === 'battle'; }).reverse();
    if (battles.length) {
      var shown = S.showAllBattles ? battles : battles.slice(0, 3);
      root.appendChild(section('Battle results', h('div', { class: 'results' }, shown.map(resultBlock),
        battles.length > shown.length ? h('button', { class: 'btn btn-small', text: 'Show all ' + battles.length + ' battles', onclick: function () { S.showAllBattles = true; render(); } }) : null)));
    }
    root.appendChild(section('Log', logbook(events)));
  }

  function resultBlock(e) {
    var won = e.result === 'won', lost = e.result === 'lost';
    var own = obj(e.own), foe = obj(e.enemy);
    var gains = [];
    if (isNum(e.renown) && e.renown) gains.push('You gained ' + n(e.renown, 1) + ' renown.');
    if (isNum(e.influence) && e.influence) gains.push('You gained ' + n(e.influence, 1) + ' influence.');
    if (isNum(e.plunder) && e.plunder) gains.push('You took ' + n(e.plunder) + ' gold in loot.');
    if (isNum(e.died) && e.died) gains.push(plural(e.died, 'man', 'men') + ' of your party died' + (isNum(e.woundedInBattle) && e.woundedInBattle ? ', ' + n(e.woundedInBattle) + ' wounded.' : '.'));
    var opp = txt(foe.leader, txt(e.text, 'the enemy'));
    return h('article', { class: 'result' + (lost ? ' lost' : '') },
      h('div', { class: 'result-band' }, h('b', { text: won ? 'Victory' : lost ? 'Defeat' : 'Draw' }),
        h('span', { text: [won || lost ? 'against ' + opp : opp, KIND[e.kind] || null, e.settlement ? 'at ' + e.settlement : null, txt(e.date, dayLabel(e))].filter(Boolean).join(' · ') })),
      gains.length ? h('ul', { class: 'result-gain' }, gains.map(function (g) { return h('li', { text: g }); })) : null,
      h('div', { class: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, h('th', { text: 'Side' }), h('th', { class: 'n', text: 'Remaining' }), h('th', { class: 'n', text: 'Casualties' }))),
        h('tbody', null,
          h('tr', null, h('td', null, txt(own.leader, 'Your side')), h('td', { class: 'n', text: n(own.remaining) }), h('td', { class: 'n', text: n(own.casualties) })),
          h('tr', null, h('td', null, txt(foe.leader, 'Enemy')), h('td', { class: 'n', text: n(foe.remaining) }), h('td', { class: 'n', text: n(foe.casualties) }))))));
  }

  // ------------------------------------------------------------ logboek

  var CATS = [
    ['all', 'All', null],
    ['battle', 'Battles', ['battle']],
    ['trade', 'Trade', ['trade', 'crafted']],
    ['family', 'Family', ['birth', 'marriage', 'death', 'captured']],
    ['skills', 'Skills', ['level', 'skill', 'tier']],
    ['realm', 'Realm', ['war', 'peace', 'fiefGained', 'fiefLost']],
    ['other', 'Other', null]
  ];
  var CAT_TYPES = {};
  CATS.forEach(function (c) { (c[2] || []).forEach(function (t) { CAT_TYPES[t] = c[0]; }); });
  function catOf(e) { return CAT_TYPES[e.type] || 'other'; }

  function eventText(e) {
    var t = e.type;
    if (t === 'tournament') {
      var town = txt(ev(e, 'town'), '');
      if (ev(e, 'won') === false) return 'Tournament' + (town ? ' in ' + town : '') + (ev(e, 'winner') ? ' won by ' + ev(e, 'winner') : ' lost');
      return txt(e.text, 'Tournament won' + (town ? ' in ' + town : ''));
    }
    if (typeof e.text === 'string' && e.text) return e.text;
    if (t === 'skill') return txt(ev(e, 'hero'), 'Someone') + ': ' + txt(ev(e, 'skill'), 'skill') + ' reached ' + n(ev(e, 'value'));
    if (t === 'crafted') return 'Crafted: ' + txt(ev(e, 'item'), 'an item');
    if (t === 'birth') return txt(ev(e, 'hero'), 'A child') + ' was born';
    if (t === 'marriage') return txt(ev(e, 'a'), 'Someone') + ' married ' + txt(ev(e, 'b'), 'someone');
    if (t === 'death') return txt(ev(e, 'hero'), 'Someone') + ' has died';
    return txt(t, 'Event');
  }

  function eventDetail(e) {
    var bits = [];
    if (e.type === 'battle') {
      var own = obj(e.own), en = obj(e.enemy);
      if (e.settlement) bits.push('at ' + e.settlement);
      if (isNum(en.casualties)) bits.push('enemy lost ' + n(en.casualties));
      if (isNum(own.casualties)) bits.push('your side lost ' + n(own.casualties));
      if (isNum(e.renown) && e.renown) bits.push(signed(e.renown, 1) + ' renown');
      if (isNum(e.plunder) && e.plunder) bits.push(n(e.plunder) + ' gold loot');
    } else if (e.type === 'trade') {
      var top = arr(e.sold).slice(0, 3).map(function (l) { return n(l.count) + '× ' + txt(l.item); });
      if (top.length) bits.push('sold: ' + top.join(', '));
      var buy = arr(e.bought).slice(0, 3).map(function (l) { return n(l.count) + '× ' + txt(l.item); });
      if (buy.length) bits.push('bought: ' + buy.join(', '));
    } else if (e.type === 'crafted') {
      if (isNum(ev(e, 'value'))) bits.push('worth ' + n(ev(e, 'value')) + ' gold');
    } else if (e.type === 'birth') {
      var par = [ev(e, 'mother'), ev(e, 'father')].filter(function (x) { return typeof x === 'string' && x; });
      if (par.length) bits.push('child of ' + par.join(' and '));
    } else if (e.type === 'tournament') {
      if (ev(e, 'won') !== false && ev(e, 'prize')) bits.push('prize: ' + ev(e, 'prize'));
    } else if (e.type === 'captured' && ev(e, 'by')) bits.push('by ' + ev(e, 'by'));
    return bits.length ? h('small', { text: bits.join(' · ') }) : null;
  }

  function logItem(e, extraTag) {
    return h('li', null,
      h('div', { class: 'l-top' }, h('span', { text: eventText(e) }), h('span', { class: 'l-when', text: [extraTag, dayLabel(e)].filter(Boolean).join(' · ') })),
      eventDetail(e));
  }

  function logbook(events) {
    if (!events.length) return empty('Nothing notable recorded.');
    var counts = {};
    events.forEach(function (e) { var c = catOf(e); counts[c] = (counts[c] || 0) + 1; });
    if (S.logFilter !== 'all' && !counts[S.logFilter]) S.logFilter = 'all';
    var shown = events.filter(function (e) { return S.logFilter === 'all' || catOf(e) === S.logFilter; }).slice().reverse();
    return h('div', null,
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter the log' }, CATS.filter(function (c) { return c[0] === 'all' || counts[c[0]]; }).map(function (c) {
        return h('button', { class: 'plate-btn', type: 'button', 'aria-pressed': String(S.logFilter === c[0]), onclick: function () { S.logFilter = c[0]; render(); } },
          c[1], h('span', { class: 'c', text: '(' + (c[0] === 'all' ? events.length : counts[c[0]]) + ')' }));
      })),
      h('ul', { class: 'log' }, shown.map(function (e) { return logItem(e, txt(e.date, '')); })));
  }

  // ------------------------------------------------------------ tab: realm

  function viewRealm(snap) {
    var wi = warInfo(snap), k = wi.kingdom;
    var rel = obj(snap.relations), hasRel = has(snap.relations);
    var friends = arr(rel.friends).slice(0, 10), enemies = arr(rel.enemies).slice(0, 10);
    var policies = strs(snap.policies), decisions = strs(snap.decisions);
    var prisoners = arr(snap.prisonerHeroes);
    var role = k.isRuler ? 'Ruler' : obj(snap.clan).isMercenary ? 'Mercenary' : k.name ? 'Vassal' : null;

    var left = h('div', { class: 'detail' },
      h('h2', { class: 'det-title', text: txt(k.name, 'No kingdom') }),
      h('p', { class: 'det-sub', text: k.name ? [role, k.ruler ? 'ruled by ' + k.ruler : null].filter(Boolean).join(' · ') : 'Your clan does not belong to a kingdom.' }),
      k.name ? kv(null, [['Ruler', txt(k.ruler)], k.rulingClan ? ['Ruling clan', k.rulingClan] : null, ['Clans', n(k.clans)], ['Fiefs', n(k.fiefs)], ['Strength', n(k.strength)], ['Armies', n(k.armies)]]) : null,
      section('Policies', has(snap.policies) ? (policies.length ? rows(policies.map(function (p) { return row(p); })) : empty('No policies in force.')) : empty(), policies.length ? '(' + policies.length + ')' : null),
      section('Decisions', has(snap.decisions) ? (decisions.length ? rows(decisions.map(function (d) { return row(d, null, null, { mark: h('span', { class: 'mark warn', role: 'img', 'aria-label': 'Open', text: '!' }) }); })) : empty('No open decisions.')) : empty()),
      section('Prisoners', has(snap.prisonerHeroes) ? (prisoners.length ? rows(prisoners.map(function (p) { return row(txt(p.name), p.faction || null); })) : empty('No lords held prisoner.')) : empty()));

    var mineTable = wi.mine.length ? table([
      { label: 'Faction', cell: function (r) { return withSub(txt(r.name), r.ruler); } },
      { label: 'Fiefs', num: true, cell: function (r) { return n(r.fiefs); } },
      { label: 'Armies', num: true, cell: function (r) { return n(r.armies); } },
      { label: 'Strength', num: true, cell: function (r) { return n(r.strength); }, tone: function (r) { return isNum(r.strength) && isNum(k.strength) && r.strength > k.strength * 1.25 ? 'warn' : ''; } }
    ], (k.name ? [{ name: k.name + ' (you)', ruler: k.ruler, fiefs: k.fiefs, strength: k.strength, armies: k.armies }] : []).concat(wi.mine))
      : empty(k.name ? 'No wars. ' + k.name + ' is at peace.' : 'No wars.');

    function relRows(list, cls) {
      return rows(list.map(function (r) { return row(txt(r.name), r.faction || null, isNum(r.value) ? signed(r.value) : '', { rightCls: cls }); }));
    }
    var right = h('div', { class: 'detail' },
      section('Wars', mineTable),
      section('Wars elsewhere', wi.hasPairs ? (wi.others.length ? rows(wi.others.map(function (w) { return row(w.a + ' – ' + w.b); })) : empty('No other wars.')) : empty()),
      section('Relations', hasRel ? h('div', { class: 'duo' },
        h('div', null, h('div', { class: 'kv-h', text: 'Friends' }), friends.length ? relRows(friends, 'up') : empty('None.')),
        h('div', null, h('div', { class: 'kv-h', text: 'Enemies' }), enemies.length ? relRows(enemies, 'down') : empty('None.'))) : empty()));
    return h('div', { class: 'cols' }, left, right);
  }

  // ------------------------------------------------------------ tab: family

  function viewFamily(snap) {
    var all = arr(snap.members).filter(function (m) { return !m.isCompanion; });
    var adults = all.filter(function (m) { return !m.isChild; }), kids = all.filter(function (m) { return m.isChild; });
    function memberRow(m) {
      var sub = [isNum(m.age) ? n(m.age) + ' years' : null, m.isMain ? 'you' : null, !m.isChild && isNum(m.level) ? 'level ' + n(m.level) : null].filter(Boolean).join(' · ');
      return row(txt(m.name), sub, m.prisoner ? 'prisoner' : txt(m.settlement, txt(m.party, '')), { rightCls: m.prisoner ? 'down' : null });
    }
    var list = [];
    if (adults.length) list = list.concat([headRow('Family (' + adults.length + ')')], adults.map(memberRow));
    if (kids.length) list = list.concat([headRow('Children (' + kids.length + ')')], kids.map(memberRow));
    if (!list.length) list.push(row('No family members known.'));

    // Tijdlijn uit alle geladen sessies: geboorte, huwelijk, overlijden.
    var seen = {}, items = [];
    Object.keys(S.sessionData).forEach(function (id) {
      arr(obj(obj(S.sessionData[id]).session).events).forEach(function (e) {
        if (e.type !== 'birth' && e.type !== 'marriage' && e.type !== 'death') return;
        var key = e.type + '|' + e.day + '|' + eventText(e);
        if (seen[key]) return;
        seen[key] = true; items.push(e);
      });
    });
    items.sort(function (a, b) { return (isNum(b.day) ? b.day : 0) - (isNum(a.day) ? a.day : 0); });
    var label = { birth: 'born', marriage: 'married', death: 'died' };
    var timeline = items.length ? h('ul', { class: 'log' }, items.map(function (e) { return logItem(e, label[e.type] + (e.date ? ' · ' + e.date : '')); }))
      : empty('No births, marriages or deaths recorded yet. They appear here once the mod reports them.');
    return h('div', { class: 'split' }, h('div', { class: 'box' }, rows(list)),
      h('div', { class: 'detail' }, h('h2', { class: 'det-title', text: 'Family timeline' }),
        h('p', { class: 'det-sub', text: 'Births, marriages and deaths in your clan' }), timeline, loadMoreNote('Events')));
  }

  // ------------------------------------------------------------ tab: plans

  function viewPlan(snap) {
    var status = h('span', { class: 'muted', role: 'status', text: '' });
    var area = h('textarea', { 'aria-label': 'Notes for your next session', maxlength: '20000', placeholder: 'What will you do next time?' });
    area.value = S.notes;
    var save = h('button', { class: 'btn btn-ok', type: 'button', text: 'Save', onclick: function () {
      save.disabled = true; status.textContent = 'Saving…';
      api('/v1/notes', { method: 'PUT', body: { notes: area.value } })
        .then(function () { S.notes = area.value; status.textContent = 'Saved.'; })
        .catch(function (e) { status.textContent = 'Not saved: ' + e.message; })
        .then(function () { save.disabled = false; });
    } });
    var decisions = strs(snap.decisions), quests = arr(snap.quests);
    return h('div', { class: 'cols' },
      h('div', { class: 'detail' }, h('h2', { class: 'det-title', text: 'Next moves' }),
        h('p', { class: 'det-sub', text: 'Only visible to you' }), area, h('div', { class: 'actions' }, save, status)),
      h('div', { class: 'detail' },
        section('Attention', rows(alertRows(snap, false))),
        decisions.length ? section('Open decisions', rows(decisions.map(function (d) { return row(d); }))) : null,
        section('Quests', quests.length ? rows(quests.map(function (q) {
          return row(txt(q.title), q.giver ? 'From ' + q.giver : null, isNum(q.daysLeft) ? n(q.daysLeft, 1) + ' days' : '', { rightCls: isNum(q.daysLeft) && q.daysLeft < 5 ? 'warn' : null });
        })) : empty('No active quests.'))));
  }

  // ------------------------------------------------------------ tab: history

  var METRICS = [
    { id: 'gold', label: 'Gold and net worth', series: [['gold', 'Gold'], ['netWorth', 'Net worth'], ['bank', 'Bank']] },
    { id: 'troops', label: 'Troops', series: [['troops', 'Troops']] },
    { id: 'renown', label: 'Renown', series: [['renown', 'Renown']] },
    { id: 'influence', label: 'Influence', series: [['influence', 'Influence']] },
    { id: 'income', label: 'Income', series: [['workshopIncome', 'Workshops'], ['caravanGold', 'Caravans']] },
    { id: 'wage', label: 'Wages', series: [['wage', 'Wages per day']] },
    { id: 'food', label: 'Food', series: [['food', 'Food']] },
    { id: 'morale', label: 'Morale', series: [['morale', 'Morale']] },
    { id: 'prosperity', label: 'Prosperity', series: [['prosperity', 'Prosperity']] },
    { id: 'fiefs', label: 'Per fief', fief: true }
  ];
  var MAX_EXTRA = 10;

  // Alle punten: sessie-eindes uit de lijst, plus reeks en stand van elke geladen sessie.
  function historyPoints() {
    var map = {};
    function add(p) {
      p = obj(p);
      if (!isNum(p.day)) return;
      var k = Math.round(p.day * 10);
      var cur = map[k] || {};
      Object.keys(p).forEach(function (f) { if (!has(cur[f])) cur[f] = p[f]; });
      map[k] = cur;
    }
    Object.keys(S.sessionData).forEach(function (id) {
      var d = obj(S.sessionData[id]);
      arr(obj(d.session).series).forEach(add);
      add(obj(d.snapshot).key);
    });
    S.sessions.forEach(function (s) { add(s.start); add(s.end); });
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return a.day - b.day; });
  }
  function extraKeys(points) {
    var keys = [];
    points.forEach(function (p) {
      Object.keys(obj(p.extra)).forEach(function (k) { if (keys.indexOf(k) < 0 && keys.length < MAX_EXTRA && isNum(p.extra[k])) keys.push(k); });
    });
    return keys;
  }
  function fiefNames(points) {
    var names = [];
    points.forEach(function (p) { arr(p.fiefStats).forEach(function (f) { if (typeof f.name === 'string' && names.indexOf(f.name) < 0) names.push(f.name); }); });
    return names;
  }

  function viewHistory() {
    var points = historyPoints();
    var extras = extraKeys(points);
    var metrics = METRICS.concat(extras.map(function (k, i) { return { id: 'x' + i, label: k, series: [[k, k]], extra: true }; }));
    var m = metrics.filter(function (x) { return x.id === S.metric; })[0] || metrics[0];
    S.metric = m.id;

    var plates = h('div', { class: 'plates', role: 'group', 'aria-label': 'Choose a chart' }, metrics.map(function (x) {
      return h('button', { class: 'plate-btn', type: 'button', 'aria-pressed': String(x.id === m.id), text: x.label, onclick: function () { S.metric = x.id; render(); } });
    }));

    var body = [];
    if (m.fief) {
      var names = fiefNames(points);
      if (!names.length) body.push(empty('No data yet. Newer versions of the mod record prosperity and loyalty per fief every three days.'));
      else {
        if (names.indexOf(S.fief) < 0) S.fief = names[0];
        body.push(h('div', { class: 'plates', role: 'group', 'aria-label': 'Choose a fief' }, names.map(function (nm) {
          return h('button', { class: 'plate-btn', type: 'button', 'aria-pressed': String(nm === S.fief), text: nm, onclick: function () { S.fief = nm; render(); } });
        })));
        var fiefGet = function (f) { return function (p) { var x = arr(p.fiefStats).filter(function (s) { return s.name === S.fief; })[0]; return x ? x[f] : undefined; }; };
        body.push(chartBox(S.fief + ': prosperity', points, [{ label: 'Prosperity', get: fiefGet('prosperity') }]));
        body.push(chartBox(S.fief + ': loyalty', points, [{ label: 'Loyalty', get: fiefGet('loyalty') }]));
      }
    } else {
      var series = m.series.map(function (s) {
        return { label: s[1], get: m.extra ? function (p) { return obj(p.extra)[s[0]]; } : function (p) { return p[s[0]]; } };
      });
      body.push(chartBox(m.label, points, series));
    }
    return h('div', { class: 'detail sec' }, plates, body, loadMoreNote('Points'));
  }

  function chartBox(title, points, series) {
    var withData = series.map(function (s) {
      return { label: s.label, pts: points.filter(function (p) { return isNum(s.get(p)); }).map(function (p) { return { day: p.day, v: s.get(p) }; }) };
    });
    var drawn = withData.filter(function (s) { return s.pts.length >= 2; });
    var missing = withData.filter(function (s) { return s.pts.length < 2; });
    var box = h('div', { class: 'chart-box' }, h('h2', { class: 'det-title', text: title }));
    if (!drawn.length) { box.appendChild(empty('No data yet. After a few days in the game a line appears here.')); return box; }
    var CLS = ['', 'alt', 'alt2'];
    drawn.forEach(function (s, i) { s.cls = i < CLS.length ? CLS[i] : 'alt2'; });
    box.appendChild(chart(drawn, title));
    box.appendChild(h('ul', { class: 'legend' },
      drawn.length > 1 || missing.length ? drawn.map(function (s) { var last = s.pts[s.pts.length - 1]; return h('li', null, h('span', { class: 'key ' + s.cls }), s.label + ' ' + n(last.v)); }) : null,
      missing.map(function (s) { return h('li', { class: 'muted', text: s.label + ': no data yet' }); })));
    return box;
  }

  // Breedte volgt het scherm, zodat 13 pixels tekst ook op een telefoon 13 pixels blijft.
  function chartWidth() {
    var w = Math.min(document.documentElement.clientWidth, 1240) - 32 - 30;
    return Math.max(280, Math.round(w));
  }

  function chart(list, title) {
    var W = chartWidth(), H = W < 600 ? 220 : 300, R = 14, T = 12, B = 26;
    var all = [].concat.apply([], list.map(function (s) { return s.pts; }));
    var xs = all.map(function (p) { return p.day; }), ys = all.map(function (p) { return p.v; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    if (x1 === x0) x1 = x0 + 1;
    var pad = (y1 - y0) * 0.1 || Math.max(1, Math.abs(y1) * 0.1);
    var lo = y0 - pad, hi = y1 + pad;
    var L = Math.max(36, 8 + 7.5 * Math.max(n(y0).length, n(y1).length));
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    function Y(v) { return T + (1 - (v - lo) / (hi - lo)) * (H - T - B); }
    var root = svg('svg', { class: 'chart', viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': title + ', day ' + n(x0) + ' to day ' + n(x1) + '. ' + list.map(function (s) { return s.label + ' now ' + n(s.pts[s.pts.length - 1].v); }).join(', ') });
    [0, 0.5, 1].forEach(function (f) {
      var v = y0 + f * (y1 - y0), y = Y(v);
      root.appendChild(svg('line', { class: 'grid', x1: L, x2: W - R, y1: y, y2: y }));
      root.appendChild(svg('text', { x: L - 6, y: y + 4, 'text-anchor': 'end' }, n(v)));
    });
    root.appendChild(svg('text', { x: L, y: H - 6 }, 'day ' + n(x0)));
    root.appendChild(svg('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, 'day ' + n(x1)));
    list.forEach(function (s) {
      var d = s.pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.day).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
      root.appendChild(svg('path', { class: 'line ' + s.cls, d: d }));
      var last = s.pts[s.pts.length - 1];
      root.appendChild(svg('circle', { class: 'dot ' + s.cls, cx: X(last.day).toFixed(1), cy: Y(last.v).toFixed(1), r: 4 }));
    });
    return root;
  }

  var lastW = 0;
  window.addEventListener('resize', function () {
    var w = document.documentElement.clientWidth;
    if (S.tab === 'history' && S.data && Math.abs(w - lastW) > 40) { lastW = w; render(); }
  });

  // ------------------------------------------------------------ go

  lastW = document.documentElement.clientWidth;
  if (DEMO || store.get('bs.token')) start();
  else showLogin('');
})();
