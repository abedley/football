// All art is drawn pixel-by-pixel on tiny canvases, then upscaled with no smoothing.
const PixelArt = (() => {
  const S = 4; // export scale
  const OUT = '#3a1d12';
  const WOOD = '#d39257', WOOD_D = '#b97640', WOOD_L = '#e6ab70';
  const PARCH = '#f3dfb0', PARCH_D = '#d9bf86', PARCH_L = '#fff0cc';
  const W = 96, H = 132;
  const WIN = { x: 14, y: 25, w: 68, h: 54 };

  const PAL = {
    Common: { mid: '#c98b4b', hi: '#f0bd84', lo: '#8a5a2b', gem: '#7a4a22',
      banner: '#e8c48a', bannerHi: '#f6dcae', bannerLo: '#b98f55', bgA: '#3a78b8', bgB: '#25568f' },
    Rare: { mid: '#b9c4cf', hi: '#ffffff', lo: '#6d7a88', gem: '#3aa0e8',
      banner: '#dfe8f0', bannerHi: '#ffffff', bannerLo: '#98a7b6', bgA: '#2aa597', bgB: '#1a6e66' },
    Epic: { mid: '#f2c032', hi: '#fff3a0', lo: '#b97f16', gem: '#e0452b',
      banner: '#f7d84a', bannerHi: '#fff09a', bannerLo: '#c99a1c', bgA: '#1aa0e0', bgB: '#11589c' },
    Legendary: { mid: '#ffcf3a', hi: '#ffffff', lo: '#d0571c', gem: '#b23cf0',
      banner: '#ffb43a', bannerHi: '#ffe39a', bannerLo: '#c8641c', bgA: '#ea4a30', bgB: '#8f1d2c' },
    Back: { mid: '#3f5ea8', hi: '#8fb0ff', lo: '#1f2f5e', gem: '#ffd84a' },
  };

  // 3x5 bitmap font
  const FONT = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
    E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
    Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111',
    0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010',
    8: '111101111101111', 9: '111101111001110',
    '.': '000000000000010', '-': '000000111000000', '+': '000010111010000', "'": '010010000000000',
    '!': '010010010000010', '/': '001001010100100', ' ': '000000000000000',
  };

  function cv(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return [c, g];
  }
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const P = (g, x, y, c) => R(g, x, y, 1, 1, c);
  function E(g, cx, cy, rx, ry, c) {
    g.fillStyle = c;
    const rr = (ry + 0.5) * (ry + 0.5);
    for (let dy = -ry; dy <= ry; dy++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / rr)));
      g.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
    }
  }
  function text(g, str, x, y, c, sx = 1, sy = sx) {
    g.fillStyle = c;
    str = String(str).toUpperCase();
    for (let i = 0; i < str.length; i++) {
      const gl = FONT[str[i]] || FONT[' '];
      for (let b = 0; b < 15; b++) {
        if (gl[b] === '1') g.fillRect(x + i * 4 * sx + (b % 3) * sx, y + Math.floor(b / 3) * sy, sx, sy);
      }
    }
  }
  const tw = (str, sx = 1) => (String(str).length ? String(str).length * 4 * sx - sx : 0);
  const textC = (g, str, cx, y, c, sx = 1, sy = sx) => text(g, str, Math.round(cx - tw(str, sx) / 2), y, c, sx, sy);
  function textO(g, str, cx, y, c, sx = 1, sy = sx, o = OUT) {
    const x = Math.round(cx - tw(str, sx) / 2);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 2; dy++) if (dx || dy) text(g, str, x + dx, y + dy, o, sx, sy);
    text(g, str, x, y, c, sx, sy);
  }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) =>
      Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  function up(c, s = S) {
    const [u, g] = cv(c.width * s, c.height * s);
    g.drawImage(c, 0, 0, u.width, u.height);
    return u.toDataURL('image/png');
  }
  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
  }

  function football(g, cx, cy, rx, ry) {
    E(g, cx, cy, rx + 1, ry + 1, OUT);
    E(g, cx, cy, rx, ry, '#6b3313');
    E(g, cx - 1, cy - 1, rx - 1, ry - 1, '#9c5226');
    R(g, cx - Math.round(rx * 0.5), cy - ry + 1, Math.max(1, Math.round(rx * 0.4)), 1, '#c07440');
    if (rx >= 8) {
      const off = rx - Math.max(3, Math.round(rx * 0.25));
      const h = Math.floor(ry * Math.sqrt(1 - (off / (rx + 0.5)) ** 2));
      const bw = rx >= 14 ? 2 : 1;
      R(g, cx - off - bw + 1, cy - h, bw, h * 2 + 1, '#f4f4f4');
      R(g, cx + off, cy - h, bw, h * 2 + 1, '#f4f4f4');
    }
    const lw = Math.max(3, Math.round(rx * 0.7)) | 1;
    R(g, cx - (lw >> 1), cy - 1, lw, 1, '#f4f4f4');
    for (let x = cx - (lw >> 1); x < cx + (lw >> 1) + 1; x += 2) { P(g, x, cy - 2, '#f4f4f4'); P(g, x, cy, '#f4f4f4'); }
  }

  function frame(g, pal, rnd) {
    R(g, 0, 0, W, H, OUT);
    R(g, 1, 1, W - 2, H - 2, pal.mid);
    R(g, 1, 1, W - 2, 1, pal.hi); R(g, 1, 1, 1, H - 2, pal.hi);
    R(g, 2, 2, W - 4, 1, shade(pal.mid, 0.3)); R(g, 2, 2, 1, H - 4, shade(pal.mid, 0.3));
    R(g, 2, H - 2, W - 3, 1, pal.lo); R(g, W - 2, 2, 1, H - 3, pal.lo);
    R(g, 4, 4, W - 8, H - 8, OUT);
    R(g, 5, 5, W - 10, H - 10, WOOD);
    for (let i = 0; i < 16; i++) {
      const x = 6 + Math.floor(rnd() * (W - 12));
      const y = 6 + Math.floor(rnd() * (H - 14));
      R(g, x, y, 1, Math.min(3 + Math.floor(rnd() * 14), H - 6 - y), WOOD_D);
    }
    R(g, 5, 5, W - 10, 1, WOOD_L); R(g, 5, 5, 1, H - 10, WOOD_L);
    R(g, 5, H - 6, W - 10, 1, WOOD_D); R(g, W - 6, 5, 1, H - 10, WOOD_D);
  }

  function corners(g, pal) {
    for (const [x, y] of [[1, 1], [W - 10, 1], [1, H - 10], [W - 10, H - 10]]) {
      R(g, x, y, 9, 9, OUT);
      R(g, x + 1, y + 1, 7, 7, pal.mid);
      R(g, x + 1, y + 1, 7, 1, pal.hi); R(g, x + 1, y + 1, 1, 7, pal.hi);
      R(g, x + 2, y + 2, 5, 5, OUT);
      R(g, x + 3, y + 3, 3, 3, pal.gem);
      P(g, x + 3, y + 3, shade(pal.gem, 0.6));
    }
  }

  function banner(g, pal, name) {
    const x = 12, y = 7, w = 72, h = 14;
    R(g, x - 5, y + 3, 7, h - 2, OUT); R(g, x - 4, y + 4, 6, h - 4, pal.bannerLo);
    R(g, x + w - 2, y + 3, 7, h - 2, OUT); R(g, x + w - 2, y + 4, 6, h - 4, pal.bannerLo);
    R(g, x, y, w, h, OUT);
    R(g, x + 1, y + 1, w - 2, h - 2, pal.banner);
    R(g, x + 1, y + 1, w - 2, 1, pal.bannerHi);
    R(g, x + 1, y + h - 2, w - 2, 1, pal.bannerLo);
    const sx = tw(name, 2) <= w - 6 ? 2 : 1;
    const ty = y + 2;
    textC(g, name, x + w / 2, ty + 1, pal.bannerLo, sx, 2);
    textC(g, name, x + w / 2, ty, OUT, sx, 2);
  }

  function textBox(g, p) {
    R(g, 8, 85, 80, 39, OUT);
    R(g, 9, 86, 78, 37, PARCH);
    R(g, 9, 86, 78, 1, PARCH_L); R(g, 9, 86, 1, 37, PARCH_L);
    R(g, 9, 122, 78, 1, PARCH_D); R(g, 86, 86, 1, 37, PARCH_D);
    const badge = p.pos.side === 'O' ? '#2b59c3' : p.pos.side === 'D' ? '#c0392b' : '#7d3cbf';
    const bw = tw(p.pos.id) + 6;
    R(g, 11, 88, bw, 9, OUT); R(g, 12, 89, bw - 2, 7, badge); R(g, 12, 89, bw - 2, 1, shade(badge, 0.4));
    text(g, p.pos.id, 14, 90, '#ffffff');
    for (const dx of [-6, 0, 6]) {
      const x = 44 + dx, y = 92;
      P(g, x, y - 1, '#f08a24'); P(g, x - 1, y, '#f08a24'); P(g, x + 1, y, '#f08a24'); P(g, x, y + 1, '#f08a24');
      P(g, x, y, '#ffd27a');
    }
    text(g, 'OVR', 57, 92, '#8a6a3a');
    const ov = String(p.overall);
    text(g, ov, 85 - tw(ov, 2) + 1, 88, '#c8a060', 2);
    text(g, ov, 85 - tw(ov, 2), 87, OUT, 2);
    textC(g, p.ability, 48, 100, OUT);
    for (let x = 12; x < 85; x += 2) P(g, x, 107, PARCH_D);
    p.stats.forEach(([k, v], i) => {
      const x = i % 2 ? 51 : 12, y = i < 2 ? 110 : 116;
      text(g, k, x, y, '#8a6a3a');
      const col = v >= 90 ? '#1f8a3a' : v >= 80 ? '#b07a00' : '#5a3a22';
      const vs = String(v);
      text(g, vs, x + 32 - tw(vs), y, col);
    });
  }


  // ---------- vintage variant: early-90s trading card layout ----------
  const DOTS = { Common: '#3a7fd0', Rare: '#1ea3a0', Epic: '#e0a320', Legendary: '#e04a3a' };
  const VW_ = { x: 7, y: 9, w: 82, h: 104 };
  const lumOf = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };

  function silhouette(src, col) {
    const [c, g] = cv(src.width, src.height);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    R(g, 0, 0, c.width, c.height, col);
    return c;
  }

  function wordmark(o, word, x, y, fill, maxS = 3, maxW = 70) {
    const sx = tw(word, maxS) <= maxW ? maxS : maxS - 1, sy = maxS;
    const w = tw(word, sx), h = 5 * sy;
    const [tc, tg] = cv(w, h);
    text(tg, word, 0, 0, fill, sx, sy);
    tg.globalCompositeOperation = 'source-atop';
    R(tg, 0, 0, w, Math.floor(h * 0.4), shade(fill, 0.4));
    R(tg, 0, h - 3, w, 3, shade(fill, -0.25));
    const [sc, sg] = cv(w + 8, h);
    for (let yy = 0; yy < h; yy++) sg.drawImage(tc, 0, yy, w, 1, Math.floor((h - 1 - yy) / 2), yy, w, 1);
    const dark = silhouette(sc, OUT);
    o.drawImage(dark, x + 2, y + 2);
    for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) o.drawImage(dark, x + dx, y + dy);
    o.drawImage(sc, x, y);
  }

  function cup(o) {
    const gold = '#f2c032', hi = '#fff09a', lo = '#b97f16';
    // outline pass then fill pass
    for (const pass of [0, 1]) {
      const g1 = pass ? gold : OUT, e = pass ? 0 : 1;
      for (let y = 96; y <= 105; y++) {
        const hw = Math.round(10 - (y - 96) * 0.65);
        R(o, 15 - hw - e, y - (y === 96 ? e : 0), hw * 2 + 1 + e * 2, 1 + (y === 105 ? e : 0), g1);
      }
      R(o, 13 - e, 106, 5 + e * 2, 3 + e, g1);
      R(o, 9 - e, 109, 13 + e * 2, 3 + e, g1);
    }
    R(o, 6, 96, 19, 1, hi); R(o, 8, 98, 3, 5, hi); R(o, 20, 97, 2, 7, lo);
    P(o, 4, 98, OUT); P(o, 4, 99, gold); P(o, 4, 100, OUT); P(o, 26, 98, OUT); P(o, 26, 99, gold); P(o, 26, 100, OUT);
    R(o, 1, 113, 32, 10, OUT);
    R(o, 2, 114, 30, 8, '#1d2b52');
    text(o, 'ALL-PRO', 3, 116, gold);
  }

  function vintageArt(p, pal) {
    const T = p.team;
    const [c, g] = cv(W, H);
    R(g, 0, 0, W, H, '#f4f1e6');
    const dot = DOTS[p.rarity];
    for (let y = 1; y < H - 1; y += 3) {
      for (let x = 1 + ((y / 3) & 1) * 2; x < W - 1; x += 4) {
        const d = Math.max((1 - x / W) * 0.55 + (y / H) * 0.55, (x / W) * 0.5 + (1 - y / H) * 0.5);
        if (d > 0.8) R(g, x, y, 2, 2, dot);
        else if (d > 0.64) R(g, x, y, 2, 1, dot);
        else if (d > 0.46) P(g, x, y, dot);
      }
    }
    R(g, 0, 0, W, 1, '#cfc8b4'); R(g, 0, H - 1, W, 1, '#cfc8b4'); R(g, 0, 0, 1, H, '#cfc8b4'); R(g, W - 1, 0, 1, H, '#cfc8b4');
    const V = VW_;
    R(g, V.x - 3, V.y - 3, V.w + 6, V.h + 6, OUT);
    R(g, V.x - 2, V.y - 2, V.w + 4, V.h + 4, T.primary);
    R(g, V.x + V.w, V.y, 2, V.h + 2, '#f2d23a');
    R(g, V.x, V.y + V.h, V.w + 2, 2, '#f2d23a');

    // overlay elements that sit on top of the photo
    const [oc, o] = cv(W, H);
    const sec = T.secondary, secL = lumOf(sec);
    const markFill = secL > 0.3 && secL < 0.92 ? sec : '#f08a24';
    wordmark(o, T.name.split(' ').pop().toUpperCase(), 3, 1, markFill);
    R(o, 79, 2, 14, 9, OUT); R(o, 80, 3, 12, 7, T.primary); text(o, 'PG', 82, 4, '#ffffff');

    const plate = secL > 0.3 && secL < 0.92 ? sec : '#f08a24';
    for (const pass of [0, 1]) {
      for (let y = 109; y <= 121; y++) {
        const s = Math.floor((121 - y) / 3);
        const l = 34 + s, r = 93 + s;
        if (!pass) R(o, l - 1, y - (y === 109 ? 1 : 0), r - l + 2, y === 121 || y === 109 ? 2 : 1, OUT);
        else R(o, l, y, r - l - 1, 1, y === 109 ? shade(plate, 0.35) : y === 121 ? shade(plate, -0.3) : plate);
      }
    }
    let name = `${p.first} ${p.last}`.toUpperCase();
    if (tw(name) > 54) name = `${p.first[0]}. ${p.last}`.toUpperCase();
    if (tw(name) > 54) name = p.last.toUpperCase();
    const nc = lumOf(plate) > 0.55 ? OUT : '#ffffff';
    textC(o, name, 64, 111, nc, 1, 2);
    const tag = `${p.pos.id} ${p.overall}`;
    const tW = tw(tag) + 4;
    R(o, 92 - tW, 100, tW + 2, 8, OUT); R(o, 93 - tW, 101, tW, 6, '#ffffff');
    text(o, tag, 95 - tW, 102, OUT);
    if (p.rarityRank >= 2) cup(o);

    const sc = Scenes.renderVintage(p);
    const [c2, g2] = cv(W * 2, H * 2);
    g2.drawImage(c, 0, 0, W * 2, H * 2);
    g2.drawImage(sc.bg, V.x * 2, V.y * 2);
    g2.drawImage(sc.fig, V.x * 2, V.y * 2);
    g2.drawImage(oc, 0, 0, W * 2, H * 2);

    const [mc, mg] = cv(W * 2, H * 2);
    R(mg, 0, 0, W * 2, H * 2, '#fff');
    mg.clearRect(V.x * 2, V.y * 2, V.w * 2, V.h * 2);
    return { front: up(c2, 2), mask: up(mc, 2), scene: sc.scene, bg: sc.bgType };
  }

  // ---------- graffiti variant: sticker cut-out over gold marker doodles ----------
  function graffitiArt(p) {
    const T = p.team;
    const PX = 5, PY = 5;
    const [c, g] = cv(W, H);
    R(g, 0, 0, W, H, '#f7f5ef');
    R(g, 0, 0, W, 1, '#d8d2c0'); R(g, 0, H - 1, W, 1, '#d8d2c0'); R(g, 0, 0, 1, H, '#d8d2c0'); R(g, W - 1, 0, 1, H, '#d8d2c0');
    const ink = lumOf(T.primary) > 0.6 ? OUT : T.primary;
    const full = T.name.toUpperCase();
    text(g, tw(full) <= 58 ? full : full.split(' ')[0], 35, 104, ink);
    R(g, 34, 110, 58, 12, shade(T.primary, -0.15));
    R(g, 34, 123, 50, 7, shade(T.primary, -0.5));
    let name = `${p.first} ${p.last}`.toUpperCase();
    if (tw(name) > 46) name = `${p.first[0]}. ${p.last}`.toUpperCase();
    if (tw(name) > 46) name = p.last.toUpperCase();
    text(g, name, 36, 124, '#ffffff');
    for (const [x, y] of [[3, 128], [92, 128]]) { P(g, x, y, '#c9c3b0'); P(g, x - 1, y, '#c9c3b0'); P(g, x + 1, y, '#c9c3b0'); P(g, x, y - 1, '#c9c3b0'); P(g, x, y + 1, '#c9c3b0'); }

    const [oc, o] = cv(W, H);
    const sec = T.secondary, secL = lumOf(sec);
    const nick = T.name.split(' ').pop().toUpperCase();
    const wsx = tw(nick, 2) <= 44 ? 2 : 1;
    text(o, nick, 37, 112, OUT, wsx, 2);
    text(o, nick, 36, 111, secL > 0.3 && secL < 0.95 ? sec : '#f08a24', wsx, 2);
    // position diamond
    const dx = 88, dy = 124;
    for (const [rad, col] of [[7, OUT], [6, '#2b59c3']]) {
      for (let yy = -rad; yy <= rad; yy++) { const hw = rad - Math.abs(yy); R(o, dx - hw, dy + yy, hw * 2 + 1, 1, col); }
    }
    textC(o, p.pos.id, dx + 0.5, dy - 2, '#ffffff');
    // headshot frame + brand mark
    R(o, 4, 90, 31, 35, OUT); R(o, 5, 91, 29, 33, '#f7f5ef');
    R(o, 7, 7, 14, 9, OUT); R(o, 8, 8, 12, 7, '#ffffff'); text(o, 'PG', 10, 9, OUT);

    const sc = Scenes.renderGraffiti(p);
    const [c2, g2] = cv(W * 2, H * 2);
    g2.drawImage(c, 0, 0, W * 2, H * 2);
    g2.drawImage(sc.art, PX * 2, PY * 2);
    g2.drawImage(oc, 0, 0, W * 2, H * 2);
    g2.drawImage(sc.head, 12, 184);

    // foil only catches the gold marker ink
    const [mc, mg] = cv(W * 2, H * 2);
    mg.drawImage(sc.gold, PX * 2, PY * 2);
    mg.globalCompositeOperation = 'source-in';
    R(mg, 0, 0, W * 2, H * 2, '#fff');
    return { front: up(c2, 2), mask: up(mc, 2), scene: sc.scene, bg: 'graffiti' };
  }

  const cache = new Map();
  function cardArt(p) {
    if (cache.has(p.seed)) return cache.get(p.seed);
    const pal = PAL[p.rarity];
    if (p.look.vintage) { const v = vintageArt(p, pal); cache.set(p.seed, v); return v; }
    if (p.look.graffiti) { const v = graffitiArt(p); cache.set(p.seed, v); return v; }
    const [c, g] = cv(W, H);
    frame(g, pal, seeded(p.look.grain));
    // portrait window
    R(g, WIN.x - 3, WIN.y - 3, WIN.w + 6, WIN.h + 6, OUT);
    R(g, WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, pal.mid);
    R(g, WIN.x - 2, WIN.y - 2, WIN.w + 4, 1, pal.hi);
    R(g, WIN.x - 2, WIN.y + WIN.h + 1, WIN.w + 4, 1, pal.lo);
    banner(g, pal, p.last);
    textBox(g, p);
    corners(g, pal);

    // compose at 2x: frame pixels doubled, scene painted at native 2x resolution
    const scene = Scenes.render(p, pal);
    const [c2, g2] = cv(W * 2, H * 2);
    g2.drawImage(c, 0, 0, W * 2, H * 2);
    for (const layer of [scene.bg, scene.fig, scene.fx]) g2.drawImage(layer, WIN.x * 2, WIN.y * 2);

    // foil mask: frame + background, not the player or the text box
    const [mc, mg] = cv(W * 2, H * 2);
    R(mg, 0, 0, W * 2, H * 2, '#fff');
    mg.clearRect(18, 172, 156, 74);
    mg.globalCompositeOperation = 'destination-out';
    mg.drawImage(scene.fig, WIN.x * 2, WIN.y * 2);

    const art = { front: up(c2, 2), mask: up(mc, 2), scene: scene.scene, bg: scene.bgType };
    cache.set(p.seed, art);
    return art;
  }

  let backUrl = null;
  function backArt() {
    if (backUrl) return backUrl;
    const pal = PAL.Back;
    const [c, g] = cv(W, H);
    frame(g, pal, seeded(7));
    R(g, 5, 5, W - 10, H - 10, '#2e7d3a');
    for (let y = 5; y < H - 5; y += 20) R(g, 5, y, W - 10, 10, '#286d33');
    for (let y = 15; y < H - 5; y += 20) {
      R(g, 8, y, W - 16, 1, '#e8f4e8');
      for (let x = 14; x < W - 12; x += 8) { P(g, x, y - 3, '#cfe6cf'); P(g, x, y + 3, '#cfe6cf'); }
    }
    R(g, 4, 4, W - 8, 1, OUT); R(g, 4, H - 5, W - 8, 1, OUT); R(g, 4, 4, 1, H - 8, OUT); R(g, W - 5, 4, 1, H - 8, OUT);
    football(g, 48, 66, 24, 14);
    textO(g, 'PIXEL', 48, 24, '#ffd84a', 2);
    textO(g, 'GRIDIRON', 48, 96, '#ffffff', 2);
    corners(g, pal);
    backUrl = up(c);
    return backUrl;
  }

  function packArt() {
    const PW = 80, PH = 112;
    const [c, g] = cv(PW, PH);
    const crimp = (y0, flip) => {
      for (let x = 0; x < PW; x++) {
        const t = Math.floor(x / 3) % 2 ? 0 : 2;
        if (!flip) { R(g, x, t, 1, 11 - t, x % 2 ? '#d6dee6' : '#9aa6b2'); P(g, x, t, OUT); }
        else { R(g, x, y0, 1, 11 - t, x % 2 ? '#d6dee6' : '#9aa6b2'); P(g, x, y0 + 10 - t, OUT); }
      }
    };
    crimp(0, false);
    crimp(PH - 11, true);
    R(g, 0, 10, PW, 1, OUT); R(g, 0, PH - 12, PW, 1, OUT);
    R(g, 0, 11, 1, PH - 23, OUT); R(g, PW - 1, 11, 1, PH - 23, OUT);
    for (let y = 11; y < PH - 12; y++) {
      for (let x = 1; x < PW - 1; x++) {
        const d = x + (PH - y);
        let col = (Math.floor(y / 2) % 2) ? '#1b2a5a' : '#1e2f63';
        if (d >= 58 && d < 72) col = d < 60 || d > 69 ? '#ffd84a' : '#c8202f';
        else if (d >= 78 && d < 84) col = '#c8202f';
        g.fillStyle = col;
        g.fillRect(x, y, 1, 1);
      }
    }
    R(g, 3, 13, PW - 6, 1, '#ffd84a'); R(g, 3, PH - 15, PW - 6, 1, '#ffd84a');
    R(g, 3, 13, 1, PH - 27, '#ffd84a'); R(g, PW - 4, 13, 1, PH - 27, '#ffd84a');
    textO(g, 'PIXEL', 40, 18, '#ffd84a', 2);
    textO(g, 'GRIDIRON', 40, 32, '#ffffff', 2);
    football(g, 40, 61, 20, 11);
    for (const [x, y] of [[12, 50], [66, 46], [16, 76], [64, 74]]) {
      P(g, x, y, '#ffffff'); P(g, x - 1, y, '#fff6b0'); P(g, x + 1, y, '#fff6b0'); P(g, x, y - 1, '#fff6b0'); P(g, x, y + 1, '#fff6b0');
    }
    textO(g, '5 PLAYERS', 40, 79, '#ffffff', 1, 2);
    textO(g, 'KEEP 1', 40, 93, '#ffd84a', 1, 2);
    return { url: up(c), tearFrac: 11 / PH };
  }

  function grassTile() {
    const [c, g] = cv(32, 32);
    R(g, 0, 0, 32, 32, '#2f6b40');
    const tufts = [[3, 4], [19, 2], [11, 13], [26, 15], [5, 23], [20, 26], [14, 29]];
    for (const [x, y] of tufts) {
      P(g, x, y, '#24573a'); P(g, x + 2, y, '#24573a'); P(g, x + 1, y + 1, '#24573a');
      P(g, x + 4, y + 1, '#24573a'); P(g, x + 5, y + 2, '#24573a'); P(g, x + 6, y + 1, '#24573a');
    }
    return up(c);
  }

  return { cardArt, backArt, packArt, grassTile, text, PAL, FONT };
})();
