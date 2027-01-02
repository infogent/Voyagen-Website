(function () {
  var IOS = 'https://apps.apple.com/app/apple-store/id6779936325?pt=128439476&ct=Website%20voyagen.ai&mt=8';
  var ANDROID = 'https://play.google.com/store/apps/details?id=com.aiapp.voyagen&referrer=utm_source%3Dwebsite%26utm_medium%3Dlanding%26utm_campaign%3Dvoyagen_ai';
  var ua = navigator.userAgent;
  var store = /android/i.test(ua) ? ANDROID : /iphone|ipad|ipod/i.test(ua) ? IOS : null;

  // Download page: phones go straight to their own store.
  if (store && document.body.hasAttribute('data-redirect')) { location.replace(store); return; }

  // Copyright year: follows the calendar, never earlier than the year in the page.
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = Math.max(Number(el.textContent), new Date().getFullYear());
  });

  // "Get the app" buttons open the right store on a phone.
  if (store) document.querySelectorAll('[data-smart]').forEach(function (a) { a.href = store; });

  // Current numbers from the Infogent Studio. The ones in the HTML stay if this fails.
  var list = document.getElementById('by-country'), asof = document.getElementById('asof');
  if (list && asof && window.fetch) fetch('/numbers.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !(d.destinations > 0) || !(d.countries > 0)) return;
    document.querySelectorAll('[data-n]').forEach(function (el) {
      var key = el.getAttribute('data-n'), v = d[key];
      // The Studio sends a plain number; the app speaks at least that many languages.
      if (key === 'languages' && typeof v === 'number') v += '+';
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

  // Story sample: the narration from the app, one file per language.
  var box = document.getElementById('listen');
  if (box) (function () {
    var go = document.getElementById('listen-btn'), note = document.getElementById('listen-note'), label = document.getElementById('listen-label');
    var intro = note.textContent, audio = new Audio(), lang = 'en', speed = 1;
    var show = function (playing) {
      box.classList.toggle('playing', playing); label.textContent = playing ? 'Stop' : 'Listen';
    };
    var stop = function () { audio.pause(); show(false); };
    var fail = function () {
      stop(); note.textContent = 'The narration could not play in this browser. You can read the story here and hear it in the app.';
    };
    audio.onended = stop;
    box.addEventListener('change', function (e) {
      if (e.target.name === 'story-speed') {
        speed = Number(e.target.value); audio.playbackRate = speed;
        return;
      }
      stop(); note.textContent = intro; lang = e.target.value;
      box.querySelectorAll('.listen-text p').forEach(function (p) { p.hidden = p.lang !== lang; });
    });
    go.addEventListener('click', function () {
      if (box.classList.contains('playing')) { stop(); return; }
      note.textContent = intro; show(true);
      audio.src = 'assets/voice/' + lang + '.mp3';
      // Loading a new file resets the speed, so both values are set each time.
      audio.defaultPlaybackRate = audio.playbackRate = speed;
      // Stopping before the sound has loaded is reported as AbortError, which is not a fault.
      audio.play().catch(function (e) { if (e.name !== 'AbortError') fail(); });
    });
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
