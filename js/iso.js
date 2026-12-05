// Isometric practice field: your signed players on a pixel football field.
// Tap a player to select, tap the field to walk them there, drag to pan.
const Iso = (() => {
  const FW = 34, FH = 40, AX = 17, AY = 38;            // atlas frame size + foot anchor
  // atlas rows: S, N, E, SW, NW walk cycles (frame 0 doubles as idle); other directions are mirrors
  const DIRS = [
    { row: 2, n: 8, flip: false }, // 0 E
    { row: 3, n: 6, flip: true },  // 1 SE (mirrored SW)
    { row: 0, n: 8, flip: false }, // 2 S
    { row: 3, n: 6, flip: false }, // 3 SW
    { row: 2, n: 8, flip: true },  // 4 W (mirrored E)
    { row: 4, n: 8, flip: false }, // 5 NW
    { row: 1, n: 8, flip: false }, // 6 N
    { row: 4, n: 8, flip: true },  // 7 NE (mirrored NW)
  ];
  const STRIDE = 2.6;                                  // yards per full walk cycle (two steps)
  const TW = 16, TH = 8;                               // tile = 1 yard
  const FX = 53.3, FY = 120, PAD = 6;                  // field width (across) x length, sideline pad
  const OX = (FY + PAD) * (TW / 2) + PAD * (TW / 2);   // world x of tile (−PAD, …) origin shift
  const OY = 24;
  const WW = Math.ceil((FX + FY + PAD * 4) * (TW / 2)), WH = Math.ceil((FX + FY + PAD * 4) * (TH / 2)) + OY * 2;
  const SPEED = 5;                                     // yards / second (jog)

  const hx = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  function cv(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; return [c, g];
  }
  const toScreen = (tx, ty) => [OX + (tx - ty) * (TW / 2), OY + (tx + ty + PAD * 2) * (TH / 2)];
  function toTile(sx, sy) {
    const a = (sx - OX) / (TW / 2), b = (sy - OY) / (TH / 2) - PAD * 2;
    return [(a + b) / 2, (b - a) / 2];
  }

  // ---------- assets ----------
  let atlas = null;
  const atlasReady = new Promise((res) => {
    const img = new Image();
    img.onload = () => { atlas = img; res(); };
    img.onerror = () => res();
    img.src = 'assets/iso-player.png';
  });

  function hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx];
  }
  // recolour the blue kit to the team's primary, the yellow helmet to the team's helmet, the tan skin to the player's tone
  const tintCache = new Map();
  function tinted(p) {
    const key = p.team.primary + p.team.helmet + p.look.skin[0];
    if (tintCache.has(key)) return tintCache.get(key);
    const [c, g] = cv(atlas.width, atlas.height);
    g.drawImage(atlas, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    const kit = hx(p.team.primary), skin = hx(p.look.skin[0]), helm = hx(p.team.helmet);
    const KIT_BASE = 68, SKIN_BASE = 154, HELM_BASE = 195;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const [h, s, v] = hsv(d[i], d[i + 1], d[i + 2]);
      const L = lum([d[i], d[i + 1], d[i + 2]]);
      let t = null, base = 0;
      if (s > 0.35 && h > 195 && h < 260) { t = kit; base = KIT_BASE; }
      else if (s > 0.72 && h >= 36 && h < 66 && v > 90) { t = helm; base = HELM_BASE; }
      else if (s > 0.2 && h >= 12 && h < 45 && v > 70) { t = skin; base = SKIN_BASE; }
      if (!t) continue;
      const f = L / base;
      for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, f <= 1 ? t[k] * f : t[k] + (255 - t[k]) * (f - 1) * 0.7));
    }
    g.putImageData(im, 0, 0);
    tintCache.set(key, c);
    return c;
  }

  // ---------- field (rendered per pixel once, so every edge stays crisp) ----------
  let fieldCanvas = null;
  function buildField() {
    const [c, g] = cv(WW, WH);
    const im = g.createImageData(WW, WH), d = im.data;
    const cols = {
      a: hx('#3f8a45'), b: hx('#3a8040'), side: hx('#2c6332'), line: hx('#eef3ee'),
      ezA: hx('#1f4fa8'), ezB: hx('#b3202a'), wall: hx('#1b2a1e'),
    };
    for (let y = 0; y < WH; y++) {
      for (let x = 0; x < WW; x++) {
        const [tx, ty] = toTile(x + 0.5, y + 0.5);
        if (tx < -PAD || tx > FX + PAD || ty < -PAD || ty > FY + PAD) continue;
        let col;
        const inField = tx >= 0 && tx <= FX && ty >= 0 && ty <= FY;
        if (!inField) col = cols.side;
        else if (ty < 10) col = cols.ezA;
        else if (ty > 110) col = cols.ezB;
        else col = Math.floor((ty - 10) / 5) % 2 ? cols.b : cols.a;
        const lineW = 0.22;
        if (inField) {
          const r5 = Math.round(ty / 5) * 5;
          const onYard = Math.abs(ty - r5) < lineW && r5 >= 10 && r5 <= 110;
          const onEdge = tx < lineW * 1.5 || tx > FX - lineW * 1.5 || ty < lineW * 1.5 || ty > FY - lineW * 1.5;
          const r1 = Math.round(ty);
          const onHash = Math.abs(ty - r1) < 0.14 && r1 > 10 && r1 < 110 &&
            ((tx > 22.6 && tx < 23.6) || (tx > 29.7 && tx < 30.7) || (tx > 0.6 && tx < 1.6) || (tx > FX - 1.6 && tx < FX - 0.6));
          if (onYard || onEdge || onHash) col = cols.line;
        }
        const n = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        const j = (n % 17) === 0 ? 10 : (n % 23) === 0 ? -10 : 0;
        const k = (y * WW + x) * 4;
        d[k] = Math.max(0, Math.min(255, col[0] + j)); d[k + 1] = Math.max(0, Math.min(255, col[1] + j)); d[k + 2] = Math.max(0, Math.min(255, col[2] + j)); d[k + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    // end zone wordmarks, flat on the turf
    for (const [ty, word] of [[5, 'PIXEL'], [115, 'GRIDIRON']]) {
      const [lc, lg] = cv(word.length * 4 * 3, 15);
      PixelArt.text(lg, word, 0, 0, 'rgba(255,255,255,0.55)', 3, 3);
      g.save();
      const [sx, sy] = toScreen(FX / 2, ty);
      g.setTransform(TW / 2 / 5, TH / 2 / 5, -TW / 2 / 5, TH / 2 / 5, sx, sy);
      g.drawImage(lc, -lc.width / 2, -lc.height / 2);
      g.restore();
    }
    return c;
  }

  // ---------- formation ----------
  const LOS = 35; // line of scrimmage (yards from back of left end zone)
  const SLOTS = {
    QB: [[26.6, LOS - 5]], RB: [[26.6, LOS - 9], [29, LOS - 8]],
    OL: [[22.6, LOS - 1], [24.6, LOS - 1], [26.6, LOS - 1], [28.6, LOS - 1], [30.6, LOS - 1]],
    TE: [[33, LOS - 1.5], [20.2, LOS - 1.5]], WR: [[7, LOS - 1], [46, LOS - 1], [40, LOS - 2.5], [13, LOS - 2.5]],
    K: [[26.6, LOS - 14]],
    DL: [[23.6, LOS + 1.5], [25.6, LOS + 1.5], [27.6, LOS + 1.5], [29.6, LOS + 1.5]],
    LB: [[21, LOS + 5], [26.6, LOS + 5.5], [32, LOS + 5]], CB: [[7, LOS + 6], [46, LOS + 6], [38, LOS + 7]],
    S: [[20, LOS + 13], [33, LOS + 13]],
  };

  // ---------- state ----------
  let canvas, ctx, hud, players = [], selected = null, cam = { x: 0, y: 0 }, scale = 3, raf = 0, last = 0, running = false;

  function setup(list) {
    const used = {};
    players = list.slice(0, 22).map((p, i) => {
      const slots = SLOTS[p.pos.id] || [[26.6, LOS - 4]];
      const n = used[p.pos.id] = (used[p.pos.id] || 0) + 1;
      let [tx, ty] = slots[(n - 1) % slots.length];
      if (n > slots.length) { tx += (n - slots.length) * 2.2; ty -= 2; }
      const defense = p.pos.side === 'D';
      return { p, tx, ty, gx: tx, gy: ty, dir: defense ? 7 : 3, walk: 0, moving: false, i };
    });
    selected = players[0] || null;
    if (selected) centerOn(selected);
    else { const [sx, sy] = toScreen(FX / 2, LOS); cam.x = sx; cam.y = sy; }
    updateHud();
  }

  function centerOn(pl) { const [sx, sy] = toScreen(pl.tx, pl.ty); cam.x = sx; cam.y = sy - 12; }

  function resize() {
    const r = canvas.getBoundingClientRect();
    scale = Math.max(2, Math.min(4, Math.round(r.width / 300)));
    canvas.width = Math.max(1, Math.round(r.width / scale));
    canvas.height = Math.max(1, Math.round(r.height / scale));
    ctx.imageSmoothingEnabled = false;
  }

  function updateHud() {
    if (!hud) return;
    if (!players.length) { hud.innerHTML = 'NO PLAYERS YET.<br>SIGN SOME FROM PACKS.'; return; }
    if (!selected) { hud.textContent = 'TAP A PLAYER'; return; }
    const p = selected.p;
    hud.innerHTML = `<b>${p.first.toUpperCase()} ${p.last.toUpperCase()}</b><br>${p.pos.id} · ${p.overall} OVR · ${p.team.name.toUpperCase()}`;
  }

  // ---------- loop ----------
  function step(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    for (const pl of players) {
      const dx = pl.gx - pl.tx, dy = pl.gy - pl.ty, dist = Math.hypot(dx, dy);
      if (dist > 0.05) {
        const m = Math.min(dist, SPEED * dt);
        pl.tx += (dx / dist) * m; pl.ty += (dy / dist) * m;
        const sdx = (dx - dy) * (TW / 2), sdy = (dx + dy) * (TH / 2);   // screen-space direction
        pl.dir = ((Math.round(Math.atan2(sdy, sdx) / (Math.PI / 4)) % 8) + 8) % 8;
        pl.walk += m / STRIDE; pl.moving = true;
      } else { pl.tx = pl.gx; pl.ty = pl.gy; pl.moving = false; }
    }
    draw();
    raf = requestAnimationFrame(step);
  }

  function draw() {
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = '#102016'; ctx.fillRect(0, 0, W, H);
    const ox = Math.round(W / 2 - cam.x), oy = Math.round(H / 2 - cam.y);
    ctx.drawImage(fieldCanvas, ox, oy);
    const order = players.slice().sort((a, b) => (a.tx + a.ty) - (b.tx + b.ty));
    for (const pl of order) {
      const [sx, sy] = toScreen(pl.tx, pl.ty);
      const x = Math.round(ox + sx), y = Math.round(oy + sy);
      // shadow
      ctx.fillStyle = 'rgba(8,30,12,0.45)';
      ctx.fillRect(x - 6, y - 1, 13, 3); ctx.fillRect(x - 8, y, 17, 1);
      if (pl === selected) {
        ctx.fillStyle = '#ffd84a';
        ctx.fillRect(x - 9, y - 3, 19, 1); ctx.fillRect(x - 9, y + 3, 19, 1);
        ctx.fillRect(x - 11, y - 2, 2, 5); ctx.fillRect(x + 10, y - 2, 2, 5);
      }
      const D = DIRS[pl.dir];
      const fi = pl.moving ? Math.floor((pl.walk % 1) * D.n) : 0;
      const img = tinted(pl.p);
      ctx.save();
      if (D.flip) { ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0); }
      ctx.drawImage(img, fi * FW, D.row * FH, FW, FH, x - AX, y - AY, FW, FH);
      ctx.restore();
      if (pl === selected) {
        const label = `${pl.p.pos.id} ${pl.p.last}`.toUpperCase();
        const w = label.length * 4 + 3, lx = x - Math.floor(w / 2), ly = y - AY - 9;
        ctx.fillStyle = '#17121c'; ctx.fillRect(lx - 1, ly - 1, w + 2, 9);
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(lx, ly, w, 7);
        PixelArt.text(ctx, label, lx + 2, ly + 1, '#17121c');
        ctx.fillStyle = '#ffd84a'; ctx.fillRect(x - 1, ly + 7, 3, 1); ctx.fillRect(x, ly + 8, 1, 1);
      }
    }
  }

  // ---------- input ----------
  let ptr = null;
  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * canvas.width, py = ((e.clientY - r.top) / r.height) * canvas.height;
    return [px - Math.round(canvas.width / 2 - cam.x), py - Math.round(canvas.height / 2 - cam.y)];
  }
  function onDown(e) { canvas.setPointerCapture(e.pointerId); ptr = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, drag: false }; }
  function onMove(e) {
    if (!ptr) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (!ptr.drag && Math.hypot(dx, dy) > 6) ptr.drag = true;
    if (ptr.drag) { cam.x = ptr.cx - dx / scale; cam.y = ptr.cy - dy / scale; clampCam(); }
  }
  function onUp(e) {
    if (!ptr) return;
    const wasDrag = ptr.drag; ptr = null;
    if (wasDrag) return;
    const [wx, wy] = toWorld(e);
    // hit test players, front-most first
    const order = players.slice().sort((a, b) => (b.tx + b.ty) - (a.tx + a.ty));
    for (const pl of order) {
      const [sx, sy] = toScreen(pl.tx, pl.ty);
      if (wx > sx - 9 && wx < sx + 9 && wy > sy - 33 && wy < sy + 3) { selected = pl; updateHud(); return; }
    }
    if (selected) {
      const [tx, ty] = toTile(wx, wy);
      selected.gx = Math.max(-PAD + 1, Math.min(FX + PAD - 1, tx));
      selected.gy = Math.max(-PAD + 1, Math.min(FY + PAD - 1, ty));
    }
  }
  function clampCam() {
    cam.x = Math.max(0, Math.min(WW, cam.x));
    cam.y = Math.max(0, Math.min(WH, cam.y));
  }

  async function start(list, el, hudEl) {
    canvas = el; hud = hudEl; ctx = canvas.getContext('2d');
    await atlasReady;
    if (!fieldCanvas) fieldCanvas = buildField();
    if (!canvas.dataset.bound) {
      canvas.dataset.bound = '1';
      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', () => { ptr = null; });
      window.addEventListener('resize', () => { if (running) resize(); });
    }
    resize();
    setup(list);
    if (!running) { running = true; last = 0; raf = requestAnimationFrame(step); }
  }
  function stop() { running = false; cancelAnimationFrame(raf); }

  return { start, stop, toScreen, toTile };
})();
