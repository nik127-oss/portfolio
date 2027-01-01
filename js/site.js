/* Lights each picture as it comes into view and, where the computer can draw it live, lets the lamp follow the pointer.
   The page is complete without this file: every picture is also a still image. */
(() => {
  const root = document.documentElement, $$ = (q, el = document) => [...el.querySelectorAll(q)];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.classList.add('js');

  const hover = matchMedia('(hover: hover)').matches, upright = matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)');
  const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

  // the name in the bar appears once the large one has gone
  new IntersectionObserver(([e]) => root.classList.toggle('past', !e.isIntersecting), { rootMargin: '-80px 0px 0px' }).observe(document.querySelector('h1'));

  const stages = $$('.stage').map(el => ({ el, name: el.dataset.picture, long: el.closest('.track'), steps: $$('.step', el), parts: $$('.parts b', el), seen: false, near: false, over: false, live: false, x: 0, y: 0, p: null, t: 0, since: 0, n: 0, key: '' }));
  let queued = 0, last = 0, ran = false, px = null, py = null, draw = null;
  const wake = () => { queued ||= requestAnimationFrame(tick); };

  function tick(now) {
    queued = 0; const gap = ran ? now - last : 0, dt = Math.min((now - last) / 1000, .1); last = now; ran = false; let more = false; const vh = innerHeight;
    for (const s of stages) if (s.seen) {
      const r = s.el.getBoundingClientRect(), track = s.long && s.long.getBoundingClientRect();
      const room = track ? track.height - r.height : 0;                                    // how far the page moves while the picture stands still
      const p = room > 40 ? clamp(((s.top ||= parseFloat(getComputedStyle(s.el).top) || 0) - track.top) / room) : s.name === 'wires' ? clamp(-r.top / r.height) : clamp((vh - r.top) / (vh + r.height));
      s.p = s.p === null ? p : s.p + (p - s.p) * (1 - Math.exp(-dt * 10)); if (Math.abs(p - s.p) > .0008) more = true; else s.p = p;
      if (s.steps.length) { const n = s.steps.length, at = n > 2 ? (s.p > .16) + (s.p > .66) : +(s.p > .5); s.steps.forEach((e, i) => e.classList.toggle('on', i === at)); s.parts.forEach((e, i) => e.classList.toggle('on', i === at)); }
      if (draw && s.live) more = draw(s, r, vh, dt, gap) || more;
    }
    if (more) { ran = true; wake(); }
  }

  const see = new IntersectionObserver(all => { for (const e of all) { const s = stages.find(s => s.el === e.target); s.seen = e.isIntersecting; if (e.intersectionRatio > .22 || e.intersectionRect.height > innerHeight * .4) { if (!s.lit) s.since = 0; s.lit = true; e.target.classList.add('lit'); } if (s.seen) last = performance.now(); } wake(); }, { threshold: [0, .23, .5] });
  stages.forEach(s => see.observe(s.el));
  addEventListener('scroll', wake, { passive: true }); addEventListener('resize', () => { stages.forEach(s => { s.top = 0; s.key = ''; }); wake(); });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') { px = e.clientX; py = e.clientY; wake(); } }, { passive: true });
  root.addEventListener('pointerleave', () => { px = py = null; wake(); });

  /* ---------- the live pictures ---------- */
  async function live() {
    if (navigator.connection?.saveData) return;
    const [{ Lamp }, { SCENES }, { POSES, frame }] = await Promise.all([import('./lamp.js'), import('./scenes.js'), import('./poses.js')]);
    const cv = document.createElement('canvas'), lamp = Lamp(cv); if (!lamp) return;
    // device pixels per page pixel: below FINE a live picture is less beautiful than the still one. MOST: pixels in one picture
    const FINE = hover ? .62 : 1.3, MOST = hover ? 2.4e6 : 9e5, sleep = () => new Promise(requestAnimationFrame), have = {};
    let share = 1, top = 2, misses = 0, over = false;

    const still = s => { s.live = false; s.el.classList.remove('live'); setTimeout(() => s.cv?.remove(), 1000); };
    const quit = () => { over = true; draw = null; stages.forEach(still); setTimeout(() => { lamp.drop(); lamp.gl.getExtension('WEBGL_lose_context')?.loseContext(); }, 1000); };
    cv.addEventListener('webglcontextlost', () => { if (!over) quit(); });

    // fewer pixels when the computer does not keep up, more when it does, and the still picture when it cannot
    let time = 0, count = 0, skip = 4, late = false;
    const judge = ms => { if (skip > 0) { skip--; return; } if (ms > 900 && !late) { late = true; return; } late = ms > 900; time += ms; if (++count < 24 && time < 600) return; const avg = time / count; time = count = 0;
      if (avg > 24) { const on = stages.filter(s => s.seen && s.live); if (on.every(s => s.fine <= FINE)) { if (avg > 36) { on.forEach(still); if (++misses > 1) quit(); } return; } top = share * .85; share *= clamp(18 / avg, .3, .85); }
      else if (avg < 18.6 && share * 1.3 < top) share *= 1.3; };

    draw = (s, r, vh, dt, gap) => {
      const P = POSES[s.name], shape = upright.matches && P.tall ? 'tall' : 'wide', busy = !P.small || !hover || s.over;
      if (P.plays ? busy : P.draws ? s.since < P.draws : false) { s.t += dt; } s.since += dt;
      // where the lamp should be: at the pointer, or, without one, where the scroll is
      let tx = 0, ty = 0; if (px !== null && (busy || !P.small)) { tx = clamp((px - r.left) / r.width * 2 - 1, -1, 1); ty = clamp((py - r.top) / r.height * 2 - 1, -1, 1); } else if (!hover) tx = clamp((r.top + r.height / 2 - vh / 2) / vh * -1.5, -1, 1) * (s.long ? 0 : 1);
      const k = 1 - Math.exp(-dt * (s.slow > 0 ? (s.slow -= dt, 1.1) : 5)); s.x += (tx - s.x) * k; s.y += (ty - s.y) * k; const going = Math.abs(tx - s.x) + Math.abs(ty - s.y) > .002;
      const c = frame(s.name, shape, { x: s.x, y: s.y, p: s.p, t: P.draws ? (s.fromStart ? s.since : 9) : s.t }), key = [...c.eye, ...c.at, ...c.focus, ...(c.lamp || []), ...(c.p || []), ...(c.q || [])].map(v => v.toFixed(3)).join();
      const q = s.fine = Math.min(devicePixelRatio, 2, Math.max(FINE, Math.sqrt(Math.min(MOST, s.speed * share) / (r.width * r.height)))), w = Math.max(2, Math.round(r.width * q)), h = Math.max(2, Math.round(r.height * q)), size = w + 'x' + h;
      const looks = P.plays || !hover ? 1 : clamp(Math.floor(s.speed * share / (w * h)), 1, 4);              // a fast graphics card looks at the scene several times per frame: smoother while it moves
      const moved = key !== s.key || size !== s.size; s.n = moved ? 0 : s.n + 1; if (s.n * looks > 60) return going; s.key = key; s.size = size;
      const jump = h * ((s.long ? 1.5 * Math.abs(s.p - (s.was?.[2] ?? s.p)) : 0) + .08 * (Math.abs(s.x - (s.was?.[0] ?? s.x)) + Math.abs(s.y - (s.was?.[1] ?? s.y)))); s.was = [s.x, s.y, s.p];      // about how many pixels things moved since the last frame
      if (gap) judge(gap); if (over || !s.live) return false;
      c.fov = Math.atan(Math.tan(c.fov * Math.PI / 360) * Math.min(1, c.ratio * r.height / r.width)) * 360 / Math.PI;                 // framed exactly like the still image under it
      lamp.draw(s.name, P.scene, c, w, h, moved ? .4 : 1 / (s.n + 2), looks, clamp((jump - 1) / 3));
      if (s.cv.width !== w || s.cv.height !== h) { s.cv.width = w; s.cv.height = h; } s.cx.drawImage(cv, 0, cv.height - h, w, h, 0, 0, w, h);
      if (!s.shown) { s.shown = true; s.el.classList.add('live'); }
      return true; };

    const start = async s => {
      const P = POSES[s.name], n = P.scene;
      have[n] ||= (async () => { const pics = await Promise.all(SCENES[n].images.map(async f => createImageBitmap(await (await fetch(new URL('../tex/' + f, SCRIPT))).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(!hover && f.startsWith('chip') ? { resizeWidth: 2048, resizeQuality: 'high' } : {}) })));
        await lamp.add(n, SCENES[n].glsl, pics, sleep); while (!lamp.ready(n)) { await new Promise(r => setTimeout(r, 60)); if (over) return; } })();
      await have[n]; if (over || s.live) return;
      // how many pixels this computer can draw in 12 ms. A resting graphics card can be twice as fast as it seems at first
      const r = s.el.getBoundingClientRect(), c = frame(s.name, upright.matches && P.tall ? 'tall' : 'wide', { p: s.p || 0 }), h = Math.round(Math.sqrt(1.6e5 / c.ratio)), w = Math.round(h * c.ratio);
      s.speed = 12 * w * h / await lamp.time(n, c, w, h, sleep); if (over || 2 * s.speed < FINE * FINE * r.width * r.height) return;
      s.cv = document.createElement('canvas'); s.cx = s.cv.getContext('2d', { alpha: false }); s.cv.setAttribute('aria-hidden', 'true'); s.el.querySelector('picture:last-of-type').after(s.cv);
      s.fromStart = !s.lit; if (s.name === 'wires' && scrollY < 40) { s.x = -1.1; s.slow = 2.6; } s.live = true; skip = 6; wake(); };

    // one after the other, the ones near the window first
    let chain = Promise.resolve(); const near = new IntersectionObserver(all => all.forEach(e => { if (!e.isIntersecting) return; near.unobserve(e.target); const s = stages.find(s => s.el === e.target); chain = chain.then(() => over || start(s)).catch(() => over || quit()); }), { rootMargin: '130% 0px' });
    stages.forEach(s => { near.observe(s.el); if (hover) { const box = s.el.closest('article') || s.el; box.addEventListener('pointerenter', () => { s.over = true; wake(); }); box.addEventListener('pointerleave', () => { s.over = false; }); } });
  }
  const SCRIPT = document.currentScript.src, go = () => (window.requestIdleCallback || setTimeout)(() => live().catch(() => {}));
  document.readyState === 'complete' ? go() : addEventListener('load', go);
})();
