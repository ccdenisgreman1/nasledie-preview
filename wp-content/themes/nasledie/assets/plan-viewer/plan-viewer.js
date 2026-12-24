/* Просмотр планировки из PDF.
   Разметка: <div data-nsl-plan="…/plan.pdf" data-nsl-plan-preview="…/plan.png">.
   Клик открывает план на весь экран. Сразу видна картинка-превью, затем PDF рисуется поверх (pdf.js).
   После каждого приближения видимая часть перерисовывается из вектора, поэтому линии остаются чёткими.
   pdf.js и сам PDF загружаются только после клика. */
(function () {
  if (window.nslPlanViewer) return;
  window.nslPlanViewer = true;
  var BASE = document.currentScript.src.replace(/plan-viewer\/plan-viewer\.js.*$/, '');
  var MAX = 10, STEP = 3, libP = null, docs = {};

  function icon(d) { return '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  function lib() {
    return libP || (libP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = BASE + 'pdfjs/pdf.min.js';
      s.onload = function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdfjs/pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = function () { libP = null; no(new Error('pdf.js не загрузился')); };
      document.head.appendChild(s);
    }));
  }
  function getPage(url) {
    if (!docs[url]) {
      docs[url] = lib().then(function (l) { return l.getDocument({ url: url, isEvalSupported: false, disableRange: true }).promise; })
        .then(function (d) { return d.getPage(1); });
      docs[url].catch(function () { delete docs[url]; });
    }
    return docs[url];
  }

  function open(el) {
    var url = el.getAttribute('data-nsl-plan'), back = document.activeElement;
    var root = document.createElement('div');
    root.className = 'nsl-pv';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Планировка');
    root.innerHTML = '<div class="nsl-pv__stage"><img alt=""></div>' +
      '<p class="nsl-pv__hint">Нажмите на план или разведите пальцы, чтобы приблизить</p>' +
      '<div class="nsl-pv__bar"><button type="button" data-a="close" aria-label="Закрыть">' + icon('M3 3l12 12M15 3L3 15') + '</button></div>' +
      '<div class="nsl-pv__zoom"><button type="button" data-a="in" aria-label="Приблизить">' + icon('M9 2v14M2 9h14') + '</button>' +
      '<button type="button" data-a="out" aria-label="Отдалить">' + icon('M2 9h14') + '</button></div>';
    var stage = root.firstChild, img = stage.firstChild, hint = root.querySelector('.nsl-pv__hint');
    var bIn = root.querySelector('[data-a=in]'), bOut = root.querySelector('[data-a=out]');
    var W, H, pw, ph, s = 1, x = 0, y = 0, page = null, canvas = null, task = null, timer = 0, anim = 0, closed = false;
    var ratio = 1.47;
    img.onload = function () { if (!page) { ratio = img.naturalWidth / img.naturalHeight; layout(); } };
    img.src = el.getAttribute('data-nsl-plan-preview');
    document.body.appendChild(root);
    var html = document.documentElement, oldOv = html.style.overflow;
    html.style.overflow = 'hidden';

    function clamp() {
      var w = pw * s, h = ph * s;
      x = w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, x));
      y = h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, y));
    }
    function draw() {
      stage.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
      bIn.disabled = s >= MAX; bOut.disabled = s <= 1;
    }
    function layout() {
      W = root.clientWidth; H = root.clientHeight;
      pw = Math.min(W, H * ratio); ph = pw / ratio;
      stage.style.width = pw + 'px'; stage.style.height = ph + 'px';
      clamp(); draw(); later(0);
    }
    function zoomAt(ns, cx, cy) {
      ns = Math.max(1, Math.min(MAX, ns));
      x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns;
      clamp(); draw();
      if (s > 1) hint.classList.add('is-off');
    }
    function zoomTo(ns, cx, cy) {
      cancelAnimationFrame(anim);
      var from = s, t0 = 0;
      ns = Math.max(1, Math.min(MAX, ns));
      (function tick(t) {
        if (closed) return;
        if (t && !t0) t0 = t;
        var k = t ? Math.min(1, (t - t0) / 220) : 0;
        zoomAt(from * Math.pow(ns / from, 1 - Math.pow(1 - k, 3)), cx, cy);
        if (k < 1) anim = requestAnimationFrame(tick); else later(0);
      })(0);
    }

    // видимая часть рисуется из PDF в отдельный canvas и подменяет прежний, когда готова
    function later(ms) { clearTimeout(timer); timer = setTimeout(render, ms); }
    function render() {
      if (!page || closed) return;
      if (task) task.cancel();
      var d = Math.min(3, window.devicePixelRatio || 1), c = document.createElement('canvas');
      var rs = s, l = Math.max(0, x), t = Math.max(0, y), r = Math.min(W, x + pw * s), b = Math.min(H, y + ph * s);
      c.width = Math.ceil((r - l) * d); c.height = Math.ceil((b - t) * d);
      c.style.left = (l - x) / rs + 'px'; c.style.top = (t - y) / rs + 'px';
      c.style.width = c.width / d / rs + 'px'; c.style.height = c.height / d / rs + 'px';
      var base = page.getViewport({ scale: 1 }).width;
      var mine = task = page.render({ canvasContext: c.getContext('2d'), background: 'rgba(0,0,0,0)',
        viewport: page.getViewport({ scale: pw * rs * d / base, offsetX: (x - l) * d, offsetY: (y - t) * d }) });
      mine.promise.then(function () {
        if (closed || mine !== task) return;
        task = null;
        stage.appendChild(c);
        if (canvas) { canvas.remove(); canvas.width = canvas.height = 0; }
        canvas = c;
        root.setAttribute('data-ready', rs.toFixed(2));
      }, function (e) { if (e && e.name !== 'RenderingCancelledException') console.warn(e); });
    }
    getPage(url).then(function (p) {
      if (closed) return;
      page = p;
      var v = p.getViewport({ scale: 1 });
      ratio = v.width / v.height;
      layout();
    }, function (e) { root.setAttribute('data-error', '1'); console.warn('PDF не открылся, показана картинка:', e); });

    // жесты: один палец двигает, два приближают, короткое нажатие приближает к точке и обратно
    var pts = {}, moved = false, multi = false, down = null;
    function list() { return Object.keys(pts).map(function (k) { return pts[k]; }); }
    root.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button)) return;
      cancelAnimationFrame(anim); clearTimeout(timer);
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
      if (list().length) return;
      if (e.type === 'pointerup' && !moved && !multi) zoomTo(s > 1.05 ? 1 : STEP, e.clientX, e.clientY);
      else later(80);
    }
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
    root.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });
    root.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    root.addEventListener('wheel', function (e) { e.preventDefault(); cancelAnimationFrame(anim); zoomAt(s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); later(150); }, { passive: false });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') close(); else zoomTo(a === 'in' ? s * 1.8 : s / 1.8, W / 2, H / 2);
    });
    function key(e) { if (e.key === 'Escape') close(); }
    function close() {
      closed = true;
      clearTimeout(timer); cancelAnimationFrame(anim);
      if (task) task.cancel();
      window.removeEventListener('resize', layout); document.removeEventListener('keydown', key);
      html.style.overflow = oldOv;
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
    if (el) { e.preventDefault(); open(el); }
  });
})();
