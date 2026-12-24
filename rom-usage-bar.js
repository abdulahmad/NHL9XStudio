/** Compact league / ROM usage line for the app-wide header (NHL9X Studio, League editor, Build ROM). */
(function () {
  'use strict';
  const U = window.NhlLeagueRomUsage;
  if (!U) return;

  const ROOT_ID = 'studio-usage-bar';
  let el = null;
  let last = '';

  function mount(rootId) {
    const root = document.getElementById(rootId || ROOT_ID);
    if (!root) return;
    el = root;
    root.classList.add('studio-usage');
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    paint();
  }

  function update(opts) {
    if (!el) mount();
    last = U.formatBar(U.summarize(opts)) || '';
    paint();
  }

  function paint() {
    if (!el) return;
    el.textContent = last;
    el.hidden = !last;
  }

  window.NhlRomUsageBar = { mount, update, paint };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount());
  else mount();
}());