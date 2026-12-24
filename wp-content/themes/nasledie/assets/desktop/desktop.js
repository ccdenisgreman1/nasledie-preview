(function () {
  var d = document, $ = function (s, r) { return (r || d).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || d).querySelectorAll(s)); };
  var root = d.documentElement;

  // появление фото
  if ('IntersectionObserver' in window) {
    root.classList.add('js');
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -6% 0px' });
    $$('.cut').forEach(function (e) { io.observe(e); });
  }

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

  // главная: название виллы переключает фото первого экрана
  var hero = $$('.hero li a'), phs = $$('.hero .ph');
  hero.forEach(function (a, i) {
    function on() {
      var im = $('img', phs[i]);
      if (im.dataset.srcset) { im.srcset = im.dataset.srcset; im.src = im.dataset.src; delete im.dataset.srcset; }
      function show() { if (!a.classList.contains('is')) return; phs.forEach(function (p, k) { p.classList.toggle('is', k === i); }); }
      hero.forEach(function (b) { b.classList.toggle('is', b === a); });
      im.decode ? im.decode().then(show, show) : show();
    }
    a.addEventListener('mouseenter', on); a.addEventListener('focus', on);
  });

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

  // план приближается под курсором; если есть слои из PDF, по нажатию открывается на весь экран
  $$('.sheet').forEach(function (s) {
    var pic = $('.pic', s), k = +s.dataset.zoom || 2, big = s.dataset.big, loaded;
    s.addEventListener('mouseenter', function () {
      s.classList.add('zoomed');
      if (big && !loaded) { loaded = new Image(); loaded.onload = function () { pic.style.backgroundImage = 'url("' + big + '")'; }; loaded.src = big; }
    });
    s.addEventListener('mousemove', function (e) {
      if (e.target.closest('button')) return;
      var r = s.getBoundingClientRect();
      pic.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
      pic.style.transform = 'scale(' + k + ')';
    });
    s.addEventListener('mouseleave', function () { s.classList.remove('zoomed'); pic.style.transform = ''; });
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
      im.src = shots[cur].dataset.full; im.alt = t.alt; $('.ct', lb).textContent = (cur + 1) + ' / ' + shots.length;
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
