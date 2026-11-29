/* Frutiger Aero: skins and scene. Ported from the approved round 2 Today (design/round2/today.html).
   Scene, rebuilt for speed after the phone test (the design's single animated SVG ran at 24 fps with 120 ms
   input lag): the sky, sun, water, hill, grass and daisies are one static SVG drawn once; each moving part
   (two aurora layers, the filaments, the rising orbs) is its own element that CSS moves with transform and
   opacity only, so the GPU moves a ready picture and nothing is repainted. Motion stops under reduced motion
   (CSS in theme.css) and while a sheet is open. */
(function () {
  let uid = 0;
  const id = p => 'ae' + p + (++uid);
  function rr(x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`; }
  const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none">${body}</svg>`;
  const pressed = el => el.parentElement.getAttribute('aria-pressed') === 'true';
  const LIME = ['#f4ffbe', '#b6ec3a', '#8fd410', '#58a800', '#e9ff7a', '#3f8a10'];

  /* Vista-style lime gel with a hard glare line */
  function gel(w, h, r, c) {
    const a = id('g'), shape = rr(0, 0, w, h, r);
    return svg(w, h, `<defs>
   <linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".5" stop-color="${c[1]}"/><stop offset=".52" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[3]}"/></linearGradient>
   <radialGradient id="${a}k" cx=".5" cy="1" r=".6"><stop offset="0" stop-color="${c[4]}" stop-opacity=".95"/><stop offset="1" stop-color="${c[4]}" stop-opacity="0"/></radialGradient>
   <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>
   <clipPath id="${a}c"><path d="${shape}"/></clipPath>
   <filter id="${a}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter></defs>
   <path d="${rr(4, 8, w - 8, h, r)}" fill="#0b4a2a" opacity=".35" filter="url(#${a}f)"/>
   <g clip-path="url(#${a}c)"><path d="${shape}" fill="url(#${a}b)"/>
    <ellipse cx="${w / 2}" cy="${h * 1.02}" rx="${w * .55}" ry="${h * .5}" fill="url(#${a}k)"/>
    <path d="M0,0H${w}V${h * .42}C${w * .7},${h * .5} ${w * .3},${h * .5} 0,${h * .42}Z" fill="url(#${a}g)" opacity=".75"/>
    <path d="${shape}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="5" filter="url(#${a}f)"/>
   </g>
   <path d="${rr(.75, .75, w - 1.5, h - 1.5, r - .75)}" fill="none" stroke="${c[5]}" stroke-width="1.5"/>
   <path d="${rr(2, 2, w - 4, h - 4, r - 2)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.2"/>`);
  }
  /* clear water glass with a soap-film rim */
  function wglass(w, h, r, tint) {
    const a = id('q'), shape = rr(0, 0, w, h, r);
    tint = tint || '#bff3ff';
    return svg(w, h, `<defs>
   <linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".92"/><stop offset=".5" stop-color="${tint}" stop-opacity=".78"/><stop offset="1" stop-color="${tint}" stop-opacity=".9"/></linearGradient>
   <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <linearGradient id="${a}i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5" stop-opacity=".0"/><stop offset=".3" stop-color="#ffe27a" stop-opacity=".55"/><stop offset=".55" stop-color="#9dff9a" stop-opacity=".5"/><stop offset=".8" stop-color="#7ae1ff" stop-opacity=".6"/><stop offset="1" stop-color="#c79bff" stop-opacity=".4"/></linearGradient>
   <clipPath id="${a}c"><path d="${shape}"/></clipPath>
   <filter id="${a}f" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="4"/></filter></defs>
   <path d="${rr(3, 6, w - 6, h, r)}" fill="#004040" opacity=".22" filter="url(#${a}f)"/>
   <g clip-path="url(#${a}c)"><path d="${shape}" fill="url(#${a}b)"/>
    <path d="${rr(6, 2, w - 12, h * .45, r - 4)}" fill="url(#${a}g)"/>
    <path d="${rr(1.5, 1.5, w - 3, h - 3, r - 1.5)}" fill="none" stroke="url(#${a}i)" stroke-width="4" filter="url(#${a}f)"/>
   </g>
   <path d="${rr(.75, .75, w - 1.5, h - 1.5, r - .75)}" fill="none" stroke="#ffffff" stroke-width="1.5"/>
   <path d="${rr(1.5, 1.5, w - 3, h - 3, r - 1.5)}" fill="none" stroke="#2a8c8c" stroke-opacity=".35" stroke-width="1" transform="translate(0 1)"/>`);
  }
  /* dew drop / soap bubble: the headline orb */
  function dewOrb(w, h, big) {
    const a = id('d'), cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 2;
    return svg(w, h, `<defs>
   <radialGradient id="${a}b" cx=".5" cy=".55" r=".55"><stop offset="0" stop-color="#e9fff2" stop-opacity=".12"/><stop offset=".7" stop-color="#bdf7e4" stop-opacity=".2"/><stop offset=".93" stop-color="#e8fff6" stop-opacity=".65"/><stop offset="1" stop-color="#ffffff" stop-opacity=".95"/></radialGradient>
   <linearGradient id="${a}i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".25" stop-color="#ffd166"/><stop offset=".45" stop-color="#b6ff5a"/><stop offset=".65" stop-color="#5ee7ff"/><stop offset=".85" stop-color="#a87bff"/><stop offset="1" stop-color="#ff7ad9"/></linearGradient>
   <radialGradient id="${a}k" cx=".5" cy=".95" r=".5"><stop offset="0" stop-color="#e6ff8a" stop-opacity=".85"/><stop offset="1" stop-color="#e6ff8a" stop-opacity="0"/></radialGradient>
   <linearGradient id="${a}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
   <radialGradient id="${a}L" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#ffffff" stop-opacity=".78"/><stop offset=".55" stop-color="#f2fff6" stop-opacity=".6"/><stop offset=".85" stop-color="#e8fff4" stop-opacity=".2"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
   <filter id="${a}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${big ? 3 : 1.6}"/></filter>
   <clipPath id="${a}c"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath></defs>
   <ellipse cx="${cx}" cy="${cy + R * .98}" rx="${R * .7}" ry="${R * .1}" fill="#003a2a" opacity="${big ? .35 : 0}" filter="url(#${a}f)"/>
   <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${a}b)"/>
   <g clip-path="url(#${a}c)">
    <circle cx="${cx}" cy="${cy}" r="${R - (big ? 5 : 3)}" fill="none" stroke="url(#${a}i)" stroke-width="${big ? 9 : 6}" opacity=".55" filter="url(#${a}f)"/>
    <ellipse cx="${cx}" cy="${cy + R * .62}" rx="${R * .62}" ry="${R * .38}" fill="url(#${a}k)"/>
   </g>
   ${big ? `<circle cx="${cx}" cy="${cy + R * .03}" r="${R * .86}" fill="url(#${a}L)"/>` : ''}
   <ellipse cx="${cx - R * .08}" cy="${cy - R * .8}" rx="${R * .5}" ry="${R * .11}" fill="url(#${a}h)"/>
   <ellipse cx="${cx + R * .66}" cy="${cy + R * .62}" rx="${R * .12}" ry="${R * .07}" transform="rotate(-40 ${cx + R * .5} ${cy + R * .5})" fill="#fff" opacity=".8"/>
   <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#fff" stroke-width="1.8" opacity=".95"/>
   <circle cx="${cx}" cy="${cy}" r="${R + 1}" fill="none" stroke="#063c3c" stroke-width="1" opacity=".35"/>`);
  }
  function goBtn(w, h) {
    const a = id('o');
    return svg(w, h, `<defs><radialGradient id="${a}r" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#eaffb0"/><stop offset=".7" stop-color="#ffffff" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity=".25"/></radialGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><circle cx="${w / 2}" cy="${h / 2}" r="${w / 2 - 1}" fill="url(#${a}r)" stroke="#fff" stroke-width="1.5"/><ellipse cx="${w / 2}" cy="${h * .3}" rx="${w * .3}" ry="${h * .16}" fill="url(#${a}g)"/>`);
  }
  function track(w, h) {
    const a = id('at');
    return svg(w, h, `<defs><linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02282f"/><stop offset="1" stop-color="#063f48"/></linearGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset="1" stop-color="#bfffe6" stop-opacity=".25"/></linearGradient></defs>
  <path d="${rr(0, 0, w, h, h / 2)}" fill="url(#${a}b)"/><path d="${rr(1, h * .5, w - 2, h * .5 - 1, h / 2)}" fill="url(#${a}g)"/><path d="${rr(.5, .5, w - 1, h - 1, h / 2)}" fill="none" stroke="#fff" stroke-opacity=".7"/>`);
  }

  /* ---------------- scene ---------------- */
  const hill = (x, w, gy) => { const u = x / w; return gy + Math.sin(u * Math.PI * 1.1 + .2) * -18 + Math.sin(u * 9) * 3; };
  function hillPath(w, h, gy, shine) {
    let d = `M0,${h * .62}`;
    for (let i = 0; i <= 40; i++) { const x = i / 40 * w; d += `L${x.toFixed(1)},${hill(x, w, gy).toFixed(1)}`; }
    if (shine) { let e = ''; for (let i = 40; i >= 0; i--) { const x = i / 40 * w; e += `L${x.toFixed(1)},${(hill(x, w, gy) + 14).toFixed(1)}`; } return `M0,${hill(0, w, gy)}` + d.slice(d.indexOf('L')) + e + 'Z'; }
    return d + `L${w},${h * .62} C${w * .7},${h * .66} ${w * .3},${h * .6} 0,${h * .64}Z`;
  }
  function filaments(w, h) { let s = ''; for (let i = 0; i < 26; i++) { const x = w * (i / 26) + ((i * 37) % 13), y1 = h * (.06 + ((i * 13) % 7) / 60), y2 = y1 + h * (.14 + ((i * 7) % 5) / 40); s += `<path d="M${x},${y1} C${x + 8},${(y1 + y2) / 2} ${x - 6},${(y1 + y2) / 2} ${x + 4},${y2}" stroke="#eaff9a" stroke-opacity="${.08 + ((i * 5) % 4) * .05}" stroke-width="${1 + (i % 3)}" fill="none"/>`; } return s; }
  function caustics(w, h, gy) { let s = ''; for (let i = 0; i < 14; i++) { const y = gy + h * .1 + i * h * .028, x = (i * 67) % w; s += `<path d="M${x - 60},${y} q30,-6 60,0 t60,0" stroke="#d9fff6" stroke-opacity=".5" stroke-width="1.4" fill="none"/>`; } return s; }
  function smallOrb(r) {
    const a = id('so'), d = r * 2 + 4, c = d / 2;
    return `<svg width="${d}" height="${d}" viewBox="0 0 ${d} ${d}"><defs><radialGradient id="${a}" cx=".5" cy=".6" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".05"/><stop offset=".85" stop-color="#d8fff0" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></radialGradient></defs>
  <circle cx="${c}" cy="${c}" r="${r}" fill="url(#${a})" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/><ellipse cx="${c - r * .3}" cy="${c - r * .42}" rx="${r * .42}" ry="${r * .22}" transform="rotate(-25 ${c - r * .3} ${c - r * .42})" fill="#fff" opacity=".85"/><circle cx="${c + r * .45}" cy="${c + r * .45}" r="${r * .1}" fill="#fff" opacity=".8"/></svg>`;
  }
  /* where the grass starts: just above the console on Today, a fixed height elsewhere */
  function groundY(app, h) {
    const con = app.querySelector('#console');
    if (!con) return h * .5;
    return Math.max(h * .34, con.getBoundingClientRect().top - app.getBoundingClientRect().top - 26);
  }
  let S = null;
  function build(el, env) {
    const w = innerWidth, h = innerHeight, app = env.app || document.body, gy = groundY(app, h);
    const sub = app.querySelector('.headline .sub'), hb = sub ? sub.getBoundingClientRect().bottom : 0;
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let blades = '';
    for (let i = 0; i < 220; i++) {
      const x = rnd() * w, yb = hill(x, w, gy) + 4 + rnd() * 10, hh = 10 + rnd() * 26, lean = (rnd() - .5) * 14;
      blades += `<path d="M${(x - 1.6).toFixed(1)},${yb.toFixed(1)} Q${(x + lean * .4).toFixed(1)},${(yb - hh * .6).toFixed(1)} ${(x + lean).toFixed(1)},${(yb - hh).toFixed(1)} Q${(x + lean * .3 + 1).toFixed(1)},${(yb - hh * .5).toFixed(1)} ${(x + 1.6).toFixed(1)},${yb.toFixed(1)}Z" fill="${['#4fae16', '#7fd12a', '#3a9410', '#a6e83c'][i % 4]}"/>`;
    }
    let daisies = '';
    if (gy - hb > 60) [[.12, 0], [.24, .012], [.7, -.004], [.86, .01], [.55, .02]].forEach(([fx, dy]) => {
      const x = fx * w, y = hill(x, w, gy) - 6 + dy * h; let p = '';
      for (let j = 0; j < 10; j++) p += `<ellipse cx="${x}" cy="${y - 6}" rx="2.4" ry="6" fill="#fff" transform="rotate(${j * 36} ${x} ${y})"/>`;
      daisies += `<g opacity=".95">${p}<circle cx="${x}" cy="${y}" r="3.2" fill="#ffd21a"/><circle cx="${x - .8}" cy="${y - .8}" r="1.2" fill="#fff6a0"/></g>`;
    });
    const sky = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs>
   <linearGradient id="aesky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#022a3a"/><stop offset=".22" stop-color="#05515e"/><stop offset=".38" stop-color="#0d8a7c"/><stop offset=".46" stop-color="#7fd99a"/></linearGradient>
   <radialGradient id="aesun" cx=".82" cy=".12" r=".5"><stop offset="0" stop-color="#fbffd8" stop-opacity=".95"/><stop offset=".25" stop-color="#e6ff8a" stop-opacity=".45"/><stop offset="1" stop-color="#e6ff8a" stop-opacity="0"/></radialGradient></defs>
   <rect width="${w}" height="${h}" fill="url(#aesky)"/><rect width="${w}" height="${h * .6}" fill="url(#aesun)"/></svg>`;
    const sky42 = h * .42;
    const aur = (cls, d, grad) => `<div class="layer sky ${cls}"><svg viewBox="0 0 ${w} ${sky42}" preserveAspectRatio="none"><defs>${grad}<filter id="aeb18${cls.replace(/\W/g, '')}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter></defs><path d="${d}" fill="url(#${cls.replace(/\W/g, '')}g)" filter="url(#aeb18${cls.replace(/\W/g, '')})"/></svg></div>`;
    const a1 = aur('aur', `M${-w * .2},${h * .02} C${w * .2},${h * .16} ${w * .35},${h * .02} ${w * .6},${h * .12} S${w * 1.1},${h * .06} ${w * 1.2},${h * .2} L${w * 1.2},${h * .36} C${w * .9},${h * .26} ${w * .6},${h * .38} ${w * .3},${h * .28} S${-w * .1},${h * .3} ${-w * .2},${h * .24}Z`,
      '<linearGradient id="aurg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8ff3a" stop-opacity="0"/><stop offset=".55" stop-color="#c2ff2a" stop-opacity=".75"/><stop offset=".8" stop-color="#9dff6a" stop-opacity=".45"/><stop offset="1" stop-color="#3fe0c0" stop-opacity="0"/></linearGradient>');
    const a2 = aur('aur aur2', `M${-w * .2},${h * .16} C${w * .1},${h * .1} ${w * .4},${h * .24} ${w * .7},${h * .16} S${w * 1.1},${h * .2} ${w * 1.2},${h * .12} L${w * 1.2},${h * .3} C${w * .8},${h * .36} ${w * .5},${h * .3} ${w * .2},${h * .38} S${-w * .1},${h * .34} ${-w * .2},${h * .36}Z`,
      '<linearGradient id="auraur2g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7affd0" stop-opacity="0"/><stop offset=".6" stop-color="#52ffc8" stop-opacity=".5"/><stop offset="1" stop-color="#52ffc8" stop-opacity="0"/></linearGradient>');
    const fil = `<div class="layer sky aur" style="opacity:.75"><svg viewBox="0 0 ${w} ${sky42}" preserveAspectRatio="none"><g>${filaments(w, h)}</g></svg></div>`;
    const ground = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs>
   <linearGradient id="aegrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9be532"/><stop offset=".25" stop-color="#4fae16"/><stop offset="1" stop-color="#1f6a0e"/></linearGradient>
   <linearGradient id="aehill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <linearGradient id="aewater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fe0d0"/><stop offset=".4" stop-color="#14a6b0"/><stop offset="1" stop-color="#05546e"/></linearGradient></defs>
   <path d="M0,${gy + h * .06} L0,${h} L${w},${h} L${w},${gy + h * .07}Z" fill="url(#aewater)"/>
   <g opacity=".6">${caustics(w, h, gy)}</g>
   <path d="${hillPath(w, h, gy)}" fill="url(#aegrass)"/><path d="${hillPath(w, h, gy, true)}" fill="url(#aehill)" opacity=".55"/>${blades}${daisies}</svg>`;
    let orbs = '';
    [[.08, .2, 11], [.9, .33, 16], [.78, .12, 7], [.3, .38, 6], [.6, .41, 9], [.94, .08, 5]].forEach(([fx, fy, r], k) => {
      if (fy * h + r + 12 > gy - 30) return;   // never under the blurred console
      orbs += `<div class="layer rise" style="inset:auto;left:${(fx * w - r - 2).toFixed(0)}px;top:${(fy * h - r - 2).toFixed(0)}px;width:${r * 2 + 4}px;height:${r * 2 + 4}px;animation-delay:${-k * 3.1}s;animation-duration:${14 + k * 3}s">${smallOrb(r)}</div>`;
    });
    el.innerHTML = sky + a1 + a2 + fil + ground + orbs;
    return gy;
  }
  function start(el, env) {
    S = { gy: build(el, env), el, env };
    // rebuild the static ground when Today's layout moves the console (theme switch, session start/end, resize)
    S.redo = () => { clearTimeout(S.t); S.t = setTimeout(() => { if (!S) return; const g = groundY(env.app || document.body, innerHeight); if (Math.abs(g - S.gy) > 4) S.gy = build(el, env); }, 120); };
    addEventListener('resize', S.redo);
    S.mo = new MutationObserver(S.redo); S.mo.observe(document.getElementById('main'), { childList: true });
  }
  function stop() { if (!S) return; clearTimeout(S.t); removeEventListener('resize', S.redo); S.mo.disconnect(); S = null; }

  (window.ExhaleThemes = window.ExhaleThemes || {}).aero = {
    start, stop,
    sosOrb: w => dewOrb(w, w, true),
    podSVG(level) {
      const a = id('pd'), body = rr(6, 22, 52, 86, 16), mouth = rr(20, 2, 24, 26, 9), ly = 40 + 58 * (1 - level);
      return `<svg class="pod" viewBox="0 0 64 110"><defs>
     <linearGradient id="${a}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e8fff6" stop-opacity=".55"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".25"/><stop offset="1" stop-color="#bff3e8" stop-opacity=".6"/></linearGradient>
     <linearGradient id="${a}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6ff6a"/><stop offset=".5" stop-color="#5fd47a"/><stop offset="1" stop-color="#0a8a88"/></linearGradient>
     <linearGradient id="${a}i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7ad9"/><stop offset=".3" stop-color="#ffd166"/><stop offset=".55" stop-color="#b6ff5a"/><stop offset=".8" stop-color="#5ee7ff"/><stop offset="1" stop-color="#a87bff"/></linearGradient>
     <clipPath id="${a}c"><path d="${body}"/></clipPath></defs>
     <ellipse cx="32" cy="108" rx="24" ry="4" fill="#003a2a" opacity=".25"/>
     <path d="${mouth}" fill="url(#${a}b)" stroke="#fff" stroke-width="1.2"/>
     <g clip-path="url(#${a}c)"><path d="${body}" fill="url(#${a}b)"/>${level > 0 ? `<rect x="0" y="${ly}" width="64" height="80" fill="url(#${a}l)" opacity=".92"/><path d="M6,${ly} Q32,${ly - 4} 58,${ly}" stroke="#fbffe8" stroke-width="2" fill="none"/>` : ''}
       <rect x="11" y="26" width="8" height="76" rx="4" fill="#fff" opacity=".75"/></g>
     <path d="${body}" fill="none" stroke="url(#${a}i)" stroke-width="2" opacity=".7"/><path d="${body}" fill="none" stroke="#fff" stroke-width="1"/></svg>`;
    },
    weekCell(k) {
      if (k === 'free') return gel(40, 46, 14, LIME);
      if (k === 'today') return '<svg viewBox="0 0 40 46"><rect x="2" y="2" width="36" height="42" rx="12" fill="rgba(255,255,255,.5)" stroke="#5fb800" stroke-width="2.4"/></svg>';
      if (k === 'slip') return '<svg viewBox="0 0 40 46"><rect x="2" y="2" width="36" height="42" rx="12" fill="rgba(255,255,255,.55)" stroke="#a3261a" stroke-width="2.2" stroke-dasharray="5 4"/></svg>';
      return '';
    },
    skins: {
      orb: (w, h) => dewOrb(w, h, true),
      start: (w, h) => gel(w, h, 30, LIME),
      go: goBtn,
      sess: (w, h) => wglass(w, h, 28, '#e6fff4'),
      end: (w, h) => wglass(w, h, 26, '#d8fff0'),
      sos: (w, h) => wglass(w, h, 35, '#a8f0ff'),
      sec: (w, h) => wglass(w, h, 25, '#e8fff8'),
      slide: track,
      knob: (w, h) => gel(w, h, h / 2, LIME),
      // round 3 screens
      card: (w, h) => wglass(w, h, 22, '#effffa').replace('<g clip-path', `<path d="${rr(0, 0, w, h, 22)}" fill="#f2fffa" opacity=".5"/><g clip-path`),
      btnp: (w, h) => gel(w, h, h / 2, LIME),
      btns: (w, h) => wglass(w, h, h / 2, '#e8fff8'),
      round: (w, h) => wglass(w, h, h / 2, '#e8fff8'),
      urgeb: (w, h, el) => pressed(el) ? gel(w, h, 14, LIME) : wglass(w, h, 14, '#e8fff8'),
      pill: (w, h, el) => pressed(el) ? gel(w, h, h / 2, LIME) : wglass(w, h, h / 2, '#e8fff8'),
      chip: (w, h, el) => pressed(el) ? gel(w, h, h / 2, LIME) : wglass(w, h, h / 2, '#e8fff8'),
      segb: (w, h, el) => pressed(el) ? gel(w, h, h / 2, LIME) : wglass(w, h, h / 2, '#e8fff8'),
      podtile: (w, h) => wglass(w, h, 18, '#effffa'),
    },
  };
})();
