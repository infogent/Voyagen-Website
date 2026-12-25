(function () {
  var IOS = 'https://apps.apple.com/app/apple-store/id6779936325?pt=128439476&ct=Website%20voyagen.ai&mt=8';
  var ANDROID = 'https://play.google.com/store/apps/details?id=com.aiapp.voyagen&referrer=utm_source%3Dwebsite%26utm_medium%3Dlanding%26utm_campaign%3Dvoyagen_ai';
  var ua = navigator.userAgent;
  var store = /android/i.test(ua) ? ANDROID : /iphone|ipad|ipod/i.test(ua) ? IOS : null;

  // Download page: phones go straight to their own store.
  if (store && document.body.hasAttribute('data-redirect')) { location.replace(store); return; }

  // "Get the app" buttons open the right store on a phone.
  if (store) document.querySelectorAll('[data-smart]').forEach(function (a) { a.href = store; });

  // Current numbers from the Infogent Studio. The ones in the HTML stay if this fails.
  var list = document.getElementById('by-country'), asof = document.getElementById('asof');
  if (list && asof && window.fetch) fetch('/numbers.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !(d.destinations > 0) || !(d.countries > 0)) return;
    document.querySelectorAll('[data-n]').forEach(function (el) {
      var v = d[el.getAttribute('data-n')];
      if (v) el.textContent = v;
    });
    var top = (d.topCountries || []).filter(function (c) { return c.name && c.destinations > 0; })
      .sort(function (a, b) { return b.destinations - a.destinations; }).slice(0, 11);
    if (!top.length) return;
    list.style.setProperty('--max', top[0].destinations);
    list.replaceChildren.apply(list, top.map(function (c) {
      var li = document.createElement('li'), name = document.createElement('span'), line = document.createElement('i'), count = document.createElement('b');
      name.textContent = c.name; count.textContent = c.destinations;
      line.style.setProperty('--n', c.destinations);
      li.append(name, line, count);
      return li;
    }));
    var more = d.countries - top.length;
    asof.textContent = (more > 0 ? 'And ' + more + ' more ' + (more === 1 ? 'country' : 'countries') + '. ' : '') + 'Destination count as of ' +
      new Date(d.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
  }).catch(function () {});

  var btn = document.querySelector('.menu-btn'), menu = document.getElementById('menu');
  if (btn && menu) {
    var set = function (open) {
      menu.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', function () { set(!menu.classList.contains('open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('open')) { set(false); btn.focus(); }
    });
  }

  // The video loads from YouTube only after a tap.
  var play = document.getElementById('play'), video = document.getElementById('video');
  if (play && video) play.addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/vzLahrPKf-M?autoplay=1&rel=0&playsinline=1';
    f.title = 'Voyagen demo video';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allowFullscreen = true;
    video.replaceChildren(f);
    f.focus();
  });

  // Story sample: read aloud by the browser, with the current word marked.
  var box = document.getElementById('listen'), synth = window.speechSynthesis;
  if (box) (function () {
    var go = document.getElementById('listen-btn'), note = document.getElementById('listen-note'), label = document.getElementById('listen-label');
    var idle = label.textContent;
    var REGION = { en: 'en-GB', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', de: 'de-DE', ar: 'ar-SA' };
    var speeds = document.getElementById('listen-speed');
    var intro = note.textContent, run = 0, speed = 1, pos = 0;
    var current = function () { return box.querySelector('.listen-text p:not([hidden])'); };
    var stop = function () {
      run++;
      // Some phones drop the next story if cancel() is called while nothing is playing.
      if (synth && (synth.speaking || synth.pending)) synth.cancel();
      var p = current(); p.textContent = p.textContent;
      box.classList.remove('playing'); label.textContent = idle;
    };
    var voiceFor = function (lang) {
      var all = synth.getVoices().filter(function (v) { return v.lang.toLowerCase().slice(0, 2) === lang; });
      return all.filter(function (v) { return /natural|google|premium|enhanced/i.test(v.name); })[0] || all[0];
    };
    if (!synth) go.hidden = speeds.hidden = true;
    else synth.getVoices(); // starts loading the voice list
    box.addEventListener('change', function (e) {
      if (e.target.name === 'story-speed') {
        speed = Number(e.target.value);
        if (!box.classList.contains('playing')) return;
        // The speed of a running voice cannot change, so go on from the current word.
        // The short wait is for browsers that drop speech started right after cancel().
        var from = pos; stop(); box.classList.add('playing'); label.textContent = 'Stop';
        var id = run; setTimeout(function () { if (id === run) play(from); }, 80);
        return;
      }
      stop(); note.textContent = intro;
      box.querySelectorAll('.listen-text p').forEach(function (p) { p.hidden = p.lang !== e.target.value; });
    });
    go.addEventListener('click', function () {
      if (box.classList.contains('playing')) stop(); else play(0);
    });
    function play(from) {
      var p = current(), text = p.textContent, voice = voiceFor(p.lang);
      if (!voice && synth.getVoices().length) {
        note.textContent = 'This browser has no voice for that language. You can read the story here and hear it in the app.';
        return;
      }
      stop(); pos = from;
      var id = run, u = new SpeechSynthesisUtterance(text.slice(from));
      u.lang = voice ? voice.lang.replace('_', '-') : REGION[p.lang]; if (voice) u.voice = voice; u.rate = .95 * speed;
      u.onboundary = function (e) {
        if (id !== run || (e.name && e.name !== 'word')) return;
        var at = from + e.charIndex, word = text.slice(at).match(/^\S+/); if (!word) return;
        pos = at;
        var m = document.createElement('mark'); m.textContent = word[0];
        p.replaceChildren(text.slice(0, at), m, text.slice(at + word[0].length));
      };
      u.onend = function () { if (id === run) stop(); };
      u.onerror = function () {
        if (id !== run) return;
        stop(); note.textContent = 'The sample could not play in this browser. You can read the story here and hear it in the app.';
      };
      box.classList.add('playing'); label.textContent = 'Stop'; note.textContent = intro;
      synth.speak(u);
    }
    window.addEventListener('pagehide', stop);
  })();

  // Phone download bar appears once the store buttons have scrolled away,
  // and steps aside while the pilot button is on screen so it never covers it.
  var bar = document.getElementById('getbar'), dl = document.getElementById('download'), pilot = document.getElementById('pilot');
  if (bar && dl && 'IntersectionObserver' in window) {
    var past = false, atPilot = false;
    var show = function () { bar.hidden = !past || atPilot; };
    new IntersectionObserver(function (entries) {
      var e = entries[entries.length - 1];
      past = !e.isIntersecting && e.boundingClientRect.top <= 0; show();
    }).observe(dl);
    if (pilot) new IntersectionObserver(function (entries) {
      atPilot = entries[entries.length - 1].isIntersecting; show();
    }, { rootMargin: '0px 0px 40px 0px' }).observe(pilot);
  }
})();
