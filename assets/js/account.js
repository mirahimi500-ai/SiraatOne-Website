// S1_WEB_ACCOUNT_V1 (owner 2026-12-15): optional SiraatOne Account on siraatone.com, the same account as the apps.
// Firebase sign-in (Google or email) loads only when someone opens Sign in, or signed in on this browser before.
// Sync: the saved items and settings in KEYS <-> Firestore users/{uid}/sync/web, a three-way merge with the last synced
// copy, so nothing is lost when signing in on another device. Location, Zakat amounts, language and theme stay in this browser.
// S1_WEB_APP_SHARE_V1 (owner 2026-12-15): Quran bookmarks, ayah favourites, highlights and notes saved by the SiraatOne Quran app
// (users/{uid}/sync/backup, read only, never changed here) are added to this browser once each; deleting one here keeps it deleted.
// S1_WEB_WELCOME_NAME_V1 (owner 2026-12-15): a new visitor sees one welcome with the benefits of signing in (once, 5 s after the
// first visit, never on the legal pages; replaces the after-first-save card).
// S1_ACCOUNT_LOCAL_PROFILE_V1 (owner 2026-12-15): Edit name is kept in this browser only (soacc.names, per account). The
// SiraatOne Account, the Google account and the email never change; elsewhere the Google name (or the sign-up name) shows.
(function () {
  if (window.SOACC) return;
  var CFG = { apiKey: 'AIzaSyAk5FmLfIsFlyBS6-e4eHCYrYHm9L7pIKI', authDomain: 'siraatone-c0c7c.firebaseapp.com', projectId: 'siraatone-c0c7c',
    storageBucket: 'siraatone-c0c7c.firebasestorage.app', messagingSenderId: '545895377310', appId: '1:545895377310:web:a17178c6ad7ce3311e8e8f' };
  var CDN = 'https://www.gstatic.com/firebasejs/10.14.1/';
  var FS = 'https://firestore.googleapis.com/v1/projects/siraatone-c0c7c/databases/(default)/documents/users/';
  var KEYS = ['so.bm', 'so.fav', 'so.hl', 'so.notes', 'so.ts', 'so.last', 'so.hsaved', 'so.duafav', 'so.ib', 'so.fast', 'so.rtar', 'so.rqada',
    'so.tb', 'so.tb2', 'so.tb3', 'so.rs', 'so.pt', 'so.dopt', 'so.hopt', 'so.nm', 'so.svopt', 'so.sl', 'so.tafsir', 'so.qa', 'so.qa.ib1', 'so.qa.zk1',
    'so.cal2', 'so.calAdj', 'so.siSize'];
  var MAXKB = 900;
  var st = { A: null, auth: null, user: null, ready: false, loading: null, busy: null, again: false, err: '', size: 0, view: 'start', msg: '', email: '', sig: undefined };
  function T(x) { return window.SOI18N ? SOI18N.t(x) : x; }
  function g(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function s(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function google(u) { return !!(u && u.providerData && u.providerData.some(function (p) { return p.providerId === 'google.com'; })); }
  function canSync(u) { return !!(u && (u.emailVerified || google(u))); }
  function orig(u) { var p = u && u.providerData && u.providerData.filter(function (x) { return x.providerId === 'google.com' || x.providerId === 'apple.com'; })[0];
    return ((p && p.displayName) || (u && u.displayName) || '').trim(); } // the Google/Apple name, or the name given at email sign-up
  function photo(u) { var p = u && u.providerData && u.providerData.filter(function (x) { return x.providerId === 'google.com' || x.providerId === 'apple.com'; })[0], f = p && p.photoURL;
    return f && /^https:\/\//.test(f) && f.indexOf('siraatone.com') < 0 ? f : ''; } // S1_ACCOUNT_GOOGLE_PHOTO_V1: the Google photo, never a picture an app saved
  function av(i, f, cls) { return '<span class="acc-av' + (cls ? ' ' + cls : '') + '" translate="no">' + esc(i) +
    (f ? '<img src="' + esc(f) + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">' : '') + '</span>'; }
  function shown(u) { var m = J('soacc.names', {}), n = u && isObj(m) && m[u.uid]; return typeof n === 'string' && n.trim() ? n.trim() : orig(u); }
  function initial(u) { var n = (u && (shown(u) || u.email)) || ''; return n ? n.trim().charAt(0).toUpperCase() : ''; }

  // ---------- Firebase (loaded on demand from Google's CDN) ----------
  function load() {
    if (st.loading) return st.loading;
    st.loading = Promise.all([import(CDN + 'firebase-app.js'), import(CDN + 'firebase-auth.js')]).then(function (m) {
      st.A = m[1]; st.auth = st.A.getAuth(m[0].initializeApp(CFG));
      return new Promise(function (res) {
        st.A.onAuthStateChanged(st.auth, function (u) { var first = !st.ready; st.ready = true; onUser(u, first ? 'load' : 'signin'); if (first) res(u); });
      });
    });
    st.loading.catch(function () { st.loading = null; });
    return st.loading;
  }
  function onUser(u, why) {
    st.user = u || null;
    if (u) { s('soacc.uid', u.uid); s('soacc.i', initial(u)); s('soacc.p', photo(u) || null); if (canSync(u)) sync(why); }
    else { s('soacc.uid', null); s('soacc.i', null); s('soacc.p', null); }
    button(); render();
  }

  // ---------- Sync ----------
  function doc(uid, n) { return FS + uid + '/sync/' + (n || 'web'); }
  function remote(uid, tok) {
    return fetch(doc(uid), { headers: { Authorization: 'Bearer ' + tok } }).then(function (r) {
      if (r.status === 404) return {}; if (!r.ok) throw new Error('read ' + r.status);
      return r.json().then(function (j) { var v = j.fields && j.fields.json && j.fields.json.stringValue;
        try { var o = v ? JSON.parse(v) : {}; return isObj(o) ? o : {}; } catch (e) { return {}; } });
    });
  }
  function push(uid, tok, data) {
    return fetch(doc(uid), { method: 'PATCH', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { app: { stringValue: 'siraatone.com' }, v: { integerValue: '1' }, updated: { timestampValue: new Date().toISOString() }, json: { stringValue: JSON.stringify(data) } } }) })
      .then(function (r) { if (!r.ok) throw new Error('write ' + r.status); });
  }
  function mergeVal(l, r) { // both sides changed: lists are joined, objects merged key by key, this browser wins a clash
    if (Array.isArray(l) && Array.isArray(r)) { var out = l.slice(), seen = {}; l.forEach(function (x) { seen[JSON.stringify(x)] = 1; });
      r.forEach(function (x) { var k = JSON.stringify(x); if (!seen[k]) { seen[k] = 1; out.push(x); } }); return out; }
    if (isObj(l) && isObj(r)) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
      Object.keys(l).forEach(function (k) { o[k] = k in r ? mergeVal(l[k], r[k]) : l[k]; }); return o; }
    return l;
  }
  function mergeRaw(k, l, r) {
    if (l === null) return r; if (r === null) return l;
    var a, b; try { a = JSON.parse(l); b = JSON.parse(r); } catch (e) { return l; }
    if (k === 'so.ts' && isObj(a) && isObj(b)) { var o = {}; Object.keys(b).forEach(function (x) { o[x] = b[x]; });
      Object.keys(a).forEach(function (x) { o[x] = Math.max(+a[x] || 0, +o[x] || 0); }); return JSON.stringify(o); }
    return JSON.stringify(mergeVal(a, b));
  }
  function merge3(k, l, r, base) { // base undefined = first sync on this browser: keep everything from both sides
    if (base === undefined) return l !== null && r !== null ? (l === r ? l : mergeRaw(k, l, r)) : (l !== null ? l : r);
    var lc = l !== base, rc = r !== base;
    return lc && rc ? (l === r ? l : mergeRaw(k, l, r)) : lc ? l : rc ? r : l;
  }

  // ---------- SiraatOne Quran app items (read only) ----------
  var APPK = { bm: 'quran.annotations.bookmarks.v2', fav: 'siraatone.favorites.v1', hl: 'quran.annotations.text_highlights.v4', note: 'quran.annotations.notes.v2' };
  var COLORS = ['yellow', 'amber', 'orange', 'red', 'pink', 'purple', 'indigo', 'blue', 'teal', 'green'], VK = /^\d{1,3}:\d{1,3}$/;
  function appItems(uid, tok) {
    return fetch(doc(uid, 'backup'), { headers: { Authorization: 'Bearer ' + tok } }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var a = j && j.fields && j.fields.archive && j.fields.archive.stringValue, o = null; try { o = a ? JSON.parse(a) : null; } catch (e) {}
      if (!o || o.app !== 'siraatone-quran-personal-data' || !o.payload || !isObj(o.payload.preferences)) return [];
      var P = o.payload.preferences, out = [];
      function each(k, f) { var v = P[k]; if (!v || v.type !== 'stringList' || !Array.isArray(v.value)) return;
        v.value.slice(0, 10000).forEach(function (raw) { var r = null; try { r = JSON.parse(raw); } catch (e) {} if (isObj(r)) f(r); }); }
      function t(x) { var n = Date.parse(x || ''); return isNaN(n) ? 0 : n; }
      each(APPK.bm, function (r) { if (VK.test(r.verse)) out.push({ id: 'bm:' + r.verse, k: 'bm', v: r.verse, t: t(r.createdAt) }); });
      each(APPK.fav, function (r) { if (r.kind === 'quranAyah' && r.surah > 0 && r.ayah > 0) { var v = r.surah + ':' + r.ayah; out.push({ id: 'fav:' + v, k: 'fav', v: v, t: t(r.added) }); } });
      each(APPK.hl, function (r) { if (VK.test(r.verse)) out.push({ id: 'hl:' + r.verse + ':' + r.start + ':' + r.end, k: 'hl', v: r.verse, c: COLORS.indexOf(r.color) > -1 ? r.color : 'yellow', t: t(r.createdAt) }); });
      each(APPK.note, function (r) { if (VK.test(r.verse) && typeof r.note === 'string' && r.note.trim()) out.push({ id: 'note:' + r.verse + ':' + r.start + ':' + r.end, k: 'note', v: r.verse, n: r.note.trim().slice(0, 20000), t: t(r.updatedAt || r.createdAt) }); });
      return out;
    }).catch(function () { return []; });
  }
  function J(k, d) { try { var v = JSON.parse(g(k)); return v == null ? d : v; } catch (e) { return d; } }
  function importApp(uid, items) { // each app item is added once; deleting it on the website keeps it deleted
    var seenRaw = J('soacc.appseen', null), seen = seenRaw && seenRaw.uid === uid && isObj(seenRaw.ids) ? seenRaw.ids : {}, n = 0, fresh = 0;
    var bm = J('so.bm', []), fav = J('so.fav', []), hl = J('so.hl', {}), notes = J('so.notes', {}), ts = J('so.ts', {});
    if (!Array.isArray(bm)) bm = []; if (!Array.isArray(fav)) fav = []; if (!isObj(hl)) hl = {}; if (!isObj(notes)) notes = {}; if (!isObj(ts)) ts = {};
    items.forEach(function (it) {
      if (seen[it.id]) return; seen[it.id] = 1; fresh++; var when = it.t || Date.now();
      if (it.k === 'bm' && bm.indexOf(it.v) < 0) { bm.push(it.v); ts['bm:' + it.v] = when; n++; }
      else if (it.k === 'fav' && fav.indexOf(it.v) < 0) { fav.push(it.v); ts['fav:' + it.v] = when; n++; }
      else if (it.k === 'hl' && !hl[it.v]) { hl[it.v] = it.c; ts['hl:' + it.v] = when; n++; }
      else if (it.k === 'note') { var cur = notes[it.v] || ''; if (cur.indexOf(it.n) < 0) { notes[it.v] = cur ? cur + '\n\n' + it.n : it.n; if (!ts['note:' + it.v]) ts['note:' + it.v] = when; n++; } }
    });
    if (n) { s('so.bm', JSON.stringify(bm)); s('so.fav', JSON.stringify(fav)); s('so.hl', JSON.stringify(hl)); s('so.notes', JSON.stringify(notes)); s('so.ts', JSON.stringify(ts)); }
    if (fresh) s('soacc.appseen', JSON.stringify({ uid: uid, ids: seen }));
    return n;
  }
  function snap(uid) { try { var o = JSON.parse(g('soacc.snap') || 'null'); return o && o.uid === uid && isObj(o.data) ? o.data : null; } catch (e) { return null; } }
  function sig() { return KEYS.map(function (k) { return g(k) || ''; }).join('\u0001'); }
  function sync(why) {
    var u = st.user; if (!u || !canSync(u)) return Promise.resolve();
    if (st.busy) { st.again = true; return st.busy; }
    var applied = 0; st.err = '';
    st.busy = u.getIdToken().then(function (tok) {
      return Promise.all([remote(u.uid, tok), appItems(u.uid, tok)]).then(function (both) {
        var R = both[0]; applied += importApp(u.uid, both[1]);
        var base = snap(u.uid), out = {}, needPush = false;
        KEYS.forEach(function (k) {
          var l = g(k), r = typeof R[k] === 'string' ? R[k] : null;
          var res = merge3(k, l, r, base ? (typeof base[k] === 'string' ? base[k] : null) : undefined);
          if (res !== l) { s(k, res); applied++; }
          if (res !== r) needPush = true;
          if (res !== null) out[k] = res;
        });
        st.size = JSON.stringify(out).length;
        if (st.size > MAXKB * 1024) { var e = new Error('too large'); e.big = 1; throw e; }
        return needPush ? push(u.uid, tok, out).then(function () { return out; }) : out;
      });
    }).then(function (out) {
      s('soacc.snap', JSON.stringify({ uid: u.uid, data: out })); s('soacc.last', String(Date.now())); st.sig = sig();
      if (applied) refresh();
    }).catch(function (e) { st.err = e && e.big ? 'big' : 'fail'; try { console.warn('SiraatOne sync', e); } catch (x) {} })
      .then(function () { st.busy = null; render(); if (st.again) { st.again = false; sync('again'); } });
    render();
    return st.busy;
  }
  function refresh() { // data from another device arrived: reload once so the page shows it (never in a loop)
    var t = 0; try { t = +sessionStorage.getItem('soacc.rl') || 0; } catch (e) {}
    if (Date.now() - t < 20000) return;
    try { sessionStorage.setItem('soacc.rl', String(Date.now())); } catch (e) {}
    setTimeout(function () { location.reload(); }, 400);
  }
  var tmr = null;
  function soon(ms) { clearTimeout(tmr); tmr = setTimeout(function () { sync('auto'); }, ms); }
  setInterval(function () { if (st.user && canSync(st.user) && !st.busy && st.sig !== undefined && sig() !== st.sig) soon(1500); }, 5000);
  addEventListener('storage', function (e) { if (e.key && KEYS.indexOf(e.key) > -1 && st.user) soon(3000); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && st.user && Date.now() - (+g('soacc.last') || 0) > 60000) sync('focus'); });

  // ---------- Header button (next to the language and theme buttons) ----------
  var btn = null;
  function button() {
    if (!btn) {
      var th = $('theme-toggle'), bar = (th && th.parentNode) || document.querySelector('.bar-actions'); if (!bar) return;
      btn = document.createElement('button'); btn.type = 'button'; btn.id = 'acc-btn'; btn.className = 'icon-btn acc-btn';
      btn.onclick = function (e) { e.stopPropagation(); open(); };
      bar.insertBefore(btn, bar.firstChild);
    }
    var i = st.user ? initial(st.user) : (st.ready ? '' : (g('soacc.uid') && g('soacc.i')) || '');
    btn.classList.toggle('on', !!i);
    btn.innerHTML = i ? av(i, st.user ? photo(st.user) : (g('soacc.p') || ''))
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.3-3.6 4.1-5.4 7.5-5.4s6.2 1.8 7.5 5.4"/></svg>';
    var lab = i ? 'Account & Sync' : 'Sign in & Sync'; btn.setAttribute('aria-label', lab); btn.title = lab;
  }

  // ---------- Dialog ----------
  var dlg = null;
  function open(view) {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'acc-dlg'; dlg.setAttribute('aria-labelledby', 'acc-h');
      dlg.addEventListener('click', function (e) { if (e.target === dlg) { dlg.close(); return; } var a = e.target.closest('[data-a]'); if (a) act(a.getAttribute('data-a'), a); });
      dlg.addEventListener('submit', function (e) { e.preventDefault(); var f = e.target.getAttribute('data-f'); if (f) submit(f); });
      document.body.appendChild(dlg);
    }
    s('soacc.asked', '1'); // the dialog has been seen, so the one-time welcome never shows after it
    st.msg = ''; st.view = view || (st.user ? 'acct' : 'start'); render();
    if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } }
    load().catch(function () { if (st.view !== 'welcome') say('Sign-in is not available on this device right now.'); }); // ready before a button is tapped (popups must open on the tap)
  }
  function field(id, label, type, extra) { return '<label class="acc-f"><span>' + label + '</span><input id="' + id + '" type="' + type + '" ' + (extra || '') + '></label>'; }
  function when(ms) { if (!ms) return T('Never'); return window.SO && SO.when ? SO.when(ms) : new Date(ms).toLocaleString(); }
  function render() {
    if (!dlg) return;
    var u = st.user, v = st.view, M = st.msg ? '<p class="acc-msg" role="status">' + esc(T(st.msg)) + '</p>' : '';
    if (u && (v === 'start' || v === 'welcome' || v === 'email' || v === 'create')) v = st.view = 'acct';
    if (!u && (v === 'acct' || v === 'del' || v === 'name') && st.ready) v = st.view = 'start';
    function head(t, sub) { return '<header class="acc-hd"><h2 id="acc-h">' + t + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '<button type="button" class="acc-x" data-a="close" aria-label="Close">✕</button></header>'; }
    function box(inner, form) { return form ? '<form class="acc-b" data-f="' + form + '" novalidate>' + M + inner + '</form>' : '<div class="acc-b">' + M + inner + '</div>'; }
    var showpw = '<label class="acc-chk"><input type="checkbox" data-a="showpw"> <span>Show password</span></label>', h = '';
    function hero() { var lg = document.querySelector('.site-header .logo img');
      return '<header class="acc-hd acc-hero">' + (lg ? '<img class="acc-logo" src="' + esc(lg.currentSrc || lg.src) + '" alt="" width="56" height="56">' : '') +
        '<h2 id="acc-h">Welcome to SiraatOne</h2><p>Sign in to keep your Quran journey with you on every device.</p><button type="button" class="acc-x" data-a="close" aria-label="Close">✕</button></header>'; }
    var ben = '<ul class="acc-ben">' + [ // only what the account really does today
      ['M7 3.5h10a1 1 0 0 1 1 1V21l-6-4-6 4V4.5a1 1 0 0 1 1-1z', 'Save your bookmarks, favourites, highlights and notes to your account'],
      ['M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 3v3.7h-3.7M6 21v-3.7h3.7', 'Pick up where you left off on any browser or device'],
      ['M8 2.5h8A1.5 1.5 0 0 1 17.5 4v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2', 'Bring in what you saved in the SiraatOne Quran app'],
      ['M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6zM8.8 12.2l2.2 2.2 4.4-4.6', 'Keep your My Ibadah progress and settings safe']
    ].map(function (x) { return '<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + x[0] + '"/></svg><span>' + x[1] + '</span></li>'; }).join('') + '</ul>';
    if (v === 'start' || v === 'welcome') h = (v === 'welcome' ? hero() : head('Sign in to SiraatOne')) + box(ben +
      '<button type="button" class="acc-btn1 acc-g" data-a="google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg><span>Sign in with Google</span></button><button type="button" class="acc-btn1" data-a="email">Continue with email</button>' +
      '<button type="button" class="acc-link" data-a="create">New here? Create an account</button>' +
      '<p class="acc-note">Free, with no ads. Everything on SiraatOne works without an account, and you can delete your account at any time.</p>' +
      '<button type="button" class="acc-link acc-mut" data-a="close">Not now</button>');
    else if (v === 'email') h = head('Sign in to SiraatOne') + box(field('acc-em', 'Email', 'email', 'autocomplete="email" required value="' + esc(st.email) + '"') +
      field('acc-pw', 'Password', 'password', 'autocomplete="current-password" required') + showpw +
      '<button type="submit" class="acc-btn1 acc-pri">Sign in</button><button type="button" class="acc-link" data-a="forgot">Forgot password?</button>' +
      '<button type="button" class="acc-link" data-a="create">New here? Create an account</button>' +
      '<p class="acc-note">Your password is kept by our secure sign-in service, never by the app.</p><button type="button" class="acc-link" data-a="start">Cancel</button>', 'signin');
    else if (v === 'create') h = head('Create account') + box(field('acc-nm', 'Your name', 'text', 'autocomplete="name" required maxlength="60"') +
      field('acc-em', 'Email', 'email', 'autocomplete="email" required value="' + esc(st.email) + '"') +
      field('acc-pw', 'Password (at least 8 characters)', 'password', 'autocomplete="new-password" required minlength="8"') +
      field('acc-pw2', 'Confirm password', 'password', 'autocomplete="new-password" required minlength="8"') + showpw +
      '<button type="submit" class="acc-btn1 acc-pri">Create account</button>' +
      '<p class="acc-note">By creating an account you agree to the Terms and Privacy Policy at siraatone.com. Your password goes only to Google Firebase; SiraatOne never sees it.</p>' +
      '<button type="button" class="acc-link" data-a="email">Already have an account? Sign in</button>', 'create');
    else if (v === 'name' && u) h = head('Edit name') + box(field('acc-dn', 'Display name', 'text', 'autocomplete="name" maxlength="40" translate="no" value="' + esc(shown(u)) + '" placeholder="' + esc(orig(u)) + '"') +
      '<p class="acc-note">This name is shown only in this browser. Your Google or email account stays the same.</p>' +
      (u.email ? '<p class="acc-kv"><span>Email</span><b translate="no">' + esc(u.email) + '</b></p>' : '') +
      '<div class="acc-row"><button type="button" class="acc-btn1" data-a="acct">Cancel</button><button type="submit" class="acc-btn1 acc-pri">Save</button></div>', 'name');
    else if (v === 'del') h = head('Delete your account?', 'Your synced data will be removed from the cloud for good. Data on this device stays.') + box(
      (u && !google(u) ? field('acc-pw', 'Enter your password to delete your account.', 'password', 'autocomplete="current-password" required') : '') +
      '<div class="acc-row"><button type="button" class="acc-btn1" data-a="acct">Cancel</button><button type="submit" class="acc-btn1 acc-danger">Delete</button></div>', 'delete');
    else if (v === 'gone') h = head('Delete account') + box('<p>' + esc(T('Your account has been deleted. Data on this device stays.')) + '</p><button type="button" class="acc-btn1" data-a="close">OK</button>');
    else if (u) {
      var kb = Math.ceil((st.size || 0) / 1024), last = +g('soacc.last') || 0, inner = '<div class="acc-me">' + av(initial(u), photo(u), 'lg') + '<div><b translate="no">' +
        esc(shown(u) || u.email || '') + '</b>' + (shown(u) && u.email ? '<small translate="no">' + esc(u.email) + '</small>' : '') +
        '<small>' + esc(T('Signed in with {provider}').replace('{provider}', google(u) ? 'Google' : T('Email'))) + '</small></div>' +
        '<button type="button" class="acc-edit" data-a="name" aria-label="Edit name" title="Edit name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg><span>Edit</span></button></div>';
      if (!canSync(u)) inner += '<section class="acc-sec"><h3>Confirm your email</h3><p>' + esc(T('We sent a link to {email}. Open it to confirm your email address, then come back and tap “I’ve confirmed”.').replace('{email}', u.email || '')) + '</p>' +
        '<div class="acc-row"><button type="button" class="acc-btn1 acc-pri" data-a="verified">I’ve confirmed</button><button type="button" class="acc-btn1" data-a="resend">Resend link</button></div>' +
        '<p class="acc-note">Confirm your email to start syncing. Your data stays safe on this device.</p></section>';
      else inner += '<section class="acc-sec"><h3>Sync</h3><p class="acc-note">Bookmarks, favourites, highlights, notes, My Ibadah and settings.</p>' +
        '<p class="acc-kv"><span>Last synced</span><b>' + esc(st.busy ? T('Syncing…') : when(last)) + '</b></p>' +
        (kb ? '<p class="acc-kv"><span>Sync space</span><b>' + esc(T('{used} KB of {max} KB').replace('{used}', kb).replace('{max}', MAXKB)) + '</b></p>' : '') +
        (st.err === 'big' ? '<p class="acc-err">Your data is too large to sync. Shorten or remove some long notes and try again.</p>'
          : st.err ? '<p class="acc-err">' + esc(T('Could not sync. Check your connection and try again.')) + '</p>' : '') +
        '<button type="button" class="acc-btn1 acc-pri" data-a="sync"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Syncing…' : 'Sync Now') + '</button></section>';
      inner += '<section class="acc-sec"><button type="button" class="acc-btn1" data-a="signout">Sign Out</button><p class="acc-note">Your data stays on this device.</p>' +
        '<button type="button" class="acc-link acc-red" data-a="del">Delete account</button></section>';
      h = head('Account & Sync') + box(inner);
    } else h = head('Account & Sync') + box('<p class="acc-note acc-wait">…</p>');
    var keep = {}; ['acc-em', 'acc-nm', 'acc-dn'].forEach(function (id) { var x = $(id); if (x && x.value) keep[id] = x.value; });
    dlg.innerHTML = h; Object.keys(keep).forEach(function (id) { var x = $(id); if (x) x.value = keep[id]; });
  }
  function say(m) { st.msg = m || ''; render(); }
  function errMsg(e) {
    var c = (e && e.code) || '';
    if (/popup-closed|cancelled-popup|user-cancelled/.test(c)) return '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-login|user-mismatch/.test(c)) return 'Email or password is not right. If you joined with Google or Apple, use that button.';
    if (/email-already-in-use/.test(c)) return 'This email already has an account. Sign in, or use Google or Apple if you joined with them.';
    if (/invalid-email|missing-email/.test(c)) return 'Check the email address.';
    if (/too-many-requests/.test(c)) return 'Too many tries. Please wait a few minutes and try again.';
    if (/weak-password/.test(c)) return 'Use at least 8 characters.';
    return 'Sign-in is not available on this device right now.';
  }
  function act(a, el) {
    if (a === 'close') { dlg.close(); return; }
    if (a === 'showpw') { var on = el.checked; dlg.querySelectorAll('input[id^="acc-pw"]').forEach(function (x) { x.type = on ? 'text' : 'password'; }); return; }
    if (['start', 'email', 'create', 'acct', 'del', 'name'].indexOf(a) > -1) { var em = $('acc-em'); if (em) st.email = em.value.trim(); st.msg = ''; st.view = a; render(); return; }
    var A = st.A, auth = st.auth, u = st.user;
    if (!A) { say('Sign-in is not available on this device right now.'); return; }
    if (a === 'google') { st.msg = ''; A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(function (e) { say(errMsg(e)); }); return; }
    if (a === 'forgot') { var e1 = (($('acc-em') || {}).value || '').trim(); if (!e1) { say('Check the email address.'); return; }
      A.sendPasswordResetEmail(auth, e1).then(function () { say('If an account uses this email, a link to reset the password is on its way.'); },
        function (e) { say(/invalid-email|missing-email/.test(e.code || '') ? 'Check the email address.' : 'If an account uses this email, a link to reset the password is on its way.'); }); return; }
    if (a === 'sync') { sync('now'); return; }
    if (a === 'resend' && u) { A.sendEmailVerification(u).then(function () { say('A new link is on its way. Check your inbox and Spam.'); }, function (e) { say(errMsg(e)); }); return; }
    if (a === 'verified' && u) { u.reload().then(function () { var x = auth.currentUser;
      if (x && x.emailVerified) return x.getIdToken(true).then(function () { st.user = x; st.msg = 'Email confirmed. Syncing has started.'; button(); render(); sync('signin'); });
      say('Not confirmed yet. Open the link in the email first, then try again.'); }, function (e) { say(errMsg(e)); }); return; }
    if (a === 'signout') { A.signOut(auth).then(function () { s('soacc.snap', null); s('soacc.last', null); s('soacc.appseen', null); st.sig = undefined; st.view = 'start'; say('Your data stays on this device.'); }); return; }
  }
  function submit(f) {
    var A = st.A, auth = st.auth;
    if (!A) { say('Sign-in is not available on this device right now.'); return; }
    if (f === 'signin') { st.email = $('acc-em').value.trim(); if (!st.email) return say('Check the email address.');
      A.signInWithEmailAndPassword(auth, st.email, $('acc-pw').value).then(function () { st.msg = ''; st.view = 'acct'; render(); }, function (e) { say(errMsg(e)); }); return; }
    if (f === 'create') {
      var nm = $('acc-nm').value.trim(), em = $('acc-em').value.trim(), p1 = $('acc-pw').value, p2 = $('acc-pw2').value; st.email = em;
      if (!nm) return say('Please enter your name.'); if (!em) return say('Check the email address.');
      if (p1.length < 8) return say('Use at least 8 characters.'); if (p1 !== p2) return say('The two passwords are not the same.');
      A.createUserWithEmailAndPassword(auth, em, p1).then(function (c) {
        return A.updateProfile(c.user, { displayName: nm }).then(function () { return A.sendEmailVerification(c.user); }).then(function () { st.user = c.user; st.msg = ''; st.view = 'acct'; button(); render(); });
      }, function (e) { say(errMsg(e)); }); return; }
    if (f === 'name') { var me = st.user; if (!me) return; // S1_ACCOUNT_LOCAL_PROFILE_V1: this browser only, never the account
      var dn = (($('acc-dn') || {}).value || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (dn === shown(me)) { st.msg = ''; st.view = 'acct'; render(); return; }
      var m = J('soacc.names', {}); if (!isObj(m)) m = {};
      if (dn && dn !== orig(me)) m[me.uid] = dn; else delete m[me.uid]; // empty: back to the original name
      s('soacc.names', Object.keys(m).length ? JSON.stringify(m) : null);
      s('soacc.i', initial(me)); st.view = 'acct'; button(); say('Your name has been updated.'); return; }
    if (f === 'delete') {
      var u = st.user; if (!u) return;
      var re = google(u) ? A.reauthenticateWithPopup(u, new A.GoogleAuthProvider()) : A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, ($('acc-pw') || {}).value || ''));
      re.then(function () { return u.getIdToken(true); }).then(function (tok) { // the website copy and the apps' copies (Quran backup, Azan screen setups)
        return Promise.all(['web', 'backup', 'azan'].map(function (n) { return fetch(doc(u.uid, n), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tok } })
          .then(function (r) { if (!r.ok && r.status !== 404) throw new Error('delete ' + r.status); }); }));
      }).then(function () { return A.deleteUser(u); }).then(function () {
        var nm = J('soacc.names', {}); if (isObj(nm) && nm[u.uid]) { delete nm[u.uid]; s('soacc.names', Object.keys(nm).length ? JSON.stringify(nm) : null); }
        ['soacc.uid', 'soacc.i', 'soacc.p', 'soacc.snap', 'soacc.last', 'soacc.appseen'].forEach(function (k) { s(k, null); }); st.sig = undefined; st.user = null; st.msg = ''; st.view = 'gone'; button(); render();
      }, function (e) { say(errMsg(e)); });
    }
  }

  // ---------- S1_WEB_WELCOME_NAME_V1: one-time welcome for a new visitor (never again once shown) ----------
  function welcome() {
    if (st.user || g('soacc.uid') || g('soacc.asked')) return;
    if (/\/(privacy|terms|delete-account)(\/|$)/.test(location.pathname)) return; // never over the legal pages
    var a = document.activeElement; // wait while the page is hidden, another dialog is open or the visitor is typing
    if (document.hidden || document.querySelector('dialog[open]') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { setTimeout(welcome, 5000); return; }
    s('soacc.asked', '1'); if (g('soacc.asked') !== '1') return; // no storage (private mode): never ask on every page
    open('welcome');
  }
  function start() {
    button();
    if (g('soacc.uid')) load().catch(function () {});
    else if (!g('soacc.asked')) setTimeout(welcome, 5000);
  }
  window.SOACC = { open: open, sync: sync, merge3: merge3 };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
