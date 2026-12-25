/* Этажи и список помещений в блоке «Планировка» (мобильная версия). Список открывает только его заголовок. */
(function () {
  function init() {
    document.querySelectorAll('.nsl-plans').forEach(function (root) {
      var tabs = [].slice.call(root.querySelectorAll('[role=tab]'));
      function show(t, focus) {
        tabs.forEach(function (o) {
          var on = o === t;
          o.setAttribute('aria-selected', on); o.tabIndex = on ? 0 : -1;
          document.getElementById(o.getAttribute('aria-controls')).hidden = !on;
        });
        if (focus) t.focus();
      }
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { show(t); });
        t.addEventListener('keydown', function (e) { var k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) show(tabs[(i + k + tabs.length) % tabs.length], true); });
      });
      root.querySelectorAll('.nsl-ex__t').forEach(function (b) {
        b.addEventListener('click', function () {
          var on = b.getAttribute('aria-expanded') !== 'true';
          b.setAttribute('aria-expanded', on);
          document.getElementById(b.getAttribute('aria-controls')).hidden = !on;
          // Tilda пересчитывает блоки ниже по событию resize
          window.dispatchEvent(new Event('resize'));
        });
      });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
