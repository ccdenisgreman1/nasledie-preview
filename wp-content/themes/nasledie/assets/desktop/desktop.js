(function () {
  var d = document, $ = function (s, r) { return (r || d).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || d).querySelectorAll(s)); };
  var root = d.documentElement;

  // Загрузка фото: за 3 экрана до появления, а когда страница готова, остальные догружаются по порядку, по 3 сразу.
  // При экономии трафика и медленной связи работает только первое правило.
  root.classList.add('js');
  var cuts = $$('.cut img'), conn = navigator.connection || {};
  function wake(im) {
    if (im.dataset.srcset) { im.srcset = im.dataset.srcset; im.src = im.dataset.src; delete im.dataset.srcset; delete im.dataset.src; }
    im.loading = 'eager';
  }
  cuts.forEach(function (im) {
    function ok() { im.classList.add('ok'); }
    if (im.complete && im.naturalWidth) ok(); else { im.addEventListener('load', ok); im.addEventListener('error', ok); }
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); wake($('img', e.target)); } }); }, { rootMargin: '300% 0px' });
    $$('.cut').forEach(function (e) { io.observe(e); });
  } else cuts.forEach(wake);
  function rest() {
    if (conn.saveData || /2g|3g/.test(conn.effectiveType || '')) return;
    var q = $$('.hero .ph img').concat(cuts, $$('.serv .pic img'));
    function next() {
      var im = q.shift(); if (!im) return;
      if (im.complete && im.naturalWidth && !im.dataset.srcset) return next();
      im.addEventListener('load', next, { once: true }); im.addEventListener('error', next, { once: true }); wake(im);
    }
    next(); next(); next();
  }
  if (d.readyState === 'complete') rest(); else addEventListener('load', rest);

  // шапка: прозрачная на фото, прячется при прокрутке вниз, возвращается при прокрутке вверх
  var top = $('.top'), photo = $('.hero,.vh'), last = window.scrollY, dir = 0;
  function head() {
    var y = window.scrollY, over = photo && y < photo.offsetHeight - top.offsetHeight;
    if (Math.abs(y - last) > 4) { dir = y > last ? 1 : -1; last = y; }
    top.classList.toggle('on-photo', !!over && (y < 40 || dir > 0));
    top.classList.toggle('solid', y >= 40 && dir < 0);
    top.classList.toggle('away', y > 160 && dir > 0);
  }
  addEventListener('scroll', head, { passive: true }); addEventListener('resize', head); head();

  // Главная: снимки вилл сменяют друг друга по мере прокрутки, название в списке подсвечивается следом.
  // Остановились между двумя виллами: кадр сам доезжает до ближайшей. Наведение на название показывает эту виллу.
  // Прокрутку страницы не перехватываем. При «уменьшить движение» остаётся простая смена по наведению.
  var heroBox = $('.hero');
  if (heroBox) {
    var hero = $$('.hero li a'), phs = $$('.hero .ph'), pos = 0, goal = 0, hov = -1, raf = 0, idle = 0, prev = 0;
    var calm = matchMedia('(prefers-reduced-motion:reduce)').matches, N = phs.length;
    var paint = function () {
      var on = Math.round(pos);
      phs.forEach(function (p, i) {
        var k = i - pos, vis = k > -1 && k < 1;
        p.classList.toggle('is', vis);
        if (!vis) return;
        wake($('img', p));
        // следующий снимок поднимается снизу и накрывает прежний, оба чуть сдвигаются внутри
        p.style.transform = 'translate3d(0,' + (k > 0 ? k * 100 : k * 30) + '%,0)';
        $('img', p).style.transform = 'translate3d(0,' + (k > 0 ? -k * 35 : 0) + '%,0)';
      });
      hero.forEach(function (a, i) { a.classList.toggle('is', i === on); });
    };
    var tick = function (now) {
      var dt = Math.max(1, Math.min(50, now - prev)); prev = now;
      pos += (goal - pos) * (1 - Math.exp(-dt / 170));
      if (Math.abs(goal - pos) < .0008) { pos = goal; raf = 0; } else raf = requestAnimationFrame(tick);
      paint();
    };
    var glide = function (g) {
      goal = g;
      if (calm) { pos = Math.round(g); return paint(); }
      if (!raf && goal !== pos) { prev = performance.now(); raf = requestAnimationFrame(tick); }
    };
    // место прокрутки в виллах: у каждой есть участок покоя, между ними плавный ход
    var place = function () {
      var len = heroBox.offsetHeight - innerHeight, q = len > 0 ? Math.max(0, Math.min(1, scrollY / len)) * (N - 1) : 0;
      var i = Math.min(N - 2, Math.floor(q)), f = Math.max(0, Math.min(1, (q - i - .2) / .6));
      return i + f * f * (3 - 2 * f);
    };
    if (!calm) {
      heroBox.classList.add('run');
      addEventListener('scroll', function () {
        if (scrollY > heroBox.offsetHeight && pos === N - 1) return;
        hov = -1; glide(place()); clearTimeout(idle);
        idle = setTimeout(function () { if (hov < 0) glide(Math.round(place())); }, 180);
      }, { passive: true });
      pos = goal = Math.round(place());
    }
    paint();
    hero.forEach(function (a, i) {
      a.addEventListener('mouseenter', function () { hov = i; glide(i); });
      a.addEventListener('focus', function () { if (a.matches(':focus-visible')) { hov = i; glide(i); } });
    });
    $('.hero ul').addEventListener('mouseleave', function () { if (hov >= 0 && !calm) { hov = -1; glide(Math.round(place())); } });
  }

  // услуги: открыт один пункт, рядом его картинка
  var acc = $$('.acc section');
  acc.forEach(function (s, i) {
    $('button', s).addEventListener('click', function () {
      var open = !s.classList.contains('open');
      acc.forEach(function (o) { var y = o === s && open; o.classList.toggle('open', y); $('button', o).setAttribute('aria-expanded', y); });
      if (open) $$('.serv .pic img').forEach(function (m, k) { m.classList.toggle('is', k === i); });
    });
  });

  // проекты: сетка или список
  var views = $$('[data-view]');
  views.forEach(function (b) {
    b.addEventListener('click', function () {
      views.forEach(function (o) { o.setAttribute('aria-pressed', o === b); $('#' + o.dataset.view).hidden = o !== b; });
      try { sessionStorage.setItem('nsl-view', b.dataset.view); } catch (e) {}
    });
    try { if (sessionStorage.getItem('nsl-view') === b.dataset.view && b.dataset.view !== 'grid') b.click(); } catch (e) {}
  });
  var peek = $('.peek');
  if (peek) {
    var rows = $$('.tab a.tr'), pics = $$('img', peek);
    rows.forEach(function (r, i) {
      r.addEventListener('mouseenter', function () { pics.forEach(function (p, k) { p.loading = 'eager'; p.classList.toggle('is', k === i); }); peek.classList.add('is'); });
      r.addEventListener('mousemove', function (e) {
        var w = peek.offsetWidth, h = peek.offsetHeight;
        var x = Math.min(innerWidth - w - 24, e.clientX + 28), y = Math.max(24, Math.min(innerHeight - h - 24, e.clientY - h / 2));
        peek.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      });
      r.addEventListener('mouseleave', function () { peek.classList.remove('is'); });
    });
  }

  // этажи
  var tabs = $$('[role=tab]');
  function floor(t, focus) {
    tabs.forEach(function (o) { var on = o === t; o.setAttribute('aria-selected', on); o.tabIndex = on ? 0 : -1; $('#' + o.getAttribute('aria-controls')).hidden = !on; });
    if (focus) t.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { floor(t); });
    t.addEventListener('keydown', function (e) { var s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) floor(tabs[(i + s + tabs.length) % tabs.length], true); });
  });

  // план приближается по нажатию (не по наведению: иначе он срабатывал бы посреди прокрутки) и следует за курсором.
  // Планы из PDF (.big) по нажатию открывает на весь экран plan-viewer.js
  $$('.sheet:not(.big)').forEach(function (s) {
    var pic = $('.pic', s), k = +s.dataset.zoom || 2;
    function at(e) {
      var r = s.getBoundingClientRect();
      pic.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
    }
    function off() { s.classList.remove('zoomed'); pic.style.transform = ''; }
    s.addEventListener('click', function (e) {
      if (s.classList.contains('zoomed')) return off();
      at(e); s.classList.add('zoomed'); pic.style.transform = 'scale(' + k + ')';
    });
    s.addEventListener('mousemove', function (e) { if (s.classList.contains('zoomed')) at(e); });
    s.addEventListener('mouseleave', off);
  });

  // просмотр кадров галереи
  var shots = $$('.gal button');
  if (shots.length) {
    var lb = d.createElement('dialog'), cur = 0; lb.className = 'lb'; lb.setAttribute('aria-label', 'Просмотр изображений');
    var ic = function (p) { return '<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="' + p + '"/></svg>'; };
    lb.innerHTML = '<img alt=""><button class="p" aria-label="Предыдущее">' + ic('M16 4l-9 9 9 9') + '</button><button class="n" aria-label="Следующее">' + ic('M10 4l9 9-9 9') + '</button><button class="x" aria-label="Закрыть">' + ic('M5 5l16 16M21 5L5 21') + '</button><p class="ct"></p>';
    d.body.appendChild(lb);
    var im = $('img', lb), go = function (n) {
      cur = (n + shots.length) % shots.length; var t = $('img', shots[cur]);
      var full = shots[cur].dataset.full, big = new Image(), me = cur;
      wake(t); im.src = t.currentSrc || full; im.alt = t.alt; // сразу кадр со страницы, затем полный размер
      big.onload = function () { if (me === cur) { im.src = full; [1, -1].forEach(function (k) { new Image().src = shots[(me + k + shots.length) % shots.length].dataset.full; }); } };
      big.src = full; $('.ct', lb).textContent = (cur + 1) + ' / ' + shots.length;
    };
    shots.forEach(function (b, i) { b.addEventListener('click', function () { go(i); lb.showModal(); root.style.overflow = 'hidden'; }); });
    $('.p', lb).onclick = function () { go(cur - 1); }; $('.n', lb).onclick = function () { go(cur + 1); }; $('.x', lb).onclick = function () { lb.close(); };
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.close(); });
    lb.addEventListener('close', function () { root.style.overflow = ''; shots[cur].focus({ preventScroll: true }); });
    lb.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });
  }

  // заявка: макет, данные никуда не отправляются
  $$('.ask form').forEach(function (f) {
    var tel = f.elements.phone, say = $('.say', f);
    tel.addEventListener('input', function () {
      var n = tel.value.replace(/\D/g, '').replace(/^[78]/, '').slice(0, 10), o = '+7';
      if (n) o += ' (' + n.slice(0, 3); if (n.length > 3) o += ') ' + n.slice(3, 6); if (n.length > 6) o += '-' + n.slice(6, 8); if (n.length > 8) o += '-' + n.slice(8);
      tel.value = n || /\d/.test(tel.value) ? o : '';
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var badN = !f.elements.name.value.trim(), badT = tel.value.replace(/\D/g, '').length !== 11;
      f.elements.name.setAttribute('aria-invalid', badN); tel.setAttribute('aria-invalid', badT);
      say.textContent = badN ? 'Напишите, как к вам обращаться.' : badT ? 'Проверьте номер: нужно 10 цифр после +7.' : 'Это макет: форма пока не отправляет заявки.';
      if (badN) f.elements.name.focus(); else if (badT) tel.focus();
    });
  });
})();
