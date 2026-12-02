// Pointer-driven 3D tilt: writes CSS vars (--rx, --ry, --mx, --my, --sx, --sy, --glare) on each element.
const Tilt = (() => {
  const items = new Set();
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let running = false;

  function attach(el, { idle = false, max = 16 } = {}) {
    const s = { el, idle, max, x: 0, y: 0, tx: 0, ty: 0, active: false, last: -1e9, phase: Math.random() * 100, key: '' };
    const upd = (e) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      s.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
      s.ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      s.active = true;
      s.last = performance.now();
    };
    const leave = () => { s.active = false; s.tx = 0; s.ty = 0; s.last = performance.now(); };
    el.addEventListener('pointermove', upd);
    el.addEventListener('pointerdown', upd);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); });
    items.add(s);
    if (!running) { running = true; requestAnimationFrame(frame); }
  }

  function frame(t) {
    for (const s of items) {
      if (!s.el.isConnected) { items.delete(s); continue; }
      let tx = s.tx, ty = s.ty;
      if (s.idle && !s.active && !reduce && t - s.last > 900) {
        tx = Math.sin(t / 1300 + s.phase) * 0.55;
        ty = Math.sin(t / 1700 + s.phase * 2) * 0.35;
      }
      s.x += (tx - s.x) * 0.12;
      s.y += (ty - s.y) * 0.12;
      const m = reduce ? s.max * 0.4 : s.max;
      const key = s.x.toFixed(3) + ',' + s.y.toFixed(3);
      if (key === s.key) continue;
      s.key = key;
      const st = s.el.style;
      st.setProperty('--ry', (s.x * m).toFixed(2) + 'deg');
      st.setProperty('--rx', (-s.y * m).toFixed(2) + 'deg');
      st.setProperty('--mx', (50 + s.x * 45).toFixed(1) + '%');
      st.setProperty('--my', (50 + s.y * 45).toFixed(1) + '%');
      st.setProperty('--sx', (-s.x * 10).toFixed(1) + 'px');
      st.setProperty('--sy', (-s.y * 10).toFixed(1) + 'px');
      st.setProperty('--glare', (0.2 + Math.min(1, Math.hypot(s.x, s.y)) * 0.6).toFixed(2));
    }
    if (items.size) requestAnimationFrame(frame);
    else running = false;
  }

  return { attach };
})();
