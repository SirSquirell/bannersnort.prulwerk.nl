// bannersnort: pagina. Geen afhankelijkheden, geen build.
//
// Veiligheidsregel voor dit bestand: alles wat uit het spel komt (namen van clans, helden,
// steden, quests) is door een speler te beïnvloeden. Het gaat daarom uitsluitend via
// textContent de pagina in, nooit via innerHTML.
(function () {
  'use strict';

  var API = (window.BANNERSNORT && window.BANNERSNORT.api || '').replace(/\/+$/, '');
  var DEMO = new URLSearchParams(location.search).has('demo');
  var app = document.getElementById('app');
  var topRight = document.getElementById('top-right');
  var nf = new Intl.NumberFormat('nl-NL');

  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* privévenster */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* idem */ } }
  };

  var S = { tab: 'nu', data: null, lastUploadAt: 0, sessions: [], sessionId: null, sessionData: {}, notes: '', metric: 'gold', demo: null };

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

  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function n(v, digits) {
    if (!isNum(v)) return '–';
    return digits ? v.toLocaleString('nl-NL', { maximumFractionDigits: digits }) : nf.format(Math.round(v));
  }
  function signed(v, digits) { return isNum(v) ? (v > 0 ? '+' : '') + n(v, digits) : '–'; }
  function txt(v, fallback) { return typeof v === 'string' && v ? v : (fallback || '–'); }
  function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function obj(v) { return v && typeof v === 'object' ? v : {}; }

  function ago(unix) {
    if (!isNum(unix) || !unix) return 'onbekend';
    var s = Math.max(0, Math.floor(Date.now() / 1000) - unix);
    if (s < 90) return 'zojuist';
    if (s < 3600) return Math.round(s / 60) + ' minuten geleden';
    if (s < 172800) return Math.round(s / 3600) + ' uur geleden';
    return Math.round(s / 86400) + ' dagen geleden';
  }
  function realDate(unix) {
    if (!isNum(unix) || !unix) return '–';
    return new Date(unix * 1000).toLocaleString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }
  function duration(sec) {
    if (!isNum(sec) || sec < 60) return 'minder dan een minuut';
    var m = Math.round(sec / 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' u ' + (m % 60) + ' min';
  }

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
          if (res.status === 401 && !opts.noAuth) { store.del('bs.token'); showLogin('je inlog is verlopen. log opnieuw in.'); throw new Error('401'); }
          if (!res.ok) throw new Error(body.error || ('fout ' + res.status));
          return body;
        });
      });
  }

  function demoApi(path, opts) {
    var load = S.demo ? Promise.resolve(S.demo) : fetch('demo.json').then(function (r) { return r.json(); }).then(function (d) { S.demo = d; return d; });
    return load.then(function (d) {
      if (path === '/v1/state') return { lastUploadAt: d.lastUploadAt, data: d.data };
      if (path === '/v1/sessions') return { sessions: d.sessions };
      if (path.indexOf('/v1/session?') === 0) return { data: d.data };
      if (path === '/v1/notes') { if (opts && opts.method === 'PUT') d.notes = opts.body.notes; return { notes: d.notes || '' }; }
      return {};
    });
  }

  // ------------------------------------------------------------ inloggen

  function pageFromHash() {
    var m = /c=([A-Za-z0-9]{16})/.exec(location.hash);
    return m ? m[1].toUpperCase() : (store.get('bs.page') || '');
  }

  function showLogin(message) {
    clear(topRight);
    clear(app);
    var err = h('p', { class: 'error', role: 'alert', text: message || '' });
    var page = h('input', { id: 'page', name: 'page', autocomplete: 'username', autocapitalize: 'characters', spellcheck: 'false', maxlength: '16', value: pageFromHash() });
    var pass = h('input', { id: 'pass', name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '200' });
    var btn = h('button', { class: 'btn btn-primary', type: 'submit', text: 'inloggen' });
    var form = h('form', { class: 'login', onsubmit: function (e) {
      e.preventDefault();
      err.textContent = '';
      if (!API) { err.textContent = 'de opslagdienst is nog niet gekoppeld aan deze pagina.'; return; }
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
      h('h1', { text: 'bannersnort' }),
      h('p', { class: 'lede', text: 'de stand van je bannerlord-clan, voor als je niet achter het spel zit. de paginacode en het wachtwoord staan in het configbestand van de mod.' }),
      h('label', { class: 'field' }, h('span', { class: 'label', text: 'paginacode' }), page),
      h('label', { class: 'field' }, h('span', { class: 'label', text: 'wachtwoord' }), pass),
      err, btn);
    app.appendChild(form);
    (page.value ? pass : page).focus();
  }

  function logout() { store.del('bs.token'); showLogin(''); }

  // ------------------------------------------------------------ start

  function start() {
    clear(app);
    app.appendChild(h('p', { class: 'meta', text: 'laden…' }));
    Promise.all([api('/v1/state'), api('/v1/sessions'), api('/v1/notes')]).then(function (r) {
      S.data = r[0].data || null;
      S.lastUploadAt = r[0].lastUploadAt || 0;
      S.sessions = arr(r[1].sessions);
      S.notes = typeof r[2].notes === 'string' ? r[2].notes : '';
      if (S.data) { S.sessionId = obj(S.data.session).id; S.sessionData[S.sessionId] = S.data; }
      render();
    }).catch(function (e) {
      if (e.message === '401') return;
      clear(app);
      app.appendChild(h('p', { class: 'error', text: 'laden mislukt: ' + e.message }));
    });
  }

  function render() {
    clear(topRight);
    if (!DEMO) topRight.appendChild(h('button', { class: 'btn btn-small', onclick: logout, text: 'uitloggen' }));
    clear(app);
    if (DEMO) app.appendChild(h('p', { class: 'banner', text: 'voorbeelddata. dit is geen echte campagne.' }));

    if (!S.data) {
      app.appendChild(h('h1', { text: 'nog niets binnen' }));
      app.appendChild(h('p', { class: 'lede', text: 'de mod heeft nog niets geüpload. start een campagne met bannersnort aan en kom dan terug.' }));
      return;
    }
    var snap = obj(S.data.snapshot), key = obj(snap.key);
    app.appendChild(h('h1', { text: txt(obj(snap.clan).name, 'je clan') }));
    app.appendChild(h('p', { class: 'meta', text:
      txt(obj(snap.hero).name, '') + ' · ' + txt(key.date, 'dag ' + n(key.day)) + ' · bijgewerkt ' + ago(S.lastUploadAt) }));

    var tabs = [['nu', 'nu'], ['sessies', 'sessies'], ['plannen', 'plannen'], ['historie', 'historie']];
    app.appendChild(h('div', { class: 'tabs', role: 'tablist' }, tabs.map(function (t) {
      return h('button', { class: 'tab', role: 'tab', 'aria-selected': String(S.tab === t[0]), text: t[1], onclick: function () { S.tab = t[0]; render(); } });
    })));
    var view = { nu: viewNow, sessies: viewSessions, plannen: viewPlan, historie: viewHistory }[S.tab];
    app.appendChild(view(snap));
  }

  // ------------------------------------------------------------ onderdelen

  function tile(label, value, detail) {
    return h('div', { class: 'tile' }, h('div', { class: 'label', text: label }), h('div', { class: 'v', text: value }), detail ? h('div', { class: 'd', text: detail }) : null);
  }
  function card(title, body, wide) {
    return h('section', { class: 'card' + (wide ? ' wide' : '') }, h('h2', { text: title }), body);
  }
  function table(cols, rows) {
    if (!rows.length) return h('p', { class: 'empty', text: 'niets.' });
    return h('div', { class: 'scroll' }, h('table', null,
      h('thead', null, h('tr', null, cols.map(function (c) { return h('th', { class: c.num ? 'n' : null, text: c.label }); }))),
      h('tbody', null, rows.map(function (r) {
        return h('tr', null, cols.map(function (c) {
          var cell = c.cell(r);
          var td = h('td', { class: (c.num ? 'n ' : '') + (c.tone ? (c.tone(r) || '') : '') });
          append(td, cell);
          return td;
        }));
      }))));
  }
  function withSub(main, sub) { return [main, sub ? h('small', { text: sub }) : null]; }

  function alerts(snap) {
    var out = [], p = obj(snap.party);
    function add(level, text) { out.push({ level: level, text: text }); }
    if (isNum(p.foodDays) && p.foodDays <= 3) add('bad', 'je party heeft nog voor ' + n(p.foodDays) + ' dagen voedsel.');
    else if (isNum(p.foodDays) && p.foodDays <= 7) add('warn', 'je party heeft nog voor ' + n(p.foodDays) + ' dagen voedsel.');
    if (isNum(p.morale) && p.morale < 30) add('bad', 'moraal van je party is ' + n(p.morale) + '.');
    if (isNum(p.wounded) && isNum(p.troops) && p.troops > 0 && p.wounded / p.troops > 0.3) add('warn', n(p.wounded) + ' van je ' + n(p.troops) + ' man zijn gewond.');
    arr(snap.fiefs).forEach(function (f) {
      var name = txt(f.name);
      if (f.underSiege) add('bad', name + ' wordt belegerd.');
      if (isNum(f.loyalty) && f.loyalty < 25) add('bad', 'loyaliteit in ' + name + ' is ' + n(f.loyalty) + ' (' + signed(f.loyaltyChange, 1) + ' per dag). opstand dreigt.');
      else if (isNum(f.loyalty) && f.loyalty < 50 && f.loyaltyChange < 0) add('warn', 'loyaliteit in ' + name + ' zakt: ' + n(f.loyalty) + ' (' + signed(f.loyaltyChange, 1) + ' per dag).');
      if (isNum(f.food) && isNum(f.foodChange) && f.foodChange < 0) {
        var days = f.food / -f.foodChange;
        if (days < 10) add(days < 4 ? 'bad' : 'warn', 'voedsel in ' + name + ' is op over ' + n(days) + ' dagen.');
      }
      if (isNum(f.security) && f.security < 30) add('warn', 'veiligheid in ' + name + ' is ' + n(f.security) + '.');
      if (!f.governor) add('warn', name + ' heeft geen gouverneur.');
      if (!f.building) add('warn', 'er wordt niets gebouwd in ' + name + '.');
    });
    arr(snap.members).forEach(function (m) {
      if (m.prisoner) add('bad', txt(m.name) + ' zit gevangen.');
    });
    arr(snap.quests).forEach(function (q) {
      if (isNum(q.daysLeft) && q.daysLeft < 5) add('warn', 'quest "' + txt(q.title) + '" verloopt over ' + n(q.daysLeft, 1) + ' dagen.');
    });
    var k = obj(snap.kingdom);
    arr(snap.wars).forEach(function (w) {
      if (isNum(w.strength) && isNum(k.strength) && w.strength > k.strength * 1.25) add('warn', txt(w.name) + ' is duidelijk sterker dan jouw koninkrijk (' + n(w.strength) + ' tegen ' + n(k.strength) + ').');
    });
    out.sort(function (a, b) { return (a.level === 'bad' ? 0 : 1) - (b.level === 'bad' ? 0 : 1); });
    return out;
  }

  function alertList(snap) {
    var list = alerts(snap);
    if (!list.length) return h('p', { class: 'empty', text: 'niets dat aandacht vraagt.' });
    return h('ul', { class: 'alerts' }, list.map(function (a) {
      return h('li', { class: a.level }, h('span', { class: 'tag', text: a.level === 'bad' ? 'nu' : 'let op' }), h('span', { text: a.text }));
    }));
  }

  // ------------------------------------------------------------ tab: nu

  function viewNow(snap) {
    var p = obj(snap.party), c = obj(snap.clan), hero = obj(snap.hero), k = obj(snap.kingdom);
    var where = p.inSettlement ? 'in ' + p.inSettlement : (p.lastSettlement ? 'laatst in ' + p.lastSettlement : null);
    var root = h('div', null,
      h('div', { class: 'tiles' },
        tile('goud', n(hero.gold)),
        tile('troepen', n(p.troops), isNum(p.sizeLimit) ? 'van ' + n(p.sizeLimit) + ' · ' + n(p.wounded) + ' gewond' : null),
        tile('voedsel', isNum(p.foodDays) ? n(p.foodDays) + ' d' : '–', isNum(p.foodChange) ? signed(p.foodChange, 1) + ' per dag' : null),
        tile('moraal', n(p.morale)),
        tile('renown', n(c.renown), 'tier ' + n(c.tier)),
        tile('influence', n(c.influence)),
        tile('loon', n(p.wage), 'per dag'),
        tile('level', n(hero.level), where)),
      h('div', { class: 'grid' },
        card('aandacht', alertList(snap), true),
        card('fiefs', fiefTable(snap), true),
        card('party', table([
          { label: 'troep', cell: function (r) { return withSub(txt(r.name), (r.mounted ? 'bereden' : 'te voet') + (r.ranged ? ', afstand' : '')); } },
          { label: 'tier', num: true, cell: function (r) { return n(r.tier); } },
          { label: 'aantal', num: true, cell: function (r) { return n(r.count); } },
          { label: 'gewond', num: true, cell: function (r) { return r.wounded ? n(r.wounded) : ''; } }
        ], arr(p.roster))),
        card('clan', table([
          { label: 'naam', cell: function (r) { return withSub(txt(r.name), memberRole(r)); } },
          { label: 'waar', cell: function (r) { return r.prisoner ? 'gevangen' : txt(r.settlement || r.party, 'onderweg'); }, tone: function (r) { return r.prisoner ? 't-bad' : ''; } },
          { label: 'level', num: true, cell: function (r) { return n(r.level); } }
        ], arr(snap.members).filter(function (m) { return !m.isChild; }))),
        card('oorlogen', warTable(snap, k)),
        card('inkomsten', table([
          { label: 'wat', cell: function (r) { return withSub(r.label, r.sub); } },
          { label: 'goud', num: true, cell: function (r) { return n(r.gold); } }
        ], arr(snap.workshops).map(function (w) { return { label: txt(w.type), sub: 'workshop in ' + txt(w.town), gold: w.profit }; })
          .concat(arr(snap.caravans).map(function (cv) { return { label: txt(cv.name, 'karavaan'), sub: cv.target ? 'onderweg naar ' + cv.target : 'karavaan', gold: cv.gold }; })))),
        card('quests', table([
          { label: 'quest', cell: function (r) { return withSub(txt(r.title), r.giver ? 'van ' + r.giver : null); } },
          { label: 'dagen', num: true, cell: function (r) { return isNum(r.daysLeft) ? n(r.daysLeft, 1) : ''; }, tone: function (r) { return isNum(r.daysLeft) && r.daysLeft < 5 ? 't-warn' : ''; } }
        ], arr(snap.quests)))));
    return root;
  }

  function memberRole(m) {
    var bits = [];
    if (m.isMain) bits.push('jij');
    else if (m.isCompanion) bits.push('companion');
    else bits.push('familie');
    if (m.governorOf) bits.push('gouverneur van ' + m.governorOf);
    else if (m.leadsParty && !m.isMain) bits.push('leidt een party');
    var skills = arr(m.skills).slice(0, 2).map(function (s) { return txt(s.name) + ' ' + n(s.value); });
    if (skills.length) bits.push(skills.join(', '));
    return bits.join(' · ');
  }

  function fiefTable(snap) {
    function tone(v, bad, warn) { return function (r) { var x = r[v]; return !isNum(x) ? '' : x < bad ? 't-bad' : x < warn ? 't-warn' : ''; }; }
    function withDelta(v, d) { return function (r) { return withSub(n(r[v]), isNum(r[d]) ? signed(r[d], 1) + '/d' : null); }; }
    return table([
      { label: 'naam', cell: function (r) { return withSub(txt(r.name), (r.type === 'town' ? 'stad' : 'kasteel') + (r.governor ? ' · ' + r.governor : ' · geen gouverneur')); } },
      { label: 'welvaart', num: true, cell: withDelta('prosperity', 'prosperityChange') },
      { label: 'loyaliteit', num: true, cell: withDelta('loyalty', 'loyaltyChange'), tone: tone('loyalty', 25, 50) },
      { label: 'veiligheid', num: true, cell: withDelta('security', 'securityChange'), tone: tone('security', 30, 45) },
      { label: 'voedsel', num: true, cell: withDelta('food', 'foodChange'), tone: function (r) { return r.foodChange < 0 ? 't-warn' : ''; } },
      { label: 'garnizoen', num: true, cell: function (r) { return withSub(n(r.garrison), isNum(r.militia) ? n(r.militia) + ' militie' : null); } },
      { label: 'bouwt', cell: function (r) { return txt(r.building, 'niets'); }, tone: function (r) { return r.building ? '' : 't-warn'; } }
    ], arr(snap.fiefs));
  }

  function warTable(snap, k) {
    var wars = arr(snap.wars);
    if (!wars.length) return h('p', { class: 'empty', text: k.name ? 'geen oorlogen. ' + k.name + ' heeft vrede.' : 'geen oorlogen.' });
    var rows = (k.name ? [{ name: k.name + ' (jij)', ruler: k.ruler, fiefs: k.fiefs, strength: k.strength, armies: k.armies }] : []).concat(wars);
    return table([
      { label: 'factie', cell: function (r) { return withSub(txt(r.name), r.ruler); } },
      { label: 'fiefs', num: true, cell: function (r) { return n(r.fiefs); } },
      { label: 'legers', num: true, cell: function (r) { return n(r.armies); } },
      { label: 'sterkte', num: true, cell: function (r) { return n(r.strength); } }
    ], rows);
  }

  // ------------------------------------------------------------ tab: sessies

  function viewSessions() {
    if (!S.sessions.length) return h('p', { class: 'empty', text: 'nog geen sessies.' });
    if (!S.sessionId) S.sessionId = S.sessions[0].id;
    var detail = h('div', null);
    var list = h('div', { class: 'slist' }, S.sessions.map(function (s) {
      var st = obj(s.start), en = obj(s.end);
      return h('button', { class: 'sitem', 'aria-current': String(s.id === S.sessionId), onclick: function () { S.sessionId = s.id; render(); } },
        h('b', { text: realDate(s.startedAt) }),
        h('span', { class: 'meta', text: duration(s.updatedAt - s.startedAt) + ' · ' + n(s.battles) + ' gevechten · ' + signed(en.gold - st.gold) + ' goud' }));
    }));
    var data = S.sessionData[S.sessionId];
    if (data) fillSession(detail, data);
    else {
      detail.appendChild(h('p', { class: 'meta', text: 'laden…' }));
      api('/v1/session?id=' + encodeURIComponent(S.sessionId)).then(function (r) { S.sessionData[S.sessionId] = r.data; if (S.tab === 'sessies') render(); })
        .catch(function (e) { clear(detail); detail.appendChild(h('p', { class: 'error', text: e.message })); });
    }
    return h('div', { class: 'sessions' }, list, detail);
  }

  function fillSession(root, data) {
    var ses = obj(data.session), st = obj(ses.start), en = obj(obj(data.snapshot).key);
    var events = arr(ses.events);
    var battles = events.filter(function (e) { return e.type === 'battle'; });
    var trades = events.filter(function (e) { return e.type === 'trade'; });
    var won = battles.filter(function (b) { return b.result === 'won'; }).length;
    var lost = battles.filter(function (b) { return b.result === 'lost'; }).length;
    var balance = trades.reduce(function (sum, t) { return sum + (isNum(t.earned) ? t.earned : 0) - (isNum(t.spent) ? t.spent : 0); }, 0);
    var died = battles.reduce(function (sum, b) { return sum + (isNum(b.died) ? b.died : 0); }, 0);
    function delta(f, digits) { return isNum(st[f]) && isNum(en[f]) ? signed(en[f] - st[f], digits) : '–'; }
    function span(f) { return n(st[f]) + ' → ' + n(en[f]); }

    root.appendChild(h('div', { class: 'tiles' },
      tile('goud', delta('gold'), span('gold')),
      tile('troepen', delta('troops'), span('troops')),
      tile('renown', delta('renown', 1), span('renown')),
      tile('influence', delta('influence', 1), span('influence')),
      tile('gevechten', n(battles.length), won + ' gewonnen · ' + lost + ' verloren' + (died ? ' · ' + n(died) + ' man kwijt' : '')),
      tile('handel', signed(balance), n(trades.length) + ' keer gehandeld'),
      tile('speeltijd', duration((data.receivedAt || 0) - (ses.startedAt || 0)), isNum(st.day) && isNum(en.day) ? n(en.day - st.day) + ' dagen in het spel' : null),
      tile('fiefs', delta('fiefs'), span('fiefs'))));

    var timeline = events.slice().reverse();
    root.appendChild(card('wat er gebeurde', timeline.length ? h('ul', { class: 'timeline' }, timeline.map(function (e) {
      return h('li', null, h('div', { class: 'when', text: txt(e.date, 'dag ' + n(e.day)) }),
        h('div', { class: 'what' }, h('b', { text: txt(e.text, e.type) }), eventDetail(e)));
    })) : h('p', { class: 'empty', text: 'niets bijzonders vastgelegd.' })));
  }

  function eventDetail(e) {
    var bits = [];
    if (e.type === 'battle') {
      var own = obj(e.own), en = obj(e.enemy);
      if (e.settlement) bits.push('bij ' + e.settlement);
      if (isNum(en.casualties)) bits.push('vijand verloor ' + n(en.casualties));
      if (isNum(own.casualties)) bits.push('jouw kant verloor ' + n(own.casualties));
      if (isNum(e.died) && e.died) bits.push(n(e.died) + ' doden in je party');
      if (isNum(e.renown) && e.renown) bits.push(signed(e.renown, 1) + ' renown');
      if (isNum(e.plunder) && e.plunder) bits.push(n(e.plunder) + ' goud buit');
    } else if (e.type === 'trade') {
      var top = arr(e.sold).slice(0, 3).map(function (l) { return n(l.count) + '× ' + txt(l.item); });
      if (top.length) bits.push('verkocht: ' + top.join(', '));
      var buy = arr(e.bought).slice(0, 3).map(function (l) { return n(l.count) + '× ' + txt(l.item); });
      if (buy.length) bits.push('gekocht: ' + buy.join(', '));
    } else if (e.prize) bits.push('prijs: ' + e.prize);
    return bits.length ? h('small', { text: bits.join(' · ') }) : null;
  }

  // ------------------------------------------------------------ tab: plannen

  function viewPlan(snap) {
    var status = h('span', { class: 'meta', text: '' });
    var area = h('textarea', { 'aria-label': 'notities voor je volgende sessie', maxlength: '20000', placeholder: 'wat ga je de volgende keer doen?' });
    area.value = S.notes;
    var save = h('button', { class: 'btn btn-primary', text: 'opslaan', onclick: function () {
      save.disabled = true; status.textContent = 'opslaan…';
      api('/v1/notes', { method: 'PUT', body: { notes: area.value } })
        .then(function () { S.notes = area.value; status.textContent = 'opgeslagen.'; })
        .catch(function (e) { status.textContent = 'niet opgeslagen: ' + e.message; })
        .then(function () { save.disabled = false; });
    } });
    return h('div', { class: 'grid' },
      card('volgende moves', h('div', null, area, h('div', { class: 'row' }, save, status))),
      card('aandacht', alertList(snap)),
      card('oorlogen', warTable(snap, obj(snap.kingdom))),
      card('fiefs', fiefTable(snap), true));
  }

  // ------------------------------------------------------------ tab: historie

  var METRICS = [['gold', 'goud'], ['troops', 'troepen'], ['renown', 'renown'], ['influence', 'influence']];

  function viewHistory(snap) {
    // Eén punt per sessie-eind, plus de dagpunten van de lopende sessie.
    var points = [];
    S.sessions.slice().reverse().forEach(function (s) {
      if (s.id === obj(S.data.session).id) return;
      if (isNum(obj(s.end).day)) points.push(s.end);
    });
    points = points.concat(arr(obj(S.data.session).series));
    if (isNum(obj(snap.key).day)) points.push(snap.key);
    points = points.filter(function (p) { return isNum(p.day) && isNum(p[S.metric]); }).sort(function (a, b) { return a.day - b.day; });

    var label = METRICS.filter(function (m) { return m[0] === S.metric; })[0][1];
    return h('div', { class: 'grid' }, card(label + ' over tijd', h('div', null,
      h('div', { class: 'seg' }, METRICS.map(function (m) {
        return h('button', { class: 'btn btn-small', 'aria-pressed': String(S.metric === m[0]), text: m[1], onclick: function () { S.metric = m[0]; render(); } });
      })),
      points.length < 2 ? h('p', { class: 'empty', text: 'nog te weinig punten. na een paar dagen in het spel staat hier een lijn.' }) : chart(points, S.metric, label)), true));
  }

  function svg(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, String(attrs[k])); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i] != null) el.appendChild(arguments[i].nodeType ? arguments[i] : document.createTextNode(String(arguments[i])));
    return el;
  }

  function chart(points, metric, label) {
    var W = 1000, H = 320, L = 70, R = 20, T = 16, B = 34;
    var xs = points.map(function (p) { return p.day; }), ys = points.map(function (p) { return p[metric]; });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    if (x1 === x0) x1 = x0 + 1;
    var pad = (y1 - y0) * 0.1 || Math.max(1, Math.abs(y1) * 0.1);
    y0 -= pad; y1 += pad;
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    function Y(v) { return T + (1 - (v - y0) / (y1 - y0)) * (H - T - B); }
    var d = points.map(function (p, i) { return (i ? 'L' : 'M') + X(p.day).toFixed(1) + ' ' + Y(p[metric]).toFixed(1); }).join(' ');
    var last = points[points.length - 1];
    var root = svg('svg', { class: 'chart', viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': label + ' van dag ' + n(x0) + ' tot dag ' + n(x1) + ', nu ' + n(last[metric]) });
    [0, 0.5, 1].forEach(function (f) {
      var v = y0 + pad + f * (y1 - y0 - 2 * pad), y = Y(v);
      root.appendChild(svg('line', { class: 'axis', x1: L, x2: W - R, y1: y, y2: y }));
      root.appendChild(svg('text', { x: L - 10, y: y + 4, 'text-anchor': 'end' }, n(v)));
    });
    root.appendChild(svg('text', { x: L, y: H - 8 }, 'dag ' + n(x0)));
    root.appendChild(svg('text', { x: W - R, y: H - 8, 'text-anchor': 'end' }, 'dag ' + n(x1)));
    root.appendChild(svg('path', { class: 'line', d: d }));
    root.appendChild(svg('circle', { class: 'dot', cx: X(last.day), cy: Y(last[metric]), r: 6 }));
    return root;
  }

  // ------------------------------------------------------------ go

  if (DEMO || store.get('bs.token')) start();
  else showLogin('');
})();
