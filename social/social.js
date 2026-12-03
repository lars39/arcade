/* The Arcade: accounts, friends, emojis, animated stickers and gifts. There is no chat on purpose:
   players can only send items from the fixed lists below, so nobody can type a message.
   Home page: <script src="/social/social.js" data-mode="home" defer>
   Online games: <script src="/social/social.js" data-mode="match" data-game="<slug>"> placed BEFORE the game's own scripts,
   so it can watch the game's WebSocket and know who you played against. */
(function () {
  if (window.__arcadeSocial) return; window.__arcadeSocial = 1;
  var me = document.currentScript;
  var MODE = (me && me.dataset.mode) || 'home', GAME = (me && me.dataset.game) || '';
  var API = '/api/social', TK = 'arcade_token', NK = 'arcade_name';

  var EMOJI = ['😀','😂','😍','😎','🤩','🥳','😮','😢','😡','👍','👏','🙌','🔥','💯','⭐','❤️','🎮','🏆','👋','🤝','😴','🤔','🎉','🍕'];
  var STICKERS = [
    { e: '🎉', c: 'Party!', a: 'spin' }, { e: '👋', c: 'Hi!', a: 'wave' }, { e: '🏆', c: 'GG!', a: 'bounce' },
    { e: '🔥', c: 'On fire!', a: 'flicker' }, { e: '😂', c: 'LOL', a: 'shake' }, { e: '🤩', c: 'Wow!', a: 'pulse' },
    { e: '🔁', c: 'Rematch?', a: 'spin' }, { e: '🙏', c: 'Thanks!', a: 'bounce' }, { e: '🍀', c: 'Good luck!', a: 'wiggle' },
    { e: '💪', c: 'Nice one!', a: 'pulse' }, { e: '😴', c: 'Bye!', a: 'float' }, { e: '🚀', c: "Let's play!", a: 'rocket' }];
  var GIFTS = [
    { e: '🏆', c: 'Trophy' }, { e: '🍪', c: 'Cookie' }, { e: '⭐', c: 'Gold star' }, { e: '🤝', c: 'Good game' },
    { e: '🎂', c: 'Cake' }, { e: '💎', c: 'Gem' }, { e: '🌹', c: 'Flower' }, { e: '🧃', c: 'Juice box' }];
  var AV = ['🐶','🐱','🦊','🐼','🐸','🐵','🦁','🐯','🐨','🐰','🐧','🐙','🦄','🐲','🦖','🐢','🦉','🐝','🐬','🤖'];
  var GAME_NAMES = { 'skyrift-brawl': 'Skyrift Brawl', 'stickman-strike': 'Stickman Strike' };

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function api(body) {
    var h = { 'content-type': 'application/json' }, t = store(TK);
    if (t) h.authorization = 'Bearer ' + t;
    return fetch(API, { method: 'POST', headers: h, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return { ok: false, err: 'server' }; }).then(function (j) {
        if (r.status === 401 && j.err === 'login') { store(TK, null); store(NK, null); }
        return j;
      });
    }).catch(function () { return { ok: false, err: 'offline' }; });
  }
  function itemHTML(id, big) {
    var k = id[0], n = +id.slice(1);
    if (k === 'e') return '<span class="as-emo' + (big ? ' big' : '') + '">' + (EMOJI[n] || '❔') + '</span>';
    if (k === 's') { var s = STICKERS[n] || STICKERS[0]; return '<span class="as-stk' + (big ? ' big' : '') + '"><span class="as-a as-' + s.a + '">' + s.e + '</span><b>' + esc(s.c) + '</b><i></i><i></i><i></i></span>'; }
    var g = GIFTS[n] || GIFTS[0]; return '<span class="as-gift' + (big ? ' big' : '') + '"><span class="as-a as-bounce">' + g.e + '</span><b>' + esc(g.c) + '</b></span>';
  }
  function itemName(id) {
    var k = id[0], n = +id.slice(1);
    if (k === 'e') return EMOJI[n] || 'an emoji';
    if (k === 's') return 'a "' + (STICKERS[n] || STICKERS[0]).c + '" sticker';
    return 'a ' + (GIFTS[n] || GIFTS[0]).c.toLowerCase();
  }
  function ago(t) {
    var s = Math.max(1, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago'; return Math.round(s / 86400) + ' d ago';
  }
  var ERR = {
    name_format: 'Usernames are 3 to 16 letters, numbers or _ (no spaces).', name_rude: "That username isn't allowed. Try another one.",
    name_taken: 'Someone already has that username.', pass_short: 'Passwords need at least 6 characters.', bad_login: 'Wrong username or password.',
    too_many: 'Too many tries. Wait 10 minutes and try again.', busy: 'Lots of sign-ups right now. Try again in a minute.',
    no_user: "There's no player with that username.", who: "You can't add yourself.", slow_down: "You're sending a lot. Take a short break and try again.",
    not_friends: 'You can only send things to friends.', not_in_match: 'That match ended too long ago.', offline: "Can't reach the arcade right now. Check your internet.",
    login: 'Please log in again.', server: 'Something went wrong. Try again.'
  };
  var errText = function (j) { return ERR[j && j.err] || ERR.server; };

  var CSS = '\
.as-root{--as-bg:#141024;--as-card:#1b1630;--as-line:#352c5e;--as-text:#f2eeff;--as-dim:#a79fcb;--as-hot:#ff4d6d;--as-sun:#ffd23f;--as-cool:#4dd8ff;--as-mint:#7bf1a8;font-family:"Chakra Petch","Trebuchet MS",system-ui,sans-serif;color:var(--as-text)}\
.as-btn{font:inherit;font-weight:700;font-size:15px;border:1px solid var(--as-line);background:var(--as-card);color:var(--as-text);border-radius:10px;padding:9px 14px;cursor:pointer;display:inline-flex;align-items:center;gap:8px}\
.as-btn:hover{border-color:var(--as-cool)}.as-btn:focus-visible{outline:3px solid var(--as-cool);outline-offset:2px}\
.as-btn.pri{background:var(--as-sun);border-color:var(--as-sun);color:#16101f}.as-btn.sm{font-size:13px;padding:6px 10px;border-radius:8px}.as-btn.ghost{background:transparent}\
.as-btn.warn{color:var(--as-hot)}\
.as-me{position:relative}.as-dot{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:var(--as-hot);color:#fff;font-size:12px;line-height:20px;text-align:center}\
.as-av{font-size:22px;line-height:1}\
.as-ov{position:fixed;inset:0;z-index:2147483000;background:#05030cb0;display:flex;align-items:flex-start;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px 16px;overflow:auto}\
.as-panel{width:min(560px,100%);background:var(--as-bg);border:1px solid var(--as-line);border-radius:16px;box-shadow:0 20px 60px #000a;margin:auto 0}\
.as-head{display:flex;align-items:center;gap:12px;padding:16px 16px 0}.as-head h3{margin:0;font-family:"Bungee",Impact,sans-serif;font-weight:400;font-size:20px;flex:1}\
.as-x{background:none;border:0;color:var(--as-dim);font-size:26px;cursor:pointer;line-height:1;padding:4px 8px}\
.as-tabs{display:flex;gap:6px;padding:12px 16px 0;flex-wrap:wrap}.as-tab{font:inherit;font-weight:700;font-size:14px;padding:7px 12px;border-radius:999px;border:1px solid var(--as-line);background:transparent;color:var(--as-dim);cursor:pointer}\
.as-tab[aria-selected="true"]{background:var(--as-sun);color:#16101f;border-color:var(--as-sun)}\
.as-body{padding:14px 16px 18px}.as-body p{color:var(--as-dim);line-height:1.5;margin:0 0 12px;font-size:15px}\
.as-field{display:block;margin:0 0 12px}.as-field span{display:block;font-size:14px;font-weight:700;margin-bottom:5px}\
.as-in{width:100%;font:inherit;font-size:16px;background:#0c0a14;border:1px solid var(--as-line);color:var(--as-text);border-radius:10px;padding:10px 12px;outline:none}.as-in:focus{border-color:var(--as-cool)}\
.as-err{color:var(--as-hot);font-weight:700;min-height:1.4em;margin:6px 0 0;font-size:14px}.as-ok{color:var(--as-mint)}\
.as-avs{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;margin:0 0 12px}.as-avs button{font-size:22px;background:#0c0a14;border:2px solid transparent;border-radius:10px;padding:4px 0;cursor:pointer}\
.as-avs button[aria-pressed="true"]{border-color:var(--as-sun);background:#2a2140}\
.as-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.as-row{display:flex;align-items:center;gap:10px;background:var(--as-card);border:1px solid var(--as-line);border-radius:12px;padding:8px 10px}\
.as-row .as-name{flex:1;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis}.as-row small{display:block;color:var(--as-dim);font-weight:600;font-size:12px}\
.as-sec{font-size:13px;font-weight:700;letter-spacing:.5px;text-transform:uppercase;color:var(--as-cool);margin:16px 0 8px}.as-sec:first-child{margin-top:0}\
.as-empty{color:var(--as-dim);font-size:14px;padding:6px 0}\
.as-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}.as-grid button{font-size:26px;background:var(--as-card);border:1px solid var(--as-line);border-radius:10px;padding:6px 0;cursor:pointer}\
.as-grid button:hover,.as-sgrid button:hover{border-color:var(--as-sun)}\
.as-sgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.as-sgrid button{background:var(--as-card);border:1px solid var(--as-line);border-radius:12px;padding:8px 4px;cursor:pointer;color:inherit;font:inherit}\
.as-emo{font-size:26px;line-height:1}.as-emo.big{font-size:64px}\
.as-stk,.as-gift{position:relative;display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:64px}.as-stk .as-a,.as-gift .as-a{font-size:30px;display:inline-block}\
.as-stk b,.as-gift b{font-family:"Bungee",Impact,sans-serif;font-weight:400;font-size:11px;color:var(--as-sun);text-shadow:0 2px 0 #000;white-space:nowrap}\
.as-stk.big .as-a,.as-gift.big .as-a{font-size:72px}.as-stk.big b,.as-gift.big b{font-size:22px}\
.as-stk i{position:absolute;width:6px;height:6px;border-radius:50%;background:var(--as-sun);opacity:0;animation:as-spark 1.6s infinite}\
.as-stk i:nth-of-type(1){left:6%;top:12%}.as-stk i:nth-of-type(2){right:8%;top:4%;background:var(--as-cool);animation-delay:.5s}.as-stk i:nth-of-type(3){right:20%;bottom:30%;background:var(--as-hot);animation-delay:1s}\
@keyframes as-spark{0%{opacity:0;transform:scale(.2)}30%{opacity:1;transform:scale(1.3)}100%{opacity:0;transform:scale(.2) translateY(-10px)}}\
.as-bounce{animation:as-bounce 1s ease-in-out infinite}@keyframes as-bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-22%) scale(1.08)}}\
.as-spin{animation:as-spin 2s linear infinite}@keyframes as-spin{to{transform:rotate(360deg)}}\
.as-wave{transform-origin:70% 80%;animation:as-wave 1.2s ease-in-out infinite}@keyframes as-wave{0%,100%{transform:rotate(0)}20%{transform:rotate(18deg)}40%{transform:rotate(-12deg)}60%{transform:rotate(16deg)}80%{transform:rotate(-6deg)}}\
.as-flicker{animation:as-flicker .5s ease-in-out infinite alternate}@keyframes as-flicker{0%{transform:scale(1) rotate(-3deg)}100%{transform:scale(1.15,1.25) rotate(3deg)}}\
.as-shake{animation:as-shake .4s linear infinite}@keyframes as-shake{0%,100%{transform:translateX(0) rotate(0)}25%{transform:translateX(-6%) rotate(-8deg)}75%{transform:translateX(6%) rotate(8deg)}}\
.as-pulse{animation:as-pulse .9s ease-in-out infinite}@keyframes as-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}\
.as-wiggle{animation:as-wiggle 1s ease-in-out infinite}@keyframes as-wiggle{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(10deg)}}\
.as-float{animation:as-float 2s ease-in-out infinite}@keyframes as-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-14%)}}\
.as-rocket{animation:as-rocket 1.4s ease-in infinite}@keyframes as-rocket{0%{transform:translate(0,0)}70%{transform:translate(18%,-28%)}71%{transform:translate(-18%,28%);opacity:0}100%{transform:translate(0,0);opacity:1}}\
@media (prefers-reduced-motion:reduce){.as-a,.as-stk i{animation:none!important}}\
.as-toast{position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483001;background:var(--as-bg);border:1px solid var(--as-sun);border-radius:14px;padding:10px 16px;display:flex;align-items:center;gap:12px;box-shadow:0 10px 30px #000a;max-width:calc(100vw - 32px);font-weight:700}\
.as-pop{text-align:center;padding:10px 0 4px}.as-pop .who{font-weight:700;margin-top:10px}\
.as-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}\
.as-note{font-size:13px!important;border-left:3px solid var(--as-cool);padding-left:10px}\
.as-menu{position:relative}.as-mlist{position:absolute;right:0;top:110%;background:var(--as-bg);border:1px solid var(--as-line);border-radius:10px;padding:4px;display:grid;z-index:5;min-width:130px}\
.as-mlist button{font:inherit;font-size:14px;background:none;border:0;color:var(--as-text);text-align:left;padding:8px 10px;border-radius:6px;cursor:pointer}.as-mlist button:hover{background:var(--as-card)}\
@media (max-width:480px){.as-grid{grid-template-columns:repeat(6,1fr)}.as-sgrid{grid-template-columns:repeat(3,1fr)}.as-avs{grid-template-columns:repeat(5,1fr)}}';
  function addCSS() { if (document.getElementById('as-css')) return; var s = document.createElement('style'); s.id = 'as-css'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  // ---------- generic overlay ----------
  var ov = null, lastFocus = null;
  function close() { if (ov) { ov.remove(); ov = null; document.removeEventListener('keydown', onKey, true); if (lastFocus && lastFocus.focus) lastFocus.focus(); } }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
  function open(title, html, wire) {
    addCSS(); if (!ov) lastFocus = document.activeElement; close(); lastFocus = lastFocus || document.activeElement;
    ov = document.createElement('div'); ov.className = 'as-root as-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', title);
    ov.innerHTML = '<div class="as-panel"><div class="as-head"><h3>' + esc(title) + '</h3><button class="as-x" aria-label="Close">×</button></div>' + html + '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.as-x')) close(); });
    ['keydown', 'keyup', 'keypress'].forEach(function (t) { ov.addEventListener(t, function (e) { if (e.key !== 'Escape') e.stopPropagation(); }); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    if (wire) wire(ov);
    var f = ov.querySelector('input,button.pri,.as-tab[aria-selected="true"]') || ov.querySelector('.as-x'); if (f) f.focus();
    return ov;
  }
  var toastT = null;
  function toast(html, ms) {
    addCSS(); var t = document.getElementById('as-toast'); if (t) t.remove();
    t = document.createElement('div'); t.id = 'as-toast'; t.className = 'as-root as-toast'; t.setAttribute('role', 'status'); t.innerHTML = html;
    document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function () { t.remove(); }, ms || 3500);
  }

  // ---------- account forms ----------
  function authForm(tab, after) {
    tab = tab || 'signup'; var av = Math.floor(Math.random() * AV.length);
    var html = '<div class="as-tabs" role="tablist"><button class="as-tab" role="tab" data-t="signup" aria-selected="' + (tab === 'signup') + '">Sign up</button><button class="as-tab" role="tab" data-t="login" aria-selected="' + (tab === 'login') + '">Log in</button></div>' +
      '<form class="as-body" novalidate>' +
      (tab === 'signup' ? '<p>Make an account to add friends and send them emojis, stickers and gifts. There is no chat on this site, so nobody can send you messages.</p>' : '<p>Welcome back! Log in to see your friends and what they sent you.</p>') +
      '<label class="as-field"><span>Username</span><input class="as-in" name="u" autocomplete="username" maxlength="16" required' + (tab === 'signup' ? ' placeholder="3 to 16 letters or numbers"' : '') + '></label>' +
      '<label class="as-field"><span>Password</span><input class="as-in" name="p" type="password" autocomplete="' + (tab === 'signup' ? 'new-password' : 'current-password') + '" maxlength="72" required></label>' +
      (tab === 'signup' ? '<div class="as-field"><span>Pick your animal</span><div class="as-avs" role="group" aria-label="Pick your animal">' + AV.map(function (a, i) { return '<button type="button" data-a="' + i + '" aria-pressed="' + (i === av) + '" aria-label="Animal ' + (i + 1) + '">' + a + '</button>'; }).join('') + '</div></div>' +
        '<p class="as-note">Don\'t use your real name. No email is needed, so write your password down somewhere safe: we can\'t reset it.</p>' : '') +
      '<button class="as-btn pri" type="submit">' + (tab === 'signup' ? 'Create account' : 'Log in') + '</button><p class="as-err" role="alert"></p></form>';
    open(tab === 'signup' ? 'Join The Arcade' : 'Log in', html, function (o) {
      o.querySelectorAll('.as-tab').forEach(function (b) { b.onclick = function () { authForm(b.dataset.t, after); }; });
      o.querySelectorAll('.as-avs button').forEach(function (b) { b.onclick = function () { av = +b.dataset.a; o.querySelectorAll('.as-avs button').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); }; });
      var f = o.querySelector('form');
      f.onsubmit = function (e) {
        e.preventDefault(); var u = f.u.value.trim(), p = f.p.value, er = o.querySelector('.as-err'), btn = f.querySelector('button[type=submit]');
        if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) { er.textContent = ERR.name_format; return; }
        if (tab === 'signup' && p.length < 6) { er.textContent = ERR.pass_short; return; }
        btn.disabled = true; er.textContent = '';
        api({ op: tab, name: u, pass: p, avatar: av }).then(function (j) {
          btn.disabled = false;
          if (!j.ok) { er.textContent = errText(j); return; }
          store(TK, j.token); store(NK, j.name); close(); refresh(true).then(function () { if (after) after(); else if (MODE === 'home') panel(tab === 'signup' ? 'add' : 'inbox'); });
        });
      };
    });
  }

  // ---------- state ----------
  var ST = null, pollT = null;
  function loggedIn() { return !!store(TK); }
  function refresh(force) {
    if (!loggedIn()) { ST = null; paintBtn(); return Promise.resolve(null); }
    return api({ op: 'me' }).then(function (j) {
      if (j.ok) { var before = ST ? ST.inbox[0] && ST.inbox[0].t : null; ST = j; paintBtn(); if (!force && before !== null && j.inbox[0] && j.inbox[0].t > (before || 0)) popNew(j.inbox[0]); }
      else if (j.err === 'login' || j.err === 'gone') { ST = null; store(TK, null); paintBtn(); }
      return ST;
    });
  }
  function popNew(it) {
    toast('<span>' + AV[it.a] + '</span><span>' + esc(it.from) + ' sent you</span>' + itemHTML(it.item) + '<button class="as-btn sm" id="as-see">See</button>', 6000);
    var b = document.getElementById('as-see'); if (b) b.onclick = function () { panel('inbox'); };
  }

  // ---------- home page ----------
  var btnHost = null;
  function paintBtn() {
    if (!btnHost) return; addCSS();
    if (!ST) { btnHost.innerHTML = '<button class="as-btn" id="as-login"><span class="as-av">👤</span>Log in</button><button class="as-btn pri" id="as-signup">Sign up</button>';
      btnHost.querySelector('#as-login').onclick = function () { authForm('login'); }; btnHost.querySelector('#as-signup').onclick = function () { authForm('signup'); }; return; }
    var n = ST.unread + ST.incoming.length;
    btnHost.innerHTML = '<button class="as-btn as-me" id="as-open" aria-label="Your account, friends and inbox' + (n ? ', ' + n + ' new' : '') + '"><span class="as-av">' + AV[ST.avatar] + '</span>' + esc(ST.name) + (n ? '<span class="as-dot">' + n + '</span>' : '') + '</button>';
    btnHost.querySelector('#as-open').onclick = function () { panel(ST.incoming.length && !ST.unread ? 'friends' : 'inbox'); };
  }
  function row(u, right, sub) { return '<li class="as-row"><span class="as-av">' + AV[u.a] + '</span><span class="as-name">' + esc(u.n) + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + (right || '') + '</li>'; }
  function panel(tab) {
    if (!ST) { authForm('signup'); return; }
    tab = tab || 'inbox';
    var tabs = [['inbox', 'Inbox' + (ST.unread ? ' (' + ST.unread + ')' : '')], ['friends', 'Friends' + (ST.incoming.length ? ' (' + ST.incoming.length + ' new)' : '')], ['add', 'Add a friend'], ['me', 'Me']];
    var body = '';
    if (tab === 'inbox') {
      body = ST.inbox.length ? '<ul class="as-list">' + ST.inbox.map(function (it) {
        var fr = ST.friends.some(function (f) { return f.n.toLowerCase() === it.from.toLowerCase(); });
        var sub = (it.ctx && it.ctx !== 'f' ? 'Gift after a ' + esc(GAME_NAMES[it.ctx] || it.ctx) + ' match · ' : '') + ago(it.t) + (it.t > ST.seen ? ' · <b style="color:var(--as-hot)">NEW</b>' : '');
        return '<li class="as-row"><span class="as-av">' + AV[it.a] + '</span><span class="as-name">' + esc(it.from) + '<small>' + sub + '</small></span>' + itemHTML(it.item) +
          (fr ? '<button class="as-btn sm" data-send="' + esc(it.from) + '">Send back</button>' : '<button class="as-btn sm" data-req="' + esc(it.from) + '">Add friend</button>') + '</li>';
      }).join('') + '</ul>' : '<p class="as-empty">Nothing yet. When friends send you emojis, stickers or gifts, they show up here.</p>';
    } else if (tab === 'friends') {
      body = (ST.incoming.length ? '<div class="as-sec">Friend requests</div><ul class="as-list">' + ST.incoming.map(function (u) { return row(u, '<button class="as-btn sm pri" data-acc="' + esc(u.n) + '">Accept</button><button class="as-btn sm ghost" data-dec="' + esc(u.n) + '">No thanks</button>'); }).join('') + '</ul>' : '') +
        '<div class="as-sec">Your friends</div>' + (ST.friends.length ? '<ul class="as-list">' + ST.friends.map(function (u) {
          return row(u, '<button class="as-btn sm pri" data-send="' + esc(u.n) + '">Send</button><span class="as-menu"><button class="as-btn sm ghost" data-more="' + esc(u.n) + '" aria-label="More for ' + esc(u.n) + '">⋯</button></span>');
        }).join('') + '</ul>' : '<p class="as-empty">No friends yet. Add one with their username in "Add a friend".</p>') +
        (ST.outgoing.length ? '<div class="as-sec">Waiting for them to accept</div><ul class="as-list">' + ST.outgoing.map(function (u) { return row(u, '<button class="as-btn sm ghost" data-can="' + esc(u.n) + '">Cancel</button>'); }).join('') + '</ul>' : '') +
        (ST.blocked.length ? '<div class="as-sec">Blocked</div><ul class="as-list">' + ST.blocked.map(function (u) { return row(u, '<button class="as-btn sm ghost" data-unb="' + esc(u.n) + '">Unblock</button>'); }).join('') + '</ul>' : '');
    } else if (tab === 'add') {
      body = '<form id="as-addf"><p>Type your friend\'s exact username. They\'ll get a request and have to accept it.</p><label class="as-field"><span>Username</span><input class="as-in" name="u" maxlength="16" autocomplete="off"></label><button class="as-btn pri" type="submit">Send friend request</button><p class="as-err" role="alert"></p></form>' +
        '<p class="as-note" style="margin-top:12px">Your username is <b>' + esc(ST.name) + '</b>. Tell it to friends you know so they can add you.</p>';
    } else {
      body = '<div class="as-field"><span>Your animal</span><div class="as-avs" role="group" aria-label="Your animal">' + AV.map(function (a, i) { return '<button type="button" data-av="' + i + '" aria-pressed="' + (i === ST.avatar) + '">' + a + '</button>'; }).join('') + '</div></div>' +
        '<p class="as-note">Only add people you know. If anyone bothers you, block them from the ⋯ menu in Friends, and tell a grown-up.</p><button class="as-btn warn" id="as-out">Log out</button>';
    }
    var html = '<div class="as-tabs" role="tablist">' + tabs.map(function (t) { return '<button class="as-tab" role="tab" data-t="' + t[0] + '" aria-selected="' + (t[0] === tab) + '">' + t[1] + '</button>'; }).join('') + '</div><div class="as-body">' + body + '</div>';
    open(AV[ST.avatar] + ' ' + ST.name, html, function (o) {
      o.querySelectorAll('.as-tab').forEach(function (b) { b.onclick = function () { panel(b.dataset.t); }; });
      var act = function (op, name, msg) { return api({ op: op, name: name }).then(function (j) { if (!j.ok) toast(esc(errText(j))); else if (msg) toast(msg); return refresh(true).then(function () { panel(tab); }); }); };
      o.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return; var d = b.dataset;
        if (d.send) picker(d.send);
        else if (d.req) act('request', d.req, 'Friend request sent to ' + esc(d.req) + '.');
        else if (d.acc) act('accept', d.acc, 'You and ' + esc(d.acc) + ' are now friends! 🎉');
        else if (d.dec) act('decline', d.dec);
        else if (d.can) act('cancel', d.can);
        else if (d.unb) act('unblock', d.unb);
        else if (d.more) {
          var host = b.parentNode, old = host.querySelector('.as-mlist'); if (old) { old.remove(); return; }
          var m = document.createElement('div'); m.className = 'as-mlist'; m.innerHTML = '<button data-unf="' + esc(d.more) + '">Unfriend</button><button data-blk="' + esc(d.more) + '" style="color:var(--as-hot)">Block</button>'; host.appendChild(m);
        }
        else if (d.unf) act('unfriend', d.unf, 'Removed ' + esc(d.unf) + ' from your friends.');
        else if (d.blk) act('block', d.blk, 'Blocked ' + esc(d.blk) + '. They can\'t send you anything now.');
        else if (d.av !== undefined) { api({ op: 'avatar', a: +d.av }).then(function () { refresh(true).then(function () { panel('me'); }); }); }
        else if (b.id === 'as-out') { api({ op: 'logout' }).then(function () { store(TK, null); store(NK, null); ST = null; paintBtn(); close(); toast('Logged out. See you soon!'); }); }
      });
      var f = o.querySelector('#as-addf');
      if (f) f.onsubmit = function (e) {
        e.preventDefault(); var u = f.u.value.trim(), er = f.querySelector('.as-err');
        if (!/^[A-Za-z0-9_]{3,16}$/.test(u)) { er.textContent = ERR.name_format; return; }
        api({ op: 'request', name: u }).then(function (j) {
          if (!j.ok) { er.textContent = errText(j); return; }
          er.className = 'as-err as-ok'; er.textContent = j.state === 'friends' ? 'You and ' + u + ' are now friends!' : 'Request sent! It shows up for ' + u + ' next time they look.'; f.u.value = ''; refresh(true);
        });
      };
      if (tab === 'inbox' && ST.unread && ST.inbox[0]) { var t = ST.inbox[0].t; api({ op: 'seen', t: t }).then(function () { ST.seen = t; ST.unread = 0; paintBtn(); }); }
    });
  }
  function picker(to, opts) {
    opts = opts || {}; var gifts = !!opts.gifts;
    var html = '<div class="as-body">' + (gifts ? '<p>Pick a gift for <b>' + esc(to) + '</b>.</p><div class="as-sgrid">' + GIFTS.map(function (g, i) { return '<button data-i="g' + i + '" aria-label="Send ' + esc(g.c) + '">' + itemHTML('g' + i) + '</button>'; }).join('') + '</div>' :
      '<div class="as-sec">Animated stickers</div><div class="as-sgrid">' + STICKERS.map(function (s, i) { return '<button data-i="s' + i + '" aria-label="Send ' + esc(s.c) + ' sticker">' + itemHTML('s' + i) + '</button>'; }).join('') + '</div>' +
      '<div class="as-sec">Emojis</div><div class="as-grid">' + EMOJI.map(function (e, i) { return '<button data-i="e' + i + '" aria-label="Send ' + e + '">' + e + '</button>'; }).join('') + '</div>') + '<p class="as-err" role="alert"></p></div>';
    open((gifts ? 'Gift for ' : 'Send to ') + to, html, function (o) {
      o.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-i]'); if (!b) return; var it = b.dataset.i;
        o.querySelectorAll('button[data-i]').forEach(function (x) { x.disabled = true; });
        api(gifts ? { op: 'gift', name: to, item: it, game: opts.game, room: opts.room } : { op: 'send', name: to, item: it }).then(function (j) {
          if (!j.ok) { o.querySelector('.as-err').textContent = errText(j); o.querySelectorAll('button[data-i]').forEach(function (x) { x.disabled = false; }); return; }
          if (opts.done) opts.done(it); else close();
          toast('<span>Sent</span>' + itemHTML(it) + '<span>to ' + esc(to) + '!</span>');
        });
      });
    });
  }

  function initHome() {
    addCSS();
    var host = document.getElementById('arcade-account');
    if (!host) { host = document.createElement('div'); host.id = 'arcade-account'; document.body.appendChild(host); }
    host.classList.add('as-root'); btnHost = host;
    paintBtn(); refresh(true);
    var poll = function () { if (document.visibilityState === 'visible' && loggedIn()) refresh(false); };
    pollT = setInterval(poll, 45000); document.addEventListener('visibilitychange', poll);
  }

  // ---------- online games: who did I just play? ----------
  function initMatch() {
    var NativeWS = window.WebSocket; if (!NativeWS) return;
    var cur = null, shown = {};
    function startMatch(room, ws) {
      if (!room || (cur && cur.room === room)) return;
      cur = { room: room, t: Date.now(), ws: ws || null };
      if (loggedIn()) api({ op: 'match', game: GAME, room: room });
    }
    function endMatch() {
      var m = cur; cur = null;
      if (!m || shown[m.room] || Date.now() - m.t < 15000) return;
      shown[m.room] = 1;
      if (!loggedIn()) {
        var k = 'arcade_social_hint'; if (store(k) === new Date().toDateString()) return; store(k, new Date().toDateString());
        setTimeout(function () { toast('🎁 Make an account on the home page to send gifts to players you meet online.', 6000); }, 1200); return;
      }
      setTimeout(function () { matchPop(m.room); }, 1200);
    }
    function matchPop(room) {
      api({ op: 'partners', game: GAME, room: room }).then(function (j) {
        if (!j.ok || !j.players || !j.players.length) return;
        if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
        refresh(true);
        var html = '<div class="as-body"><p>Good match! Send a friendly gift to ' + (j.players.length > 1 ? 'the players' : 'the player') + ' you just played.</p><ul class="as-list">' +
          j.players.map(function (p) {
            return '<li class="as-row"><span class="as-av">' + AV[p.a] + '</span><span class="as-name">' + esc(p.n) + (p.friend ? '<small>Your friend</small>' : '') + '</span><button class="as-btn sm pri" data-gift="' + esc(p.n) + '">🎁 Gift</button>' +
              (p.friend ? '' : p.asked ? '<button class="as-btn sm" disabled>Asked</button>' : '<button class="as-btn sm" data-req="' + esc(p.n) + '">Add friend</button>') + '</li>';
          }).join('') + '</ul><div class="as-acts"><button class="as-btn ghost" data-close>Not now</button></div></div>';
        var build = function () {
          open('Good game!', html, function (o) {
            o.addEventListener('click', function (e) {
              var b = e.target.closest('button'); if (!b) return;
              if (b.dataset.close !== undefined) close();
              else if (b.dataset.gift) picker(b.dataset.gift, { gifts: true, game: GAME, room: room, done: function () { close(); } });
              else if (b.dataset.req) api({ op: 'request', name: b.dataset.req }).then(function (r) { b.disabled = true; b.textContent = r.ok ? (r.state === 'friends' ? 'Friends!' : 'Asked') : 'Try later'; });
            });
          });
        };
        build();
      });
    }
    function sniffOut(data, ws) {
      var m; try { m = typeof data === 'string' ? JSON.parse(data) : null; } catch (e) { return; } if (!m || typeof m !== 'object') return;
      if (GAME === 'skyrift-brawl') {
        if (m.t === 'join' && /^m-/.test(m.room || '')) startMatch(String(m.room).slice(0, 64), ws);
        else if (m.t === 'leave' && cur && m.room === cur.room) endMatch();
      } else if (m.t === 'leave' && cur) endMatch();
    }
    function sniffIn(data, ws) {
      if (GAME === 'skyrift-brawl' || typeof data !== 'string' || data.charCodeAt(0) !== 123 || data.length > 20000) return;
      var m; try { m = JSON.parse(data); } catch (e) { return; }
      if (m && m.t === 'start' && Array.isArray(m.roster)) {
        var ids = m.roster.filter(function (r) { return r && !r.isBot; }).map(function (r) { return String(r.id); }).sort().join('.');
        var key = ('s' + (m.seed != null ? m.seed : '') + '-' + (m.mapId != null ? m.mapId : '') + '-' + ids).replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 64);
        startMatch(key, ws);
      } else if (m && m.t === 'disconnected' && cur) endMatch();
    }
    function WS(url, protocols) {
      var ws = protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
      var send = ws.send; ws.send = function (d) { try { sniffOut(d, ws); } catch (e) {} return send.apply(ws, arguments); };
      ws.addEventListener('message', function (e) { try { sniffIn(e.data, ws); } catch (er) {} });
      ws.addEventListener('close', function () { if (cur && cur.ws === ws) endMatch(); });
      return ws;
    }
    WS.prototype = NativeWS.prototype; WS.CONNECTING = 0; WS.OPEN = 1; WS.CLOSING = 2; WS.CLOSED = 3;
    window.WebSocket = WS;
    window.__arcadeSocialMatch = { start: startMatch, end: endMatch };
  }

  window.ArcadeSocial = { panel: panel, signup: function () { authForm('signup'); }, login: function () { authForm('login'); }, items: { EMOJI: EMOJI, STICKERS: STICKERS, GIFTS: GIFTS, AV: AV } };
  if (MODE === 'match') initMatch();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initHome); else initHome();
})();
