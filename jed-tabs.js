/* The editor's tabs, in one place: each tab shows its own main and hides the others. The tabs' scripts (jed.js, ice.js,
 * fight.js, rjed.js, league.js) still do their own work on a click; this runs after them (it is loaded last) and settles
 * which main shows, then tells the page (event jed:tab, detail { from, to }). The file buttons in the header belong to
 * the PC tabs and League jerseys (its previews use the PC folder opened there), not to Teams & players.
 * jed.html#league opens on Teams & players. */
(function () {
  'use strict';
  const TABS = [
    ['tab-league', '#league-main'], ['tab-rset', '#rset-main'], ['tab-genart', '#genart-main'], ['tab-jlib', '#jlib-main'],
    ['tab-jerseys', 'main.jed-main'], ['tab-ice', '#ice-main'], ['tab-fight', '#fight-main']
  ];
  const $ = (id) => document.getElementById(id);
  let current = (TABS.find(([id]) => $(id).getAttribute('aria-selected') === 'true') || TABS[2])[0];
  function show(id) {
    for (const [t, sel] of TABS) {
      $(t).setAttribute('aria-selected', String(t === id));
      const m = document.querySelector(sel); if (m) m.hidden = t !== id;
    }
    $('jed-actions').hidden = id === 'tab-league' || id === 'tab-genart' || id === 'tab-jlib';
    // League jerseys only borrows NHL 95 PC's sprites for its preview: one plainly named button, not the PC game's own
    // (game switch, open files, export of the PC game's files: those are the PC tabs of NHL 94 / 95 PC in the Studio).
    const rset = id === 'tab-rset';
    const folder = $('jed-open-folder');
    if (!folder.dataset.pcLabel) { folder.dataset.pcLabel = folder.textContent; folder.dataset.pcTitle = folder.title; }
    folder.textContent = rset ? 'NHL 95 PC sprites for the preview…' : folder.dataset.pcLabel;
    folder.title = rset ? 'Your NHL 95 PC game folder, read only for the PC sprites the jerseys are drawn on (under node server.js it is found by itself). Nothing in it is changed.' : folder.dataset.pcTitle;
    document.body.classList.toggle('jed-rset', rset);
    const st = $('jed-status'); if (rset && /^NHL 9[45] PC · /.test(st.textContent)) st.textContent = '';
    document.body.dataset.tab = id.slice(4);
    const from = current; current = id;
    if (from !== id) document.dispatchEvent(new CustomEvent('jed:tab', { detail: { from, to: id } }));
  }
  // The PC folder line ("NHL 94 PC · HOMEPALS.BIN ...") belongs to the PC tabs: not shown on the league tabs.
  new MutationObserver(() => {
    const st = $('jed-status');
    if (current !== 'tab-jerseys' && current !== 'tab-ice' && current !== 'tab-fight' && /^NHL 9[45] PC · /.test(st.textContent)) st.textContent = '';
  }).observe($('jed-status'), { childList: true, characterData: true, subtree: true });
  for (const [id] of TABS) $(id).addEventListener('click', () => show(id));
  // The PC tabs (PC jerseys, Centre ice, Fight colours) live under NHL 94 (PC) / NHL 95 (PC) in the Studio's main page,
  // which shows this page inside it as jed.html?embed=1#pc&game=nhl94pc&tab=ice: no title or tab row there, its own tabs
  // pick. Opened on its own this page is the League editor (Teams & players, League jerseys); #pc still shows the PC
  // tabs (old links).
  const hash = new URLSearchParams(location.hash.slice(1));
  const embed = new URLSearchParams(location.search).get('embed') === '1';
  const pc = embed || hash.has('pc');
  document.body.classList.toggle('jed-embed', embed);
  document.body.classList.toggle('jed-league-only', !pc);
  const pick = { jerseys: 'tab-jerseys', ice: 'tab-ice', fight: 'tab-fight' }[hash.get('tab')];
  if (pc) $(pick || 'tab-jerseys').click();
  else if (location.hash === '#league-jerseys') $('tab-rset').click();
  else $('tab-league').click();
}());
