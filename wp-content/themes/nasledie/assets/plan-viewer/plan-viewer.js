/* Просмотр планировки на весь экран с приближением, по принципу карт.
   Разметка: <div data-nsl-plan="…/plans/имя/plan.json" style="background-image:…page.webp">. Папку делает site/tools/plan_from_pdf.js из векторного PDF.
   На экране один canvas размером с экран. Каждый кадр рисуется из слоёв: page.webp (1680 px), base.webp (4096 px)
   и плитки 8192 / 16384 px. Берётся слой не грубее экрана, а приближение ограничено самым подробным слоем,
   поэтому план не бывает растянут и пикселей не видно. Соседние плитки грузятся заранее. */
(function () {
  if (window.nslPlanViewer) return;
  window.nslPlanViewer = true;
  var MAX = 10, STEP = 3, KEEP = 40, plans = {};

  function icon(d) { return '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  function image(src) {
    return new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () { im.decode ? im.decode().then(function () { ok(im); }, function () { ok(im); }) : ok(im); };
      im.onerror = function () { no(new Error('не загрузилась ' + src)); };
      im.src = src;
    });
  }
  function getPlan(url) {
    if (!plans[url]) {
      // ?v=… из адреса plan.json ставим всем файлам плана, чтобы не смешались старые и новые
      var dir = url.replace(/[^\/]*$/, ''), q = (url.match(/\?.*$/) || [''])[0];
      plans[url] = Promise.all([fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); }), image(dir + 'base.webp' + q), image(dir + 'page.webp' + q)])
        .then(function (a) { return { dir: dir, q: q, meta: a[0], base: a[1], page: a[2], tiles: new Map() }; });
      plans[url].catch(function () { delete plans[url]; });
    }
    return plans[url];
  }

  function open(el) {
    var back = document.activeElement, root = document.createElement('div');
    root.className = 'nsl-pv';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Планировка');
    // вид по макету заказчицы от 24.12.2026: лупа и крестик справа вверху, название этажа внизу, без подсказок
    root.innerHTML = '<canvas></canvas><p class="nsl-pv__name"></p><p class="nsl-pv__say" role="status"></p>' +
      '<div class="nsl-pv__bar"><button type="button" data-a="zoom" aria-label="Приблизить">' + icon('M14.1 8.05a6.05 6.05 0 1 1-12.1 0a6.05 6.05 0 0 1 12.1 0M12.4 12.4l3.4 3.4') + '</button>' +
      '<button type="button" data-a="close" aria-label="Закрыть">' + icon('M4.2 4.2l9.6 9.6M13.8 4.2l-9.6 9.6') + '</button></div>';
    var cv = root.firstChild, g = cv.getContext('2d', { alpha: false }), say = root.querySelector('.nsl-pv__say');
    var name = root.querySelector('.nsl-pv__name'), bZoom = root.querySelector('[data-a=zoom]');
    name.textContent = el.getAttribute('data-nsl-title') || '';
    var plan = null, W, H, D, pw, ph, max = MAX, s = 1, x = 0, y = 0, anim = 0, frame = 0, turn = 0, closed = false;
    document.body.appendChild(root);
    var html = document.documentElement, oldOv = html.style.overflow;
    html.style.overflow = 'hidden';

    // двигать можно в пределах чертежа (box — его границы в долях), а не пустых полей вокруг
    function fence(p, size, a, b, view) {
      var from = size * a, len = size * (b - a);
      return len <= view ? (view - len) / 2 - from : Math.min(-from, Math.max(view - len - from, p));
    }
    function clamp() {
      var b = plan.meta.box || [0, 0, 1, 1];
      x = fence(x, pw * s, b[0], b[2], W);
      y = fence(y, ph * s, b[1], b[3], H);
    }
    function layout() {
      W = root.clientWidth; H = root.clientHeight; D = window.devicePixelRatio || 1;
      cv.width = Math.round(W * D); cv.height = Math.round(H * D);
      if (plan) {
        var L = plan.meta.levels, r = L[0].w / L[0].h;
        pw = Math.min(W * 0.88, (H - Math.min(200, H * 0.35)) * r); ph = pw / r;
        max = Math.max(1, Math.min(MAX, L[L.length - 1].w / (pw * D)));
        s = Math.min(s, max);
        clamp();
      }
      draw();
    }
    function draw() { if (!frame) frame = requestAnimationFrame(paint); }

    function tile(L, r, c) {
      var k = r + '_' + c, id = L.w + '/' + k, t = plan.tiles.get(id);
      if (L.skip[k]) return L.skip[k];
      if (t) { t.turn = turn; plan.tiles.delete(id); plan.tiles.set(id, t); return t.im; }
      t = { im: null, turn: turn };
      plan.tiles.set(id, t);
      image(plan.dir + id + '.webp' + plan.q).then(function (im) { t.im = im; if (!closed) draw(); }, function () { plan.tiles.delete(id); });
      return null;
    }
    function paint() {
      frame = 0; turn++;
      if (closed) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = plan ? plan.meta.bg : '#f2f0f0';
      g.fillRect(0, 0, cv.width, cv.height);
      if (!plan) return;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      var ox = x * D, oy = y * D, w = pw * s * D, h = ph * s * D, Ls = plan.meta.levels, miss = 0, lv = 0;
      // крупную картинку сильно не уменьшаем: тонкие линии рвутся
      g.drawImage(w <= plan.page.naturalWidth ? plan.page : plan.base, ox, oy, w, h);
      while (lv < Ls.length - 1 && Ls[lv].w < w * 0.995) lv++;
      if (lv) {
        var L = Ls[lv], T = plan.meta.tile, k = w / L.w, cols = Math.ceil(L.w / T), rows = Math.ceil(L.h / T);
        var c0 = Math.floor(-ox / k / T), c1 = Math.floor((cv.width - ox) / k / T), r0 = Math.floor(-oy / k / T), r1 = Math.floor((cv.height - oy) / k / T);
        for (var r = Math.max(0, r0 - 1); r <= Math.min(rows - 1, r1 + 1); r++) {
          for (var c = Math.max(0, c0 - 1); c <= Math.min(cols - 1, c1 + 1); c++) {
            var t = tile(L, r, c);
            if (r < r0 || r > r1 || c < c0 || c > c1) continue;
            if (!t) { miss++; continue; }
            // края плиток — по целым пикселям, чтобы между ними не было швов
            var X = Math.round(ox + c * T * k), Y = Math.round(oy + r * T * k);
            var X2 = Math.round(ox + Math.min(L.w, (c + 1) * T) * k), Y2 = Math.round(oy + Math.min(L.h, (r + 1) * T) * k);
            if (typeof t === 'string') { g.fillStyle = t; g.fillRect(X, Y, X2 - X, Y2 - Y); } else g.drawImage(t, X, Y, X2 - X, Y2 - Y);
          }
        }
        // лишнее из памяти убираем, но не то, что нужно этому кадру, иначе плитки грузились бы по кругу
        plan.tiles.forEach(function (v, id) { if (plan.tiles.size > KEEP && v.im && v.turn !== turn) plan.tiles.delete(id); });
      }
      var near = s > 1.05;
      bZoom.setAttribute('aria-label', near ? 'Показать план целиком' : 'Приблизить');
      name.classList.toggle('is-off', near);
      root.nsl = { s: s, x: x, y: y, max: max, level: Ls[lv].w, need: Math.round(w), miss: miss, cache: plan.tiles.size };
    }
    function zoomAt(ns, cx, cy) {
      if (!plan) return;
      ns = Math.max(1, Math.min(max, ns));
      x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns;
      clamp(); draw();
    }
    // плавное приближение: сначала считаем конечное положение, потом едем к нему по прямой.
    // Если ограничивать края на каждом кадре, план по дороге уезжает вбок рывком.
    function zoomTo(ns, cx, cy) {
      if (!plan) return;
      cancelAnimationFrame(anim);
      var s0 = s, x0 = x, y0 = y, t0 = 0;
      ns = Math.max(1, Math.min(max, ns));
      if (Math.abs(ns / s0 - 1) < 0.001) return;
      x = cx - (cx - x0) * ns / s0; y = cy - (cy - y0) * ns / s0; s = ns;
      clamp();
      var x1 = x, y1 = y;
      s = s0; x = x0; y = y0;
      anim = requestAnimationFrame(function tick(t) {
        if (closed) return;
        if (!t0) t0 = t;
        var k = Math.min(1, (t - t0) / 320), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2;
        s = s0 * Math.pow(ns / s0, e);
        var p = (s - s0) / (ns - s0);
        x = x0 + (x1 - x0) * p; y = y0 + (y1 - y0) * p;
        draw();
        if (k < 1) anim = requestAnimationFrame(tick); else { s = ns; x = x1; y = y1; }
      });
    }
    var wait = setTimeout(function () { say.textContent = 'Загружаю план…'; }, 500);
    getPlan(el.getAttribute('data-nsl-plan')).then(function (p) {
      if (closed) return;
      plan = p;
      layout();
      clearTimeout(wait); say.textContent = '';
      root.setAttribute('data-ready', '1');
    }, function (e) { clearTimeout(wait); say.textContent = 'Не удалось загрузить план. Закройте и попробуйте ещё раз.'; console.warn(e); });

    // жесты: один палец двигает, два приближают, короткое нажатие приближает к точке и обратно
    var pts = {}, moved = false, multi = false, down = null;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    root.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button)) return;
      cancelAnimationFrame(anim);
      try { root.setPointerCapture(e.pointerId); } catch (_) {}
      if (!list().length) { moved = multi = false; down = { x: e.clientX, y: e.clientY }; }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (list().length > 1) multi = true;
    });
    root.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId];
      if (!p) return;
      var a = list();
      if (a.length === 1) {
        if (!moved && !multi && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
        moved = true;
        x += e.clientX - p.x; y += e.clientY - p.y;
        p.x = e.clientX; p.y = e.clientY;
        clamp(); draw();
      } else if (a.length === 2) {
        var d0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        p.x = e.clientX; p.y = e.clientY;
        var d1 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), nx = (a[0].x + a[1].x) / 2, ny = (a[0].y + a[1].y) / 2;
        x += nx - mx; y += ny - my;
        zoomAt(d0 ? s * d1 / d0 : s, nx, ny);
      }
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (!list().length && e.type === 'pointerup' && !moved && !multi) zoomTo(s > 1.05 ? 1 : STEP, e.clientX, e.clientY);
    }
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    root.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    root.addEventListener('wheel', function (e) { e.preventDefault(); cancelAnimationFrame(anim); zoomAt(s * Math.exp(-e.deltaY / (e.ctrlKey ? 100 : 400)), e.clientX, e.clientY); }, { passive: false });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') close(); else zoomTo(s > 1.05 ? 1 : STEP, W / 2, H / 2);
    });
    function key(e) { if (e.key === 'Escape') close(); }
    function close() {
      closed = true;
      cancelAnimationFrame(anim); cancelAnimationFrame(frame);
      window.removeEventListener('resize', layout); document.removeEventListener('keydown', key);
      html.style.overflow = oldOv;
      cv.width = cv.height = 0;
      root.remove();
      if (back && back.focus) back.focus({ preventScroll: true });
    }
    window.addEventListener('resize', layout);
    document.addEventListener('keydown', key);
    layout();
    root.tabIndex = -1; root.focus({ preventScroll: true });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-nsl-plan]');
    if (el && !document.querySelector('.nsl-pv')) { e.preventDefault(); open(el); }
  });

  // общий вид загружается заранее, когда план появляется на экране
  function warm() {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (v) { if (v.isIntersecting) { io.unobserve(v.target); getPlan(v.target.getAttribute('data-nsl-plan')).catch(function () {}); } });
    });
    document.querySelectorAll('[data-nsl-plan]').forEach(function (el) { io.observe(el); });
  }
  // страницу приближают пальцами, не открывая план: на месте меньшей картинки ставим base.webp
  function pageZoom() {
    var big = window.visualViewport.scale > 1.3;
    document.querySelectorAll('[data-nsl-plan]').forEach(function (el) {
      el = el.querySelector('.nsl-pic, .pic') || el;
      if (big === !!el.nslBig) return;
      if (!big) { el.nslBig = false; el.style.backgroundImage = el.nslBg; return; }
      if (el.nslWait) return;
      el.nslWait = true;
      getPlan(el.closest('[data-nsl-plan]').getAttribute('data-nsl-plan')).then(function (p) {
        el.nslWait = false;
        if (el.nslBig || window.visualViewport.scale <= 1.3) return;
        el.nslBig = true; el.nslBg = el.style.backgroundImage;
        el.style.backgroundImage = 'url("' + p.base.src + '")';
      }, function () { el.nslWait = false; });
    });
  }
  if (window.visualViewport) window.visualViewport.addEventListener('resize', pageZoom);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', warm); else warm();
})();
