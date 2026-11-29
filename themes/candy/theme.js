/* Candy Gloss: skins and scene. Ported from the approved round 2 Today (design/round2/today.html).
   Skins are SVG strings drawn at each component's size (see renderSkins() in index.html).
   Scene: a static gradient and sparkles, plus the moving ribbon wave in WebGL. The design drew the wave by
   rewriting SVG paths every frame (25% CPU in the emulator, 177% on the phone); the shader draws the same
   bands at half resolution, 30 frames a second, in a strip only as tall as the wave, and stops while hidden,
   while a sheet is open and under reduced motion (then one still frame). */
(function () {
  let uid = 0;
  const id = p => 'cg' + p + (++uid);
  function rr(x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`; }
  const svg = (w, h, body) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="none">${body}</svg>`;
  const CHROME = '<stop offset="0" stop-color="#ffffff"/><stop offset=".18" stop-color="#d9d4cf"/><stop offset=".42" stop-color="#fbfaf8"/><stop offset=".55" stop-color="#9c948d"/><stop offset=".72" stop-color="#e9e5e1"/><stop offset="1" stop-color="#8a8079"/>';
  /* palettes: [top, mid, deep, caustic, rim] */
  const TANG = ['#ffc070', '#ff8414', '#ef5a00', '#ffe08a', '#8a2a00'];
  const STRAW = ['#ff6a84', '#d01640', '#9a0026', '#ff7a8a', '#5a0014'];

  /* translucent candy plastic, iMac G3 style: body, pinstripes, caustic, gloss, rim; optional chrome bezel */
  function candy(w, h, r, c, opt) {
    opt = opt || {};
    const a = id('c'), inset = opt.chrome ? 4 : 0, x = inset, y = inset, W = w - 2 * inset, H = h - 2 * inset, R = r - inset;
    const shape = rr(x, y, W, H, R);
    let s = `<defs>
  <linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".3" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>
  <radialGradient id="${a}k" cx=".5" cy="1.08" r=".75" gradientTransform="scale(1 ${Math.min(1.4, W / H * 0.45)})" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="${c[3]}" stop-opacity=".95"/><stop offset=".6" stop-color="${c[3]}" stop-opacity=".25"/><stop offset="1" stop-color="${c[3]}" stop-opacity="0"/></radialGradient>
  <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".6" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/></linearGradient>
  <pattern id="${a}p" width="6" height="3" patternUnits="userSpaceOnUse"><rect width="6" height="1.2" fill="#fff" opacity=".13"/></pattern>
  <clipPath id="${a}cl"><path d="${shape}"/></clipPath>
  <filter id="${a}is" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${opt.soft || 5}"/></filter>
  <linearGradient id="${a}ch" x1="0" y1="0" x2="0" y2="1">${CHROME}</linearGradient>
  </defs>`;
    if (opt.shadow !== false) s += `<path d="${rr(x + 2, y + 6, W - 4, H, R)}" fill="${c[4]}" opacity=".45" filter="url(#${a}is)"/>`;
    if (opt.chrome) s += `<path d="${rr(0, 0, w, h, r)}" fill="url(#${a}ch)"/><path d="${rr(.75, .75, w - 1.5, h - 1.5, r - .75)}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1.5"/><path d="${rr(x - 1, y - 1, W + 2, H + 2, R + 1)}" fill="#6a5e55"/>`;
    s += `<g clip-path="url(#${a}cl)"><path d="${shape}" fill="url(#${a}b)"/>
   <rect x="0" y="0" width="${w}" height="${h}" fill="url(#${a}p)"/>
   <path d="${shape}" fill="url(#${a}k)"/>
   <path d="${shape}" fill="none" stroke="${c[4]}" stroke-opacity=".55" stroke-width="7" filter="url(#${a}is)"/>
   <path d="${rr(x + 8, y + 3, W - 16, Math.min(H * .3, 40), Math.max(4, Math.min(R - 7, H * .15)))}" fill="url(#${a}g)" opacity=".8"/>
   <ellipse cx="${x + W * .5}" cy="${y + H + H * .12}" rx="${W * .4}" ry="${H * .2}" fill="${c[3]}" opacity=".45" filter="url(#${a}is)"/>
  </g>
  <path d="${shape}" fill="none" stroke="${c[4]}" stroke-opacity=".7" stroke-width="1.2"/>`;
    return svg(w, h, s);
  }
  /* glossy white Wii-style pill; sel adds the warm glow */
  function wii(w, h, r, sel, warm) {
    const a = id('w'), glow = warm || '#ff8a1e';
    return svg(w, h, `<defs>
   <linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#fbf6f2"/><stop offset=".51" stop-color="#f1e8e1"/><stop offset="1" stop-color="#fdf9f6"/></linearGradient>
   <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>
   <filter id="${a}f" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3"/></filter></defs>
   ${sel ? `<path d="${rr(-1, -1, w + 2, h + 2, r + 1)}" fill="${glow}" opacity=".75" filter="url(#${a}f)"/>` : `<path d="${rr(1, 4, w - 2, h - 2, r)}" fill="#a0603a" opacity=".22" filter="url(#${a}f)"/>`}
   <path d="${rr(0, 0, w, h, r)}" fill="url(#${a}b)"/>
   <path d="${rr(5, 2, w - 10, h * .42, r - 3)}" fill="url(#${a}g)" opacity=".9"/>
   <path d="${rr(.75, .75, w - 1.5, h - 1.5, r - .75)}" fill="none" stroke="${sel ? glow : '#d8c3b3'}" stroke-width="${sel ? 2.5 : 1.3}"/>
   <path d="${rr(2.2, 2.2, w - 4.4, h - 4.4, r - 2.2)}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".9"/>`);
  }
  function sessPanel(w, h) {
    const a = id('ss');
    return svg(w, h, `<defs><linearGradient id="${a}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff7f0"/></linearGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><filter id="${a}f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter></defs>
    <path d="${rr(2, 6, w - 4, h - 2, 30)}" fill="#a0603a" opacity=".25" filter="url(#${a}f)"/><path d="${rr(0, 0, w, h, 30)}" fill="url(#${a}b)"/><path d="${rr(6, 2, w - 12, 60, 26)}" fill="url(#${a}g)"/>
    <path d="${rr(.75, .75, w - 1.5, h - 1.5, 29.25)}" fill="none" stroke="#e7c2a8" stroke-width="1.3"/><path d="${rr(2.2, 2.2, w - 4.4, h - 4.4, 27.8)}" fill="none" stroke="#fff" stroke-width="1.2"/>`);
  }
  function slideTrack(w, h) {
    const a = id('s');
    return svg(w, h, `<defs><linearGradient id="${a}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0a04"/><stop offset="1" stop-color="#3a1a0e"/></linearGradient><linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><filter id="${a}f"><feGaussianBlur stdDeviation="2.5"/></filter></defs>
    <path d="${rr(0, 0, w, h, h / 2)}" fill="url(#${a}t)"/><path d="${rr(0, 0, w, h, h / 2)}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="4" filter="url(#${a}f)"/><path d="${rr(1, h * .5, w - 2, h * .5 - 1, h / 2)}" fill="url(#${a}g)" opacity=".5"/><path d="${rr(.5, .5, w - 1, h - 1, h / 2)}" fill="none" stroke="#fff" stroke-opacity=".55"/>`);
  }
  const checked = el => el.parentElement.getAttribute('aria-checked') === 'true';
  const pressed = el => el.parentElement.getAttribute('aria-pressed') === 'true';

  /* ---------------- scene: gradient (CSS) + sparkles (static SVG) + wave (WebGL strip) ---------------- */
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  /* Three soft bands with a bright line on each, the same curves as the design's band()/line():
     y = base + yo + sin(u*PI*f + t + ph)*amp + sin(u*PI*2.3 + t*.7)*amp*.35, thickness varies along x. */
  const FS = `precision mediump float;uniform vec2 r;uniform float t,base,top,sc;
  float yAt(float u,float tt,float ph,float amp,float yo,float f){return base+yo+sin(u*3.14159*f+tt+ph)*amp+sin(u*3.14159*2.3+tt*.7)*amp*.35;}
  vec4 band(float u,float y,float tt,float ph,float amp,float th,float yo,float f,vec3 c,float al){
    float cy=yAt(u,tt,ph,amp,yo,f);float k=th*(.35+.65*(sin(u*3.14159*1.3+tt*.6+ph)*.5+.5))*.5;
    float d=abs(y-cy);float a=smoothstep(k,k-3.,d)*al*(.25+.75*smoothstep(0.,.35,u)*smoothstep(1.,.7,u));
    return vec4(c,a);}
  float line(float u,float y,float tt,float ph,float amp,float yo,float f,float w){float d=abs(y-yAt(u,tt,ph,amp,yo,f));return smoothstep(w,0.,d);}
  void main(){vec2 p=gl_FragCoord.xy/sc;float u=p.x/r.x;float y=top+(r.y-p.y);
    vec4 o=vec4(0.);
    vec4 b1=band(u,y,t,0.,26.,70.,0.,1.6,vec3(1.,1.,1.),.22);
    vec4 b2=band(u,y,t*1.15,1.8,30.,46.,12.,1.4,vec3(1.,.9,.42),.35);
    vec4 b3=band(u,y,t*.8,3.4,22.,90.,40.,1.2,vec3(1.,.36,.66),.2);
    o=b3;o=vec4(mix(o.rgb,b1.rgb,b1.a),o.a+b1.a*(1.-o.a));o=vec4(mix(o.rgb,b2.rgb,b2.a),o.a+b2.a*(1.-o.a));
    float l=line(u,y,t,0.,26.,-4.,1.6,1.6)*.9+line(u,y,t*1.15,1.8,30.,18.,1.4,1.)*.6+line(u,y,t*.8,3.4,22.,40.,1.2,.8)*.7;
    o=vec4(mix(o.rgb,vec3(1.,1.,.92),clamp(l,0.,1.)),max(o.a,clamp(l,0.,1.)));
    gl_FragColor=vec4(o.rgb*o.a,o.a);}`;
  let S = null;
  function sparkles(w, h, n) { let s = ''; for (let i = 0; i < n; i++) { const x = (i * 97 + 31) % w, y = (i * 53 + 17) % h, r = 1 + (i % 3) * .7; s += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${.25 + (i % 4) * .12}"/>`; } return s; }
  /* the wave sits between the headline and the console on Today; elsewhere a third of the way down */
  function waveBase(app) {
    const sub = app.querySelector('.headline .sub'), con = app.querySelector('#console'), strip = app.querySelector('.strip');
    const top = app.getBoundingClientRect().top;
    if (!sub || !con) return innerHeight * .36;
    const hb = sub.getBoundingClientRect().bottom - top, ct = con.getBoundingClientRect().top - top;
    const st = strip && strip.offsetParent ? strip.getBoundingClientRect().top - top : ct;
    return st - hb > 70 ? (hb + st) / 2 - 4 : ct - 6;
  }
  function start(el, env) {
    const w = innerWidth, h = innerHeight;
    el.innerHTML = '<div class="sun"></div><svg viewBox="0 0 ' + w + ' ' + h + '">' + sparkles(w, Math.round(h * .42), 14) + '</svg>';
    const c = document.createElement('canvas'), band = 220, scale = .5;
    el.appendChild(c);
    const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
    if (!gl) { c.remove(); return; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { c.remove(); return; }
    gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(pr, n);
    S = { raf: 0, last: -1e9, t0: performance.now(), base: 0 };
    const place = () => {
      S.base = waveBase(env.app || document.body);
      const top = Math.max(0, S.base - band / 2);
      c.style.top = top + 'px'; c.style.height = band + 'px';
      c.width = Math.round(w * scale); c.height = Math.round(band * scale);
      gl.viewport(0, 0, c.width, c.height);
      S.top = top;
    };
    const draw = now => {
      const t = (now - S.t0) / 1000 * .32 + 1.3;
      gl.uniform2f(U('r'), w, band); gl.uniform1f(U('sc'), scale);   // r and y in CSS px; sc maps canvas px to CSS px
      gl.uniform1f(U('t'), t); gl.uniform1f(U('base'), S.base); gl.uniform1f(U('top'), S.top);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    place();
    S.place = place;
    S.onResize = () => { place(); if (env.reduced) draw(S.t0); };
    addEventListener('resize', S.onResize);
    S.mo = new MutationObserver(() => { const nb = waveBase(env.app || document.body); if (Math.abs(nb - S.base) > 2) { place(); if (env.reduced) draw(S.t0); } });
    S.mo.observe(document.getElementById('main'), { childList: true });
    if (env.reduced) { draw(S.t0); return; }
    // a 30 Hz timer, not a requestAnimationFrame loop: rAF wakes the main thread on every vsync (60 to 120 Hz)
    // even when it skips drawing. The canvas change is picked up by the next frame on its own.
    S.timer = setInterval(() => { if (!document.documentElement.classList.contains('sheet-open')) draw(performance.now()); }, 33);
  }
  function stop() {
    if (!S) return;
    clearInterval(S.timer); removeEventListener('resize', S.onResize); S.mo && S.mo.disconnect(); S = null;
  }

  (window.ExhaleThemes = window.ExhaleThemes || {}).candy = {
    start, stop,
    skins: {
      pod: (w, h, el) => wii(w, h, h / 2, checked(el)),
      start: (w, h) => candy(w, h, 34, TANG, { chrome: true }),
      sess: sessPanel,
      end: (w, h) => wii(w, h, h / 2, false),
      sos: (w, h) => candy(w, h, 36, STRAW, { chrome: true }),
      sec: (w, h) => wii(w, h, 25, false),
      slide: slideTrack,
      knob: (w, h) => candy(w, h, 22, TANG, { shadow: false }),
      // round 3 screens
      card: sessPanel,
      btnp: (w, h) => candy(w, h, h / 2, TANG, { chrome: true }),
      btns: (w, h) => wii(w, h, h / 2, false),
      round: (w, h) => wii(w, h, h / 2, false),
      urgeb: (w, h, el) => pressed(el) ? candy(w, h, 14, TANG, { shadow: false }) : wii(w, h, 14, false),
      pill: (w, h, el) => pressed(el) ? candy(w, h, h / 2, TANG, { shadow: false }) : wii(w, h, h / 2, false),
      chip: (w, h, el) => pressed(el) ? candy(w, h, h / 2, TANG, { shadow: false }) : wii(w, h, h / 2, false),
      segb: (w, h, el) => wii(w, h, h / 2, pressed(el)),
      podtile: (w, h) => wii(w, h, 18, false),
    },
    /* Kit: a pod as a candy object, liquid level inside (design: podSVG) */
    podSVG(level) {
      const a = id('pd'), body = rr(6, 22, 52, 86, 16), mouth = rr(20, 2, 24, 26, 9), ly = 40 + 58 * (1 - level);
      return `<svg class="pod" viewBox="0 0 64 110"><defs><linearGradient id="${a}m" x1="0" y1="0" x2="1" y2="0">${CHROME}</linearGradient>
     <linearGradient id="${a}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9a3a" stop-opacity=".75"/><stop offset=".45" stop-color="#ffd8a8" stop-opacity=".55"/><stop offset="1" stop-color="#e85a00" stop-opacity=".85"/></linearGradient>
     <linearGradient id="${a}l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d84a00"/><stop offset=".5" stop-color="#ff9a1a"/><stop offset="1" stop-color="#b83a00"/></linearGradient>
     <pattern id="${a}p" width="4" height="3" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#fff" opacity=".3"/></pattern>
     <clipPath id="${a}c"><path d="${body}"/></clipPath></defs>
     <ellipse cx="32" cy="108" rx="24" ry="4" fill="#7a2400" opacity=".25"/>
     <path d="${mouth}" fill="url(#${a}m)" stroke="#8a8079" stroke-width=".8"/>
     <g clip-path="url(#${a}c)"><path d="${body}" fill="url(#${a}b)"/>${level > 0 ? `<rect x="0" y="${ly}" width="64" height="80" fill="url(#${a}l)"/><path d="M6,${ly} Q32,${ly - 4} 58,${ly}" stroke="#ffe9a0" stroke-width="2" fill="none"/>` : ''}<rect width="64" height="110" fill="url(#${a}p)"/>
       <rect x="12" y="26" width="9" height="76" rx="4.5" fill="#fff" opacity=".7"/></g>
     <path d="${body}" fill="none" stroke="#8a2a00" stroke-opacity=".6" stroke-width="1.2"/></svg>`;
    },
    /* Progress week strip: candy for a smoke-free day, a glowing pill for today, dashed for a cigarette day */
    weekCell(k) {
      if (k === 'free') return candy(40, 46, 12, TANG, { shadow: false });
      if (k === 'today') return wii(40, 46, 12, true).replace('<svg ', '<svg style="overflow:visible" ');
      if (k === 'slip') return '<svg viewBox="0 0 40 46"><rect x="2" y="2" width="36" height="42" rx="10" fill="#fff" stroke="#b0281a" stroke-width="2.4" stroke-dasharray="5 4"/></svg>';
      return '';
    },
    /* the SOS breathing orb: a candy ball in chrome */
    sosOrb(w) {
      const a = id('co'), c = w / 2, R = w / 2 - 6;
      return `<svg viewBox="0 0 ${w} ${w}"><defs><radialGradient id="${a}b" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#ffcf7a"/><stop offset=".55" stop-color="#ff7a0e"/><stop offset="1" stop-color="#c84000"/></radialGradient>
  <linearGradient id="${a}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="${a}c" x1="0" y1="0" x2=".3" y2="1">${CHROME}</linearGradient>
  <pattern id="${a}p" width="6" height="4" patternUnits="userSpaceOnUse"><rect width="6" height="1.4" fill="#fff" opacity=".12"/></pattern>
  <clipPath id="${a}k"><circle cx="${c}" cy="${c}" r="${R - 6}"/></clipPath></defs>
  <circle cx="${c}" cy="${c}" r="${R}" fill="url(#${a}c)"/><circle cx="${c}" cy="${c}" r="${R - 6}" fill="url(#${a}b)"/>
  <g clip-path="url(#${a}k)"><rect width="${w}" height="${w}" fill="url(#${a}p)"/></g>
  <ellipse cx="${c}" cy="${c - R * .45}" rx="${R * .6}" ry="${R * .3}" fill="url(#${a}g)"/></svg>`;
    },
    /* the puff count bounces like a game score */
    count(el) { el.classList.add('juice'); },
  };
})();
