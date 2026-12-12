/* The PC editors as tabs of NHL 94 (PC) and NHL 95 (PC): Jerseys, Centre ice and (NHL 95 PC) Fight colours sit beside
 * Frame / SPF / SPA / Images / Audio. Picking one shows the PC editor (jed.html?embed=1) in this page, below the tabs;
 * it loads the same game from the server (or opens a folder of its own). Picking any other tab, or a game that is not
 * NHL 94 / 95 PC, goes back to the sprite view. viewer.js tells this script about each game (event studio:game). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const app = document.querySelector('.app');
  const panel = $('pcedit-panel');
  const TABS = { jerseys: 'mode-pcjerseys', ice: 'mode-pcice', fight: 'mode-pcfight' };
  const GAMES = { pc94: 'nhl94pc', pc95: 'nhl95pc' };
  let game = null;      // 'nhl94pc' / 'nhl95pc' while the game shown has PC editors
  let frame = null;     // the editor's iframe, kept while the page lives (edits stay when you switch tabs)
  let frameGame = null;
  let open = null;      // the PC tab shown, or null

  function setGame(info) {
    game = (info && (GAMES[info.kind] || (Object.values(GAMES).includes(info.id) ? info.id : null))) || null;
    $(TABS.jerseys).hidden = !game;
    $(TABS.ice).hidden = !game;
    $(TABS.fight).hidden = game !== 'nhl95pc';
    if (!game) { if (open) close(); return; }
    if (open === 'fight' && game !== 'nhl95pc') open = 'jerseys';
    if (open) show(open);
  }

  function editor() { return frame && frame.contentWindow && frame.contentWindow.document; }

  /** Switch the editor in the frame to this game: its own game buttons when the server has both, else load it again. */
  function syncGame() {
    if (frame && frameGame === game) return;
    const doc = editor();
    const btn = doc && doc.querySelector('#jed-game button[data-game="' + game + '"]');
    if (btn && !btn.hidden) { btn.click(); frameGame = game; return; }
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.className = 'pcedit-frame';
    frame.title = 'PC game editor';
    frame.src = 'jed.html?embed=1#pc&game=' + game + '&tab=' + (open || 'jerseys');
    frameGame = game;
    panel.appendChild(frame);
  }

  function show(tab) {
    open = tab;
    syncGame();
    app.classList.add('is-pcedit');
    panel.hidden = false;
    document.querySelectorAll('.modes [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.id === TABS[tab])));
    const doc = editor();
    const t = doc && doc.getElementById('tab-' + tab);
    if (t && t.getAttribute('aria-selected') !== 'true') t.click();
    // The sprite view stops while the editor is up.
    if (typeof state !== 'undefined' && state.playing) { state.playing = false; }
  }

  function close() {
    open = null;
    app.classList.remove('is-pcedit');
    panel.hidden = true;
    $(TABS.jerseys).setAttribute('aria-selected', 'false');
    $(TABS.ice).setAttribute('aria-selected', 'false');
    $(TABS.fight).setAttribute('aria-selected', 'false');
  }

  for (const [tab, id] of Object.entries(TABS)) $(id).addEventListener('click', () => show(tab));
  // Any other tab: back to the sprite view first (viewer.js then marks its own tab).
  document.querySelector('.modes').addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b && !b.classList.contains('pcedit-tab') && open) close();
  }, true);
  document.addEventListener('studio:game', (e) => setGame(e.detail));
  if (typeof gameInfo !== 'undefined' && gameInfo) setGame(gameInfo);
  window.StudioPcEdit = { show, close, get open() { return open; }, get game() { return game; } };
}());
