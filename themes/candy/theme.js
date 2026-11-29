/* candy background scene. PLACEHOLDER: a still layer only; the moving version follows the design and R&D. */
(function(){
  let el = null;
  (window.ExhaleThemes = window.ExhaleThemes || {}).candy = {
    start(target) { el = document.createElement('div'); el.className = 'scene-candy'; target.appendChild(el); },
    stop() { el = null; },
  };
})();
