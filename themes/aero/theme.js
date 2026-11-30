/* Frutiger Aero: skins and scene, from the approved round 4 (design/round4/index.html: materials and scenery).
   Scene, built for speed after the phone tests: three layers. The sky (gradient, sun, two small orbs) and the
   ground (hill, grass, daisies, water) are static SVGs drawn once per screen layout; the aurora is one SVG layer
   that CSS moves by transform only (22 s), above the blurred console, and stops under reduced motion and while a
   sheet is open (theme.css). No rising orbs, no filaments. */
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
  /* clear water glass with a soap-film rim */
  function wglass(w, h, r, tint, shadow = true) {
    const a = id('q'), shape = rr(0, 0, w, h, r);
    tint = tint || '#bff3ff';
    return svg(w, h, `<defs>
   <linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".85"/><stop offset=".5" stop-color="${tint}" stop-opacity=".55"/><stop offset="1" stop-color="${tint}" stop-opacity=".85"/></linearGradient>
   <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <linearGradient id="${a}i" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ad5" stop-opacity=".0"/><stop offset=".3" stop-color="#ffe27a" stop-opacity=".55"/><stop offset=".55" stop-color="#9dff9a" stop-opacity=".5"/><stop offset=".8" stop-color="#7ae1ff" stop-opacity=".6"/><stop offset="1" stop-color="#c79bff" stop-opacity=".4"/></linearGradient>
   <clipPath id="${a}c"><path d="${shape}"/></clipPath>
   <filter id="${a}f" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="4"/></filter></defs>
   ${shadow ? `<path d="${rr(3, 6, w - 6, h, r)}" fill="#004040" opacity=".22" filter="url(#${a}f)"/>` : ''}
   <g clip-path="url(#${a}c)"><path d="${shape}" fill="url(#${a}b)"/>
    <path d="${rr(6, 2, w - 12, Math.min(h * .45, 26), Math.min(r - 4, 12))}" fill="url(#${a}g)"/>
    <path d="${rr(1.5, 1.5, w - 3, h - 3, r - 1.5)}" fill="none" stroke="url(#${a}i)" stroke-width="4" filter="url(#${a}f)"/>
   </g>
   <path d="${rr(.75, .75, w - 1.5, h - 1.5, r - .75)}" fill="none" stroke="#ffffff" stroke-width="1.5"/>
   <path d="${rr(1.5, 1.5, w - 3, h - 3, r - 1.5)}" fill="none" stroke="#2a8c8c" stroke-opacity=".35" stroke-width="1" transform="translate(0 1)"/>`);
  }
  /* dew drop / soap bubble: the smoke-free orb (big) and the glass of the puff bubble */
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
   ${big ? `<circle cx="${cx}" cy="${cy + R * .03}" r="${R * .86}" fill="url(#${a}L)"/><ellipse cx="${cx - R * .08}" cy="${cy - R * .8}" rx="${R * .5}" ry="${R * .11}" fill="url(#${a}h)"/>`
      : `<path d="M${cx - R * .62},${cy - R * .22} C${cx - R * .6},${cy - R * .72} ${cx - R * .1},${cy - R * .86} ${cx + R * .3},${cy - R * .78} C${cx + R * .05},${cy - R * .62} ${cx - R * .38},${cy - R * .48} ${cx - R * .62},${cy - R * .22}Z" fill="url(#${a}h)"/>`}
   <ellipse cx="${cx + R * (big ? .66 : .5)}" cy="${cy + R * (big ? .62 : .5)}" rx="${R * .12}" ry="${R * .07}" transform="rotate(-40 ${cx + R * .5} ${cy + R * .5})" fill="#fff" opacity=".8"/>
   <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#fff" stroke-width="${big ? 1.8 : 1.4}" opacity=".95"/>
   <circle cx="${cx}" cy="${cy}" r="${R + 1}" fill="none" stroke="#063c3c" stroke-width="1" opacity=".35"/>`);
  }
  /* the puff bubble: glass drop, liquid level = puffs left / guide, milky disc for the number (same recipe as
     the native BubbleView). over: past the guide, empty with a lime ring. */
  function liquidBubble(W, level, over, disc) {
    const cx = W / 2, cy = W / 2, R = W / 2 - 14, a = id('lq'), Ri = R - 3, s = W / 104, y0 = cy + Ri - 2 * Ri * Math.max(0, Math.min(1, level));
    let surf = ''; for (let i = 0; i <= 16; i++) { const x = cx - Ri - 2 + (2 * Ri + 4) * i / 16; surf += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y0.toFixed(1); }
    const liquid = surf + `L${cx + Ri + 2},${cy + R + 2}L${cx - Ri - 2},${cy + R + 2}Z`;
    let bub = ''; [[-.42, .55, 1.6], [.3, .35, 1.2], [.5, .7, 1], [-.15, .2, 1.1], [.05, .62, 1.4], [-.6, .1, 1], [.62, .05, 1.3]].forEach(([fx, fy, r]) => { const y = cy + Ri * fy; if (y > y0 + 4) bub += `<circle cx="${cx + Ri * fx}" cy="${y}" r="${r * s}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${.7 * s}"/>`; });
    const caus = [0, 1, 2].map(k => { const y = y0 + 8 * s + k * 7 * s; return y < cy + Ri - 2 ? `<path d="M${cx - Ri * .7},${y} q${Ri * .35},-3 ${Ri * .7},0 t${Ri * .7},0" fill="none" stroke="#f4ffd0" stroke-opacity="${.45 - k * .12}" stroke-width="${1.1 * s}"/>` : ''; }).join('');
    const orb = dewOrb(W, W, false).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    return `<svg viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><defs>
    <clipPath id="${a}c"><circle cx="${cx}" cy="${cy}" r="${Ri}"/></clipPath>
    <linearGradient id="${a}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d6ff6a" stop-opacity=".95"/><stop offset=".45" stop-color="#5fd47a" stop-opacity=".9"/><stop offset="1" stop-color="#0a8a88" stop-opacity=".95"/></linearGradient></defs>
    <circle cx="${cx}" cy="${cy + 3}" r="${R}" fill="#003030" opacity=".25"/>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="#e9fff6" opacity=".35"/>
    <g clip-path="url(#${a}c)"><path d="${liquid}" fill="url(#${a}l)"/>${caus}${bub}
      <path d="${surf}" fill="none" stroke="#fbffe8" stroke-width="${1.8 * s}" stroke-opacity=".95"/></g>
    <g transform="translate(${cx - R - 2} ${cy - R - 2}) scale(${(2 * R + 4) / W})">${orb}</g>
    ${over ? `<circle cx="${cx}" cy="${cy}" r="${R + 3}" fill="none" stroke="#9be82a" stroke-width="3"/>` : ''}
    <circle cx="${cx}" cy="${cy}" r="${R * disc}" fill="#f6fffb" opacity=".96"/>
    <circle cx="${cx}" cy="${cy}" r="${R * disc}" fill="none" stroke="#fff" stroke-width="1.2"/>
    <circle cx="${cx}" cy="${cy}" r="${R * disc + .8}" fill="none" stroke="#0a5a5a" stroke-opacity=".25"/></svg>`;
  }
  function menuBtn(w, h) {
    const a = id('m');
    return svg(w, h, `<defs><radialGradient id="${a}r" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#d8fff0" stop-opacity=".55"/><stop offset="1" stop-color="#ffffff" stop-opacity=".2"/></radialGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><circle cx="${w / 2}" cy="${h / 2}" r="${w / 2 - 1.5}" fill="url(#${a}r)" stroke="#fff" stroke-width="1.5"/><ellipse cx="${w / 2}" cy="${h * .3}" rx="${w * .28}" ry="${h * .14}" fill="url(#${a}g)"/>`);
  }
  /* a liquid bottle in its flavour colour (My vape cards) */
  function bottle(col) {
    const a = id('pd'), W = 34, H = 56;
    return `<svg width="${W}" height="${H}" viewBox="0 0 56 92" aria-hidden="true"><defs><linearGradient id="${a}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col[0]}"/><stop offset="1" stop-color="${col[1]}"/></linearGradient><clipPath id="${a}c"><rect x="8" y="16" width="40" height="68" rx="12"/></clipPath><linearGradient id="${a}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff" stop-opacity=".8"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <rect x="18" y="2" width="20" height="16" rx="4" fill="#244f4e"/><rect x="8" y="16" width="40" height="68" rx="12" fill="rgba(255,255,255,.55)" stroke="#fff" stroke-width="1.5"/>
  <g clip-path="url(#${a}c)"><rect x="0" y="18" width="56" height="92" fill="url(#${a}l)"/></g>
  <rect x="12" y="20" width="32" height="58" rx="9" fill="url(#${a}g)"/><rect x="8" y="16" width="40" height="68" rx="12" fill="none" stroke="#0a5a5a" stroke-opacity=".3"/></svg>`;
  }
  const FLAVOURS = [[/citrus|lemon|lime|apple|green|mint|menthol|ice/i, ['#d6ff6a', '#5fb800']], [/tobacco|red|cherry|strawberry|berry|watermelon/i, ['#ffb27a', '#c8501a']],
    [/grape|blue|blueberry|violet/i, ['#c9b0ff', '#6a3fc8']], [/mango|peach|orange|tropical|banana/i, ['#ffe08a', '#e08a00']]];
  const flavourColour = l => (FLAVOURS.find(([re]) => re.test((l.name || '') + ' ' + (l.flav || ''))) || [0, ['#bff3ff', '#0a8f9a']])[1];
  function track(w, h) {
    const a = id('at');
    return svg(w, h, `<defs><linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02282f"/><stop offset="1" stop-color="#063f48"/></linearGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset="1" stop-color="#bfffe6" stop-opacity=".25"/></linearGradient></defs>
  <path d="${rr(0, 0, w, h, h / 2)}" fill="url(#${a}b)"/><path d="${rr(1, h * .5, w - 2, h * .5 - 1, h / 2)}" fill="url(#${a}g)"/><path d="${rr(.5, .5, w - 1, h - 1, h / 2)}" fill="none" stroke="#fff" stroke-opacity=".7"/>`);
  }


  /* ---------------- scene ---------------- */
  const hill = (x, w, gy) => { const u = x / w; return gy + Math.sin(u * Math.PI * 1.1 + .2) * -16 + Math.sin(u * 9) * 2.5; };
  function hillPath(w, h, gy, shine) {
    let d = `M0,${h}`;
    for (let i = 0; i <= 40; i++) { const x = i / 40 * w; d += `L${x.toFixed(1)},${hill(x, w, gy).toFixed(1)}`; }
    if (shine) { let e = ''; for (let i = 40; i >= 0; i--) { const x = i / 40 * w; e += `L${x.toFixed(1)},${(hill(x, w, gy) + 12).toFixed(1)}`; } return `M0,${hill(0, w, gy)}` + d.slice(d.indexOf('L')) + e + 'Z'; }
    return d + `L${w},${h}Z`;
  }
  function smallOrb(cx, cy, r) {
    const a = id('so');
    return `<defs><radialGradient id="${a}" cx=".5" cy=".6" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".05"/><stop offset=".85" stop-color="#d8fff0" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></radialGradient></defs>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${a})" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/><ellipse cx="${cx - r * .3}" cy="${cy - r * .42}" rx="${r * .42}" ry="${r * .22}" transform="rotate(-25 ${cx - r * .3} ${cy - r * .42})" fill="#fff" opacity=".85"/><circle cx="${cx + r * .45}" cy="${cy + r * .45}" r="${r * .1}" fill="#fff" opacity=".8"/>`;
  }
  /* Where the grass starts and what sits on it, from the layout of the screen on show (#app[data-scr]). */
  function layout(app, w, h) {
    const scr = app.dataset.scr || 'page', top = sel => { const e = app.querySelector(sel); return e ? e.getBoundingClientRect() : null; };
    const hd = top('.hdr'), hb = hd ? hd.bottom : 68, hm = hd ? (hd.top + hd.bottom) / 2 : 34; // decorative orbs keep clear of the header buttons
    if (scr === 'today') {
      const con = top('.console'), sv = top('.hero .saved'), ct = con ? con.top : h * .58, hb = sv ? sv.bottom : ct - 120;
      const gy = Math.max(Math.min(ct - 77, ct - 30), Math.min(hb + 40, ct - 30)), few = !!app.querySelector('.prompt');
      return { scr, gy, water: gy + 110, daisies: few ? [[.1, 0], [.9, 3]] : [[.1, 0], [.26, 2], [.72, 0], [.9, 3]], orbs: [[w * .856, hb + 28, 10]].concat(few ? [] : [[w * .097, Math.min(gy - 40, hb + 182), 7]]) };
    }
    if (scr === 'session') { const o = top('.ofline'), gy = (o ? o.bottom : h * .52) + 22; return { scr, gy, water: gy + 90, daisies: [[.08, 0], [.93, 2]], orbs: [[w * .876, hb + 22, 9]] }; }
    if (scr === 'vape') { const c = top('.vwrap'), gy = (c ? c.top : 76) + 74; return { scr, gy, water: gy + 100, daisies: [[.12, 0], [.84, 2]], orbs: [[w * .73, hm, 8]] }; }
    const p = top('.panel'), gy = (p ? p.top : 128) - 10;
    return { scr, gy, water: h + 50, daisies: [[.84, 0]], orbs: [[w * .73, hm, 8]] };
  }
  let S = null;
  function build(el, env) {
    const w = innerWidth, h = innerHeight, L = layout(env.app || document.body, w, h), gy = L.gy;
    const sky = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs>
   <linearGradient id="aesky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#022a3a"/><stop offset="${(gy * .42 / h).toFixed(3)}" stop-color="#05515e"/><stop offset="${(gy * .8 / h).toFixed(3)}" stop-color="#0d8a7c"/><stop offset="${Math.min(1, gy / h).toFixed(3)}" stop-color="#7fd99a"/></linearGradient>
   <radialGradient id="aesun" cx=".84" cy=".06" r=".5"><stop offset="0" stop-color="#fbffd8" stop-opacity=".9"/><stop offset=".25" stop-color="#e6ff8a" stop-opacity=".4"/><stop offset="1" stop-color="#e6ff8a" stop-opacity="0"/></radialGradient></defs>
   <rect width="${w}" height="${h}" fill="url(#aesky)"/><rect width="${w}" height="${Math.max(gy * 1.3, 200)}" fill="url(#aesun)"/>
   ${L.orbs.map(([x, y, r]) => smallOrb(x, y, r)).join('')}</svg>`;
    const ah = Math.max(gy * .9, 110);
    const aurora = `<div class="layer aurora" style="height:${ah.toFixed(0)}px"><svg viewBox="0 0 ${w} ${ah}" preserveAspectRatio="none" style="overflow:visible"><defs>
   <linearGradient id="aeau1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8ff3a" stop-opacity="0"/><stop offset=".55" stop-color="#c2ff2a" stop-opacity=".7"/><stop offset=".8" stop-color="#9dff6a" stop-opacity=".4"/><stop offset="1" stop-color="#3fe0c0" stop-opacity="0"/></linearGradient>
   <linearGradient id="aeau2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7affd0" stop-opacity="0"/><stop offset=".6" stop-color="#52ffc8" stop-opacity=".45"/><stop offset="1" stop-color="#52ffc8" stop-opacity="0"/></linearGradient>
   <filter id="aeb18" x="-20%" y="-30%" width="140%" height="160%"><feGaussianBlur stdDeviation="16"/></filter></defs>
   <path d="M${-w * .2},${ah * .04} C${w * .2},${ah * .36} ${w * .35},${ah * .06} ${w * .6},${ah * .26} S${w * 1.1},${ah * .14} ${w * 1.2},${ah * .44} L${w * 1.2},${ah * .8} C${w * .9},${ah * .58} ${w * .6},${ah * .84} ${w * .3},${ah * .62} S${-w * .1},${ah * .66} ${-w * .2},${ah * .54}Z" fill="url(#aeau1)" filter="url(#aeb18)"/>
   <path d="M${-w * .2},${ah * .36} C${w * .1},${ah * .22} ${w * .4},${ah * .54} ${w * .7},${ah * .36} S${w * 1.1},${ah * .44} ${w * 1.2},${ah * .26} L${w * 1.2},${ah * .66} C${w * .8},${ah * .8} ${w * .5},${ah * .66} ${w * .2},${ah * .84} S${-w * .1},${ah * .76} ${-w * .2},${ah * .8}Z" fill="url(#aeau2)" filter="url(#aeb18)"/></svg></div>`;
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    let blades = '';
    for (let i = 0; i < 170; i++) {
      const x = rnd() * w, yb = hill(x, w, gy) + 4 + rnd() * 10, hh = 9 + rnd() * 22, lean = (rnd() - .5) * 14;
      blades += `<path d="M${(x - 1.6).toFixed(1)},${yb.toFixed(1)} Q${(x + lean * .4).toFixed(1)},${(yb - hh * .6).toFixed(1)} ${(x + lean).toFixed(1)},${(yb - hh).toFixed(1)} Q${(x + lean * .3 + 1).toFixed(1)},${(yb - hh * .5).toFixed(1)} ${(x + 1.6).toFixed(1)},${yb.toFixed(1)}Z" fill="${['#4fae16', '#7fd12a', '#3a9410', '#a6e83c'][i % 4]}"/>`;
    }
    let ds = '';
    L.daisies.forEach(([fx, dy]) => {
      const x = fx * w, y = hill(x, w, gy) - 4 + dy; let p = '';
      for (let j = 0; j < 10; j++) p += `<ellipse cx="${x}" cy="${y - 6}" rx="2.4" ry="6" fill="#fff" transform="rotate(${j * 36} ${x} ${y})"/>`;
      ds += `<g>${p}<circle cx="${x}" cy="${y}" r="3.2" fill="#ffd21a"/><circle cx="${x - .8}" cy="${y - .8}" r="1.2" fill="#fff6a0"/></g>`;
    });
    const wy = L.water;
    let caus = ''; if (wy < h) for (let i = 0; i < 12; i++) { const y = wy + 20 + i * 26, x = (i * 67) % w; caus += `<path d="M${x - 60},${y} q30,-6 60,0 t60,0" stroke="#d9fff6" stroke-opacity=".45" stroke-width="1.4" fill="none"/>`; }
    const ground = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs>
   <linearGradient id="aegr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9be532"/><stop offset=".08" stop-color="#4fae16"/><stop offset=".3" stop-color="#1f6a0e"/></linearGradient>
   <linearGradient id="aehs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
   <linearGradient id="aewa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fe0d0"/><stop offset=".3" stop-color="#14a6b0"/><stop offset="1" stop-color="#05546e"/></linearGradient></defs>
   <path d="${hillPath(w, h, gy)}" fill="url(#aegr)"/>
   ${wy < h ? `<path d="M0,${wy} C${w * .3},${wy - 8} ${w * .7},${wy + 6} ${w},${wy - 4} L${w},${h} L0,${h}Z" fill="url(#aewa)"/><g opacity=".6">${caus}</g>` : ''}
   <path d="${hillPath(w, h, gy, true)}" fill="url(#aehs)" opacity=".5"/>${blades}${ds}</svg>`;
    el.innerHTML = sky + aurora + ground;
    return L.scr + ':' + Math.round(gy) + ':' + w + 'x' + h + ':' + L.daisies.length;
  }
  function start(el, env) {
    S = { key: build(el, env), el, env };
    // rebuild the static layers when the screen or its layout changes (tab, session start and end, prompt, resize)
    S.redo = () => { clearTimeout(S.t); S.t = setTimeout(() => { if (!S) return; const app = env.app || document.body, w = innerWidth, h = innerHeight, L = layout(app, w, h);
      if (L.scr + ':' + Math.round(L.gy) + ':' + w + 'x' + h + ':' + L.daisies.length !== S.key) S.key = build(el, env); }, 60); };
    addEventListener('resize', S.redo);
    S.mo = new MutationObserver(S.redo); S.mo.observe(document.getElementById('main'), { childList: true, subtree: true });
  }
  function stop() { if (!S) return; clearTimeout(S.t); removeEventListener('resize', S.redo); S.mo.disconnect(); S = null; }

  (window.ExhaleThemes = window.ExhaleThemes || {}).aero = {
    start, stop,
    sosOrb: w => dewOrb(w, w, true),
    bottle: l => bottle(flavourColour(l)),
    skins: {
      orb: (w, h) => dewOrb(w, h, true),
      start: (w, h) => gel(w, h, 30, LIME),
      btnp: (w, h) => gel(w, h, h / 2, LIME),
      knob: (w, h) => gel(w, h, h / 2, LIME),
      slide: track,
      sos: (w, h) => wglass(w, h, h / 2, '#a8f0ff'),
      end: (w, h) => wglass(w, h, h / 2, '#d8fff0'),
      sec: (w, h) => wglass(w, h, h / 2, '#e8fff8'),
      btns: (w, h) => wglass(w, h, h / 2, '#e8fff8'),
      sostone: (w, h) => wglass(w, h, h / 2, '#9fe8f0'),
      next: (w, h) => wglass(w, h, 26, '#e6fff4'),
      seg: (w, h) => wglass(w, h, h / 2, '#e8fff8', false),
      menu: menuBtn,
      pfill: (w, h) => gel(w, h, h / 2, LIME),
      bub: (w, h, el) => liquidBubble(w, +el.dataset.level || 0, el.dataset.over === '1', .36),
      round: (w, h) => wglass(w, h, h / 2, '#e8fff8'),
      urgeb: (w, h, el) => pressed(el) ? gel(w, h, 14, LIME) : wglass(w, h, 14, '#e8fff8'),
      pill: (w, h, el) => pressed(el) ? gel(w, h, h / 2, LIME) : wglass(w, h, h / 2, '#e8fff8'),
      chip: (w, h, el) => pressed(el) ? gel(w, h, h / 2, LIME) : wglass(w, h, h / 2, '#e8fff8'),
      card: (w, h) => wglass(w, h, 22, '#effffa'),
    },
  };
})();
