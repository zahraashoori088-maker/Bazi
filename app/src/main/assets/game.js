(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var FA = '۰۱۲۳۴۵۶۷۸۹';
  function fa(n) { return String(n).replace(/\d/g, function (d) { return FA[d]; }); }
  function rnd(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  var hasBridge = typeof window.Android !== 'undefined';

  /* ---------------- Sound ---------------- */
  var soundOn = localStorage.getItem('zs_sound') !== '0';
  var actx = null;
  function beep(freq, dur, type, vol, slide) {
    if (!soundOn) return;
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(actx.destination);
      o.start(t); o.stop(t + dur);
    } catch (e) {}
  }
  var sfx = {
    good: function () { beep(660, 0.12, 'triangle', 0.18, 990); },
    combo: function () { beep(880, 0.18, 'square', 0.08, 1760); },
    bad: function () { beep(180, 0.3, 'sawtooth', 0.15, 80); },
    tick: function () { beep(520, 0.1, 'sine', 0.15); },
    go: function () { beep(780, 0.3, 'triangle', 0.2, 1200); },
    end: function () { beep(500, 0.5, 'triangle', 0.15, 200); },
    click: function () { beep(400, 0.05, 'sine', 0.08); }
  };
  function vib() { if (hasBridge && Android.vibrate) try { Android.vibrate(30); } catch (e) {} }
  function updSoundBtn() { $('sndToggle').textContent = soundOn ? '🔊 صدا روشن' : '🔇 صدا خاموش'; }
  $('sndToggle').onclick = function () { soundOn = !soundOn; localStorage.setItem('zs_sound', soundOn ? '1' : '0'); updSoundBtn(); sfx.click(); };
  updSoundBtn();

  /* ---------------- Screens ---------------- */
  var current = 'menu';
  function show(id) {
    document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('active', s.id === id); });
    current = id;
    if (id === 'modes') refreshBests();
    if (id === 'records') renderRecords();
  }
  document.querySelectorAll('[data-go]').forEach(function (b) {
    b.addEventListener('click', function () { sfx.click(); if (game.running) stopGame(); show(b.getAttribute('data-go')); });
  });
  function toast(msg) { var t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2200); }

  /* ---------------- Version / update ---------------- */
  var ver = hasBridge && Android.getVersionName ? Android.getVersionName() : 'نسخه وب';
  $('verName').textContent = fa(ver);
  $('btnUpdate').onclick = function () {
    sfx.click();
    if (hasBridge && Android.checkUpdate) Android.checkUpdate();
    else toast('به‌روزرسانی فقط در نسخه اندروید فعال است');
  };

  /* ---------------- Records ---------------- */
  var MODE_NAMES = { stroop: 'رنگ و کلمه', math: 'حساب سریع', target: 'شکار هدف', mixed: 'چالش ترکیبی' };
  function getRec(m) { try { return JSON.parse(localStorage.getItem('zs_rec_' + m)) || []; } catch (e) { return []; } }
  function addRec(m, s) {
    var r = getRec(m), best = r.length ? r[0].s : 0;
    var d = new Date();
    var ds = d.toLocaleDateString ? (function () { try { return d.toLocaleDateString('fa-IR'); } catch (e) { return d.toDateString(); } })() : '';
    r.push({ s: s, d: ds }); r.sort(function (a, b) { return b.s - a.s; }); r = r.slice(0, 5);
    localStorage.setItem('zs_rec_' + m, JSON.stringify(r));
    return s > best && s > 0;
  }
  function refreshBests() {
    document.querySelectorAll('[data-best]').forEach(function (e) {
      var r = getRec(e.getAttribute('data-best'));
      e.textContent = r.length ? '🏆 رکورد: ' + fa(r[0].s) : 'هنوز رکوردی نیست';
    });
  }
  var recMode = 'stroop';
  function renderRecords() {
    document.querySelectorAll('#recTabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-r') === recMode); });
    var r = getRec(recMode), ol = $('recList'); ol.innerHTML = '';
    if (!r.length) { ol.innerHTML = '<li class="empty">هنوز رکوردی ثبت نشده — بازی کن!</li>'; return; }
    var medals = ['🥇', '🥈', '🥉', '۴', '۵'];
    r.forEach(function (x, i) {
      var li = document.createElement('li');
      li.style.animationDelay = (i * 0.06) + 's';
      li.innerHTML = '<span class="rk">' + medals[i] + '</span><small>' + (x.d || '') + '</small><b>' + fa(x.s) + '</b>';
      ol.appendChild(li);
    });
  }
  document.querySelectorAll('#recTabs button').forEach(function (b) {
    b.onclick = function () { sfx.click(); recMode = b.getAttribute('data-r'); renderRecords(); };
  });
  $('btnReset').onclick = function () {
    if (confirm('همه رکوردها پاک شوند؟')) { Object.keys(MODE_NAMES).forEach(function (m) { localStorage.removeItem('zs_rec_' + m); }); renderRecords(); toast('رکوردها پاک شد'); }
  };

  /* ---------------- Game core ---------------- */
  var ROUND = 60;
  var game = { running: false, paused: false };
  var panels = { stroop: $('pStroop'), math: $('pMath'), target: $('pTarget') };

  document.querySelectorAll('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () { sfx.click(); startGame(b.getAttribute('data-mode')); });
  });

  function startGame(mode) {
    stopGame();
    game = {
      mode: mode, sub: null, running: false, paused: false, starting: true,
      score: 0, combo: 0, maxCombo: 0, lives: 3, level: 1, correct: 0, total: 0,
      time: ROUND, last: 0, q: null, qTime: 0, qMax: 1, targets: [], spawnT: 0, switchT: 0
    };
    show('game');
    $('pauseOv').classList.remove('on');
    clearArena();
    setSub(mode === 'mixed' ? pick(['stroop', 'math', 'target']) : mode, true);
    updHud();
    countdown(function () {
      game.starting = false; game.running = true; game.last = performance.now();
      nextQuestion();
      requestAnimationFrame(loop);
    });
  }

  function countdown(cb) {
    var el = $('countdown'), n = 3, me = game;
    el.classList.add('on');
    (function step() {
      if (current !== 'game' || game !== me) { if (game === me) el.classList.remove('on'); return; }
      if (n === 0) { el.innerHTML = '<span>برو!</span>'; sfx.go(); setTimeout(function () { if (game !== me) return; el.classList.remove('on'); if (current === 'game') cb(); }, 500); return; }
      el.innerHTML = '<span>' + fa(n) + '</span>'; sfx.tick(); n--; setTimeout(step, 750);
    })();
  }

  function stopGame() {
    game.running = false;
    clearArena();
  }

  function setSub(sub, silent) {
    game.sub = sub;
    Object.keys(panels).forEach(function (k) { panels[k].classList.toggle('on', k === sub); });
    if (sub !== 'target') clearArena();
    game.switchT = 10;
    if (!silent && game.mode === 'mixed') banner({ stroop: '🎨 رنگ و کلمه!', math: '🧮 حساب سریع!', target: '🎯 شکار هدف!' }[sub]);
  }

  function banner(t) { var b = $('banner'); b.textContent = t; b.classList.add('show'); clearTimeout(banner._t); banner._t = setTimeout(function () { b.classList.remove('show'); }, 1400); }

  function loop(now) {
    if (!game.running) return;
    var dt = Math.min(0.1, (now - game.last) / 1000); game.last = now;
    if (!game.paused) {
      game.time -= dt;
      if (game.mode === 'mixed') {
        game.switchT -= dt;
        if (game.switchT <= 0) {
          var opts = ['stroop', 'math', 'target'].filter(function (s) { return s !== game.sub; });
          setSub(pick(opts)); nextQuestion();
        }
      }
      if (game.sub === 'target') updateTargets(dt);
      else if (game.q) {
        game.qTime -= dt;
        var bar = game.sub === 'stroop' ? $('sQT') : $('mQT');
        var f = Math.max(0, game.qTime / game.qMax);
        bar.style.width = (f * 100) + '%';
        bar.style.background = f < 0.3 ? '#ff5252' : '#fff';
        if (game.qTime <= 0) { wrong(null, 'وقت تمام!'); }
      }
      var tf = Math.max(0, game.time / ROUND);
      $('hTime').style.width = (tf * 100) + '%';
      $('hTime').classList.toggle('low', game.time < 10);
      if (game.time <= 0 || game.lives <= 0) { endGame(); return; }
    }
    requestAnimationFrame(loop);
  }

  function updHud() {
    $('hScore').textContent = fa(game.score);
    var m = mult();
    $('hCombo').textContent = '×' + fa(m) + (game.combo > 1 ? ' (' + fa(game.combo) + ')' : '');
    $('hCombo').classList.toggle('hot', m > 1);
    $('hLevel').textContent = fa(game.level);
    var h = ''; for (var i = 0; i < 3; i++) h += i < game.lives ? '❤️' : '🖤';
    $('hLives').textContent = h;
  }
  function mult() { return Math.min(5, 1 + Math.floor(game.combo / 5)); }

  function floater(x, y, text, color) {
    var f = document.createElement('div'); f.className = 'fl'; f.textContent = text;
    f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.color = color || '#fff';
    $('floaters').appendChild(f); setTimeout(function () { f.remove(); }, 800);
  }
  function centerOf(el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

  function right(el, base, speedFrac) {
    game.correct++; game.total++; game.combo++;
    if (game.combo > game.maxCombo) game.maxCombo = game.combo;
    var pts = Math.round((base + Math.round(10 * (speedFrac || 0))) * mult());
    game.score += pts;
    var newLevel = Math.min(12, 1 + Math.floor(game.correct / 7));
    if (newLevel > game.level) { game.level = newLevel; banner('⬆ سطح ' + fa(newLevel)); }
    if (game.combo > 0 && game.combo % 5 === 0) { sfx.combo(); banner('🔥 ترکیب ×' + fa(mult())); } else sfx.good();
    if (el) { var c = centerOf(el); floater(c[0], c[1], '+' + fa(pts), '#69f0ae'); }
    updHud();
  }
  function wrong(el, msg) {
    game.total++; game.combo = 0; game.lives--;
    sfx.bad(); vib();
    var st = $('stage'); st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake');
    if (el) { var c = centerOf(el); floater(c[0], c[1], msg || '✖', '#ff5252'); }
    else if (msg) banner(msg);
    updHud();
    if (game.lives > 0 && game.sub !== 'target') nextQuestion();
  }

  function nextQuestion() {
    if (game.sub === 'stroop') stroopQ();
    else if (game.sub === 'math') mathQ();
    else game.q = null;
  }

  /* ----- Stroop ----- */
  var COLORS = [
    { n: 'قرمز', c: '#ff1744' }, { n: 'آبی', c: '#2979ff' }, { n: 'سبز', c: '#00c853' },
    { n: 'زرد', c: '#ffd600' }, { n: 'بنفش', c: '#aa00ff' }, { n: 'نارنجی', c: '#ff6d00' }
  ];
  function stroopQ() {
    var count = game.level < 3 ? 4 : 6;
    var set = shuffle(COLORS.slice()).slice(0, count);
    var ink = pick(set);
    var word = Math.random() < 0.8 ? pick(set.filter(function (c) { return c !== ink; })) : ink;
    var w = $('sWord'); w.textContent = word.n; w.style.color = ink.c;
    w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop');
    var g = $('sBtns'); g.innerHTML = ''; g.classList.toggle('c3', count === 6);
    // at higher levels button labels lie too: label text shows another colour name
    var tricky = game.level >= 6;
    set.forEach(function (c) {
      var b = document.createElement('button'); b.className = 'cbtn';
      b.style.background = c.c;
      b.textContent = tricky && Math.random() < 0.5 ? pick(COLORS).n : c.n;
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (!game.running || game.paused || game.sub !== 'stroop') return;
        if (c === ink) { right(b, 10, game.qTime / game.qMax); nextQuestion(); }
        else wrong(b, '✖');
      });
      g.appendChild(b);
    });
    game.qMax = game.qTime = Math.max(1.3, 3.4 - game.level * 0.18);
    game.q = { ink: ink };
  }

  /* ----- Math ----- */
  function mathQ() {
    var L = game.level, ops = ['+', '-'];
    if (L >= 3) ops.push('×');
    if (L >= 5) ops.push('÷');
    var op = pick(ops), a, b, c;
    var max = 9 + L * 5;
    if (op === '+') { a = rnd(1, max); b = rnd(1, max); c = a + b; }
    else if (op === '-') { a = rnd(2, max); b = rnd(1, a); c = a - b; }
    else if (op === '×') { a = rnd(2, Math.min(12, 3 + L)); b = rnd(2, Math.min(12, 2 + L)); c = a * b; }
    else { b = rnd(2, Math.min(12, 2 + L)); c = rnd(2, Math.min(12, 2 + L)); a = b * c; }
    var truth = Math.random() < 0.5, shown = c;
    if (!truth) {
      var offs = [1, 2, 3, -1, -2, -3, 10, -10];
      if (op === '×' || op === '÷') offs.push(a > 0 ? b : 1, -b);
      do { shown = c + pick(offs); } while (shown === c || shown < 0);
    }
    var e = $('mEq');
    e.textContent = fa(a) + ' ' + op + ' ' + fa(b) + ' = ' + fa(shown);
    e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop');
    game.qMax = game.qTime = Math.max(1.4, 3.8 - L * 0.2);
    game.q = { truth: truth };
  }
  function answerMath(val, el) {
    if (!game.running || game.paused || game.sub !== 'math' || !game.q) return;
    if (val === game.q.truth) { right(el, 10, game.qTime / game.qMax); nextQuestion(); }
    else wrong(el, '✖');
  }
  $('mYes').addEventListener('pointerdown', function (e) { e.preventDefault(); answerMath(true, this); });
  $('mNo').addEventListener('pointerdown', function (e) { e.preventDefault(); answerMath(false, this); });

  /* ----- Targets ----- */
  function clearArena() {
    if (game.targets) game.targets.forEach(function (t) { t.el.remove(); });
    game.targets = [];
    $('arena').innerHTML = '';
  }
  function spawnTarget() {
    var ar = $('arena'), W = ar.clientWidth, H = ar.clientHeight;
    if (!W || !H) return;
    var L = game.level;
    var r = Math.random(), type = 'good';
    var bombP = Math.min(0.32, 0.1 + L * 0.02);
    if (r < bombP) type = 'bomb'; else if (r < bombP + 0.08) type = 'gold';
    var size = Math.max(46, 84 - L * 3) * (type === 'gold' ? 0.8 : 1);
    var life = Math.max(1.0, 2.4 - L * 0.12) * (type === 'bomb' ? 1.3 : 1);
    var x = rnd(size / 2 + 4, W - size / 2 - 4), y = rnd(size / 2 + 4, H - size / 2 - 4);
    var spd = L >= 3 ? (30 + L * 12) : 0, ang = Math.random() * Math.PI * 2;
    var el = document.createElement('div');
    el.className = 'tgt ' + type;
    if (type === 'bomb') el.textContent = '💣';
    var t = { el: el, type: type, x: x, y: y, size: size, life: life, max: life, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, dead: false };
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      if (t.dead || !game.running || game.paused) return;
      t.dead = true; el.classList.add('hit');
      setTimeout(function () { el.remove(); }, 260);
      if (type === 'bomb') wrong(el, '💥');
      else right(el, type === 'gold' ? 30 : 10, t.life / t.max);
    });
    ar.appendChild(el);
    game.targets.push(t);
    placeTarget(t);
  }
  function placeTarget(t) {
    var s = Math.max(0, t.size * (0.35 + 0.65 * (t.life / t.max)));
    t.el.style.width = s + 'px'; t.el.style.height = s + 'px';
    t.el.style.left = t.x + 'px'; t.el.style.top = t.y + 'px';
    t.el.style.fontSize = (s * 0.5) + 'px';
  }
  function updateTargets(dt) {
    var ar = $('arena'), W = ar.clientWidth, H = ar.clientHeight, L = game.level;
    game.spawnT -= dt;
    if (game.spawnT <= 0) {
      spawnTarget();
      game.spawnT = Math.max(0.32, 1.0 - L * 0.06) * (0.7 + Math.random() * 0.6);
    }
    game.targets = game.targets.filter(function (t) {
      if (t.dead) return false;
      t.life -= dt;
      t.x += t.vx * dt; t.y += t.vy * dt;
      var h = t.size / 2;
      if (t.x < h || t.x > W - h) { t.vx = -t.vx; t.x = Math.max(h, Math.min(W - h, t.x)); }
      if (t.y < h || t.y > H - h) { t.vy = -t.vy; t.y = Math.max(h, Math.min(H - h, t.y)); }
      if (t.life <= 0) {
        t.el.remove();
        if (t.type !== 'bomb') {
          // missed a target: combo resets and 2 seconds are lost
          game.combo = 0; game.time -= 2; game.total++;
          var r = ar.getBoundingClientRect();
          floater(r.left + t.x, r.top + t.y, '−۲ ثانیه', '#ffab40');
          updHud();
        }
        return false;
      }
      placeTarget(t);
      return true;
    });
  }
  // tapping empty arena = small miss (no life lost)
  $('arena').addEventListener('pointerdown', function (e) {
    if (!game.running || game.paused || e.target !== this) return;
    game.combo = 0; updHud(); beep(240, 0.06, 'sine', 0.06);
  });

  /* ----- Pause / end ----- */
  function pause() { if (!game.running || game.paused) return; game.paused = true; $('pauseOv').classList.add('on'); }
  function resume() { if (!game.running) return; game.paused = false; game.last = performance.now(); $('pauseOv').classList.remove('on'); }
  $('btnPause').onclick = function () { sfx.click(); pause(); };
  $('btnResume').onclick = function () { sfx.click(); resume(); };
  $('btnQuit').onclick = function () { sfx.click(); stopGame(); $('pauseOv').classList.remove('on'); show('menu'); };

  function endGame() {
    game.running = false;
    clearArena();
    sfx.end(); vib();
    var isNew = addRec(game.mode, game.score);
    $('oTitle').textContent = (game.lives <= 0 ? 'جان‌ها تمام شد!' : 'وقت تمام شد!') + ' · ' + MODE_NAMES[game.mode];
    $('oScore').textContent = fa(game.score);
    $('oNew').style.display = isNew ? 'block' : 'none';
    $('oCombo').textContent = fa(game.maxCombo);
    $('oAcc').textContent = fa(game.total ? Math.round(game.correct * 100 / game.total) : 0) + '٪';
    $('oLevel').textContent = fa(game.level);
    show('over');
  }
  $('btnAgain').onclick = function () { sfx.click(); startGame(game.mode || 'stroop'); };

  /* ----- Android hooks ----- */
  window.handleBack = function () {
    if (current === 'game') {
      if (game.running) { if (game.paused) resume(); else pause(); return true; }
      stopGame(); show('menu'); return true;
    }
    if (current !== 'menu') { show('menu'); return true; }
    return false;
  };
  window.onAppPause = function () { pause(); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
})();
