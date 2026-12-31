/* Samu · Forever 2027 — shared behaviour
   - Music lives OUTSIDE <main>, so it keeps playing while pages swap.
   - Pages swap in place (fetch + DOM swap). If that is blocked (file://),
     normal navigation is used and music state is restored from sessionStorage.
*/
(function () {
  'use strict';

  var STATE_KEY = 'samu-music';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var audio = document.getElementById('bgm');
  var dock = document.getElementById('musicDock');
  var dockBtn = document.getElementById('musicPlay');
  var muteBtn = document.getElementById('musicMute');
  var dockLabel = document.getElementById('musicLabel');
  var veil = document.getElementById('veil');
  var teardowns = [];

  /* ---------- Music state (survives navigation + reloads) ---------- */
  function loadState() {
    try { return JSON.parse(sessionStorage.getItem(STATE_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveState(extra) {
    var s = Object.assign(loadState(), extra || {});
    s.time = audio.currentTime || s.time || 0;
    s.muted = audio.muted;
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: ignore */ }
  }

  function paintDock() {
    var playing = !audio.paused;
    dock.classList.toggle('is-playing', playing);
    dockBtn.textContent = playing ? '❚❚' : '▶';
    dockBtn.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
    dockBtn.setAttribute('aria-pressed', String(playing));
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', audio.muted ? 'Unmute music' : 'Mute music');
    dockLabel.textContent = playing ? (audio.muted ? 'Muted' : 'Playing') : 'Paused';
  }

  function playMusic() {
    audio.volume = 0.35;
    var p = audio.play();
    if (p && p.catch) {
      p.then(function () { saveState({ playing: true }); paintDock(); })
       .catch(function () { paintDock(); });
    }
  }

  function setupMusic() {
    audio.loop = true; // loops automatically
    audio.addEventListener('ended', function () { audio.currentTime = 0; playMusic(); });
    audio.addEventListener('play', paintDock);
    audio.addEventListener('pause', function () { paintDock(); saveState({ playing: false }); });
    audio.addEventListener('volumechange', paintDock);

    dockBtn.addEventListener('click', function () {
      if (audio.paused) playMusic(); else audio.pause();
    });
    muteBtn.addEventListener('click', function () {
      audio.muted = !audio.muted;
      saveState();
      paintDock();
    });

    // Restore state from the previous page
    var s = loadState();
    if (s.muted) audio.muted = true;
    if (s.time) {
      audio.addEventListener('loadedmetadata', function once() {
        audio.removeEventListener('loadedmetadata', once);
        if (s.time < audio.duration) audio.currentTime = s.time;
      });
    }
    if (s.playing) {
      // Browsers may block this on a fresh load; we then wait for the first tap.
      playMusic();
      var resume = function () {
        document.removeEventListener('pointerdown', resume, true);
        if (audio.paused && loadState().playing) playMusic();
      };
      document.addEventListener('pointerdown', resume, true);
    }
    paintDock();

    window.addEventListener('pagehide', function () { saveState(); });
  }

  // First tap on the welcome screen starts the music (autoplay needs a user gesture).
  function armFirstGesture() {
    var once = function () {
      document.removeEventListener('pointerdown', once, true);
      if (audio.paused && !loadState().stopped) playMusic();
    };
    document.addEventListener('pointerdown', once, true);
  }

  /* ---------- Sky: stars (built once) ---------- */
  function buildSky() {
    var host = document.getElementById('sky-stars');
    if (!host || host.childElementCount) return;
    var frag = document.createDocumentFragment();
    var n = window.innerWidth < 600 ? 70 : 130;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'star';
      s.style.left = Math.random() * 100 + '%';
      s.style.top = Math.random() * 100 + '%';
      s.style.setProperty('--d', (2 + Math.random() * 3).toFixed(2) + 's');
      s.style.setProperty('--delay', (Math.random() * 4).toFixed(2) + 's');
      s.style.transform = 'scale(' + (0.6 + Math.random()).toFixed(2) + ')';
      frag.appendChild(s);
    }
    host.appendChild(frag);
  }

  /* ---------- Hearts on tap / float ---------- */
  function floatHeart(x, y) {
    var h = document.createElement('span');
    h.className = 'float-heart';
    h.textContent = ['♥', '♡', '❤'][Math.floor(Math.random() * 3)];
    h.style.left = (x == null ? Math.random() * 100 : x) + (x == null ? '%' : 'px');
    h.style.top = (y == null ? 80 + Math.random() * 15 : y) + (y == null ? '%' : 'px');
    h.style.setProperty('--t', (3 + Math.random() * 2).toFixed(1) + 's');
    h.style.setProperty('--x', (Math.random() * 120 - 60).toFixed(0) + 'px');
    h.style.setProperty('--r', (Math.random() * 60 - 30).toFixed(0) + 'deg');
    h.style.fontSize = (14 + Math.random() * 16).toFixed(0) + 'px';
    document.body.appendChild(h);
    setTimeout(function () { h.remove(); }, 5200);
  }
  function heartRain(count, every) {
    if (reduceMotion) return;
    var timer = setInterval(function () { floatHeart(); }, every || 900);
    teardowns.push(function () { clearInterval(timer); });
    for (var i = 0; i < (count || 4); i++) setTimeout(floatHeart, i * 250);
  }

  /* ---------- Reveal on scroll (IntersectionObserver) ---------- */
  function revealOnView(selector) {
    var els = document.querySelectorAll(selector);
    if (!('IntersectionObserver' in window) || reduceMotion) {
      els.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.2 });
    els.forEach(function (el) { io.observe(el); });
    teardowns.push(function () { io.disconnect(); });
  }

  /* ---------- Image fallbacks (no broken images) ---------- */
  function guardImages(root) {
    root.querySelectorAll('img[data-fallback]').forEach(function (img) {
      img.addEventListener('error', function () {
        var box = img.closest('.frame');
        if (box) {
          var fb = document.createElement('div');
          fb.className = 'fallback';
          fb.innerHTML = '<p>Add your photo as<br><code>' + img.getAttribute('data-fallback') + '</code></p>';
          box.appendChild(fb);
          img.style.visibility = 'hidden';
        } else {
          img.style.display = 'none';
        }
      });
    });
  }

  /* ---------- Page behaviours ---------- */
  var pages = {};

  pages.welcome = function () {
    armFirstGesture();
    heartRain(3, 1400);
  };

  pages.surprise = function () {
    heartRain(3, 1100);
  };

  pages.letter = function (root) {
    var env = root.querySelector('#env');
    var paper = root.querySelector('#paper');
    var text = root.querySelector('#letterText');
    var seal = root.querySelector('#nextSeal');
    var hint = root.querySelector('#envHint');
    var opened = false;

    var LETTER = [
      'প্রিয় সামু,',
      'নতুন বছরের শুরুতে তোমাকে একটা কথাই বলতে চাই...',
      'তুমি আমার জীবনের এমন একজন মানুষ, যার কথা ভাবলেই অজান্তে মুখে হাসি চলে আসে।',
      'হয়তো আমাদের মধ্যে কখনো অভিমান হবে, ভুল বোঝাবুঝি হবে, কিন্তু আমি চাই প্রতিটা কঠিন মুহূর্ত পেরিয়েও আমাদের সুন্দর অনুভূতিগুলো বেঁচে থাকুক।',
      '২০২৭ সাল তোমার জীবনে অনেক আনন্দ, শান্তি আর সফলতা নিয়ে আসুক।',
      'তোমার সব স্বপ্ন পূরণ হোক। আর তোমার প্রতিটা সুন্দর মুহূর্তের গল্পে আমিও যেন থাকতে পারি।',
      'Happy New Year, Samu! ❤️'
    ].join('\n\n');

    function typeOut() {
      if (reduceMotion) { text.textContent = LETTER; finish(); return; }
      var chars = Array.from(LETTER), i = 0;
      text.classList.add('caret');
      (function step() {
        text.textContent = chars.slice(0, ++i).join('');
        if (i < chars.length) {
          var c = chars[i - 1];
          var d = c === '\n' ? 320 : c === ' ' ? 16 : /[.,!।]/.test(c) ? 110 : 30;
          setTimeout(step, d);
        } else { text.classList.remove('caret'); finish(); }
      })();
    }

    function finish() {
      var sign = document.createElement('p');
      sign.className = 'sign';
      sign.innerHTML = 'Forever Yours, <span class="sig" style="font-size:2rem;line-height:1;display:inline-block;animation:none">ʏᴇᴀɢᴇʀ</span>';
      root.querySelector('.paper').appendChild(sign);
      seal.hidden = false;
      seal.classList.add('enter');
    }

    function open() {
      if (opened) return;
      opened = true;
      env.classList.add('open');
      env.setAttribute('aria-expanded', 'true');
      hint.hidden = true;
      setTimeout(function () { paper.classList.add('unfold'); }, 700);
      setTimeout(typeOut, 1400);
      for (var i = 0; i < 14; i++) setTimeout(function () { floatHeart(); }, i * 120);
      heartRain(0);
    }

    env.addEventListener('click', open);
    env.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  };

  pages.memories = function (root) {
    revealOnView('.frame');
    heartRain(2, 1600);
  };

  pages.celebrate = function (root) {
    var canvas = root.querySelector('#confetti');
    var title = root.querySelector('#hello');
    var goodbye = root.querySelector('#goodbye');
    if (!canvas || reduceMotion) {
      if (goodbye) goodbye.hidden = true;
      if (title) title.style.opacity = '1';
      return;
    }

    // Goodbye 2026 → Hello 2027 sequence
    var t1 = setTimeout(function () {
      goodbye.style.transition = 'opacity .8s';
      goodbye.style.opacity = '0';
      title.classList.add('enter');
    }, 1800);
    teardowns.push(function () { clearTimeout(t1); });

    var ctx = canvas.getContext('2d');
    var pieces = [], running = true;
    function size() { canvas.width = innerWidth; canvas.height = innerHeight; }
    size();
    window.addEventListener('resize', size);
    teardowns.push(function () { window.removeEventListener('resize', size); });
    var colors = ['#E9C77A', '#FFB6D0', '#FF6B9D', '#FFF8FC'];
    for (var i = 0; i < 90; i++) {
      pieces.push({ x: Math.random() * canvas.width, y: Math.random() * -canvas.height,
        vy: 1 + Math.random() * 2.2, vx: Math.random() * 1.2 - 0.6, s: 4 + Math.random() * 5,
        r: Math.random() * 6.28, c: colors[i % colors.length] });
    }
    (function loop() {
      if (!running) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pieces.forEach(function (p) {
        p.y += p.vy; p.x += p.vx + Math.sin(p.y / 40) * 0.5; p.r += 0.04;
        if (p.y > canvas.height + 10) { p.y = -10; p.x = Math.random() * canvas.width; }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.shadowBlur = 8; ctx.shadowColor = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
      });
      requestAnimationFrame(loop);
    })();
    teardowns.push(function () { running = false; });
    heartRain(3, 1300);
  };

  pages.forever = function () {
    heartRain(4, 900);
  };

  /* ---------- Navigation: in-place page swap ---------- */
  var busy = false;

  function runPage(root) {
    var name = root.getAttribute('data-page');
    guardImages(root);
    if (pages[name]) pages[name](root);
  }

  function clearPage() {
    teardowns.forEach(function (fn) { try { fn(); } catch (e) {} });
    teardowns = [];
  }

  function swapTo(url, push) {
    if (busy) return;
    busy = true;
    var stage = document.getElementById('stage');
    veil.classList.add('on');
    stage.classList.add('is-leaving');

    var fetched = fetch(url, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); });

    var delay = new Promise(function (res) { setTimeout(res, reduceMotion ? 0 : 750); });

    Promise.all([fetched, delay]).then(function (results) {
      var doc = new DOMParser().parseFromString(results[0], 'text/html');
      var newStage = doc.getElementById('stage');
      if (!newStage) throw new Error('no stage');

      clearPage();
      document.title = doc.title;
      document.body.className = doc.body.className;
      stage.replaceWith(newStage);
      newStage.id = 'stage';
      newStage.classList.remove('is-leaving');
      newStage.classList.add('is-entering');
      window.scrollTo(0, 0);
      if (push) history.pushState({ url: url }, '', url);

      requestAnimationFrame(function () {
        newStage.classList.remove('is-entering');
        veil.classList.remove('on');
      });
      runPage(newStage);
      busy = false;
    }).catch(function () {
      // file:// or blocked fetch: fall back to a normal page load
      location.href = url;
    });
  }

  function onNavClick(e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href.indexOf('.html') === -1 || a.target === '_blank') return;
    if (a.origin !== location.origin) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (a.href === location.href) return;
    swapTo(a.href, true);
  }

  window.addEventListener('popstate', function () {
    swapTo(location.href, false);
  });

  /* ---------- Boot ---------- */
  document.addEventListener('click', onNavClick);

  document.addEventListener('DOMContentLoaded', function () {
    buildSky();
    setupMusic();
    runPage(document.getElementById('stage'));
  });
})();
