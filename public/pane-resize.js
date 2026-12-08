/* Resizable side panes (League editor, League jerseys): a grip on a pane's inner edge sets a CSS property on the grid
 * (its column's width), kept in localStorage; a double click puts the column back to its default width.
 *
 *   PaneResize.attach(grid, 'storage key', [{ pane, side: 'right' | 'left', prop: '--x', min, max }])
 *
 * The grid's CSS writes its columns with the properties: grid-template-columns: var(--x, 250px) ...  A folded pane's grip
 * hides (the grid's own fold class does that in CSS: .pane-grip under a folded pane is display: none). */
(function () {
  'use strict';
  function attach(grid, key, grips) {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch (e) { saved = {}; }
    const keep = () => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { /* private mode */ } };
    for (const g of grips) {
      if (saved[g.prop]) grid.style.setProperty(g.prop, saved[g.prop] + 'px');
      const bar = document.createElement('div');
      bar.className = 'pane-grip pane-grip-' + g.side; bar.setAttribute('role', 'separator'); bar.setAttribute('aria-orientation', 'vertical');
      bar.title = 'Drag to make this pane wider or narrower (double-click: back to its width)';
      g.pane.appendChild(bar);
      bar.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add('drag'); document.body.classList.add('pane-resizing');
        const x0 = e.clientX, w0 = g.pane.getBoundingClientRect().width;
        const move = (m) => {
          const d = (m.clientX - x0) * (g.side === 'right' ? 1 : -1);
          const w = Math.round(Math.max(g.min || 160, Math.min(g.max || 900, w0 + d)));
          grid.style.setProperty(g.prop, w + 'px'); saved[g.prop] = w;
        };
        const up = () => { bar.classList.remove('drag'); document.body.classList.remove('pane-resizing'); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); keep(); window.dispatchEvent(new Event('resize')); };
        bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
      });
      bar.addEventListener('dblclick', () => { grid.style.removeProperty(g.prop); delete saved[g.prop]; keep(); window.dispatchEvent(new Event('resize')); });
    }
  }
  window.PaneResize = { attach };
}());
