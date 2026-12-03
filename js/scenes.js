// Hi-bit card scenes: painted with canvas vectors (gradients, shapes), then
// pixelated: palette quantize + ordered dither, hard alpha, rim light, selective outline.
const Scenes = (() => {
  const VW = 136, VH = 108;
  const TAU = Math.PI * 2;

  // ---------- colour utils ----------
  const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const shade = (hex, f) => rgbHex(hexRgb(hex).map((v) => (f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  const rgba = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const lum = (hex) => { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  const ramp = (hex, steps = [-0.72, -0.5, -0.3, -0.12, 0.1, 0.32, 0.58]) => steps.map((f) => shade(hex, f));

  function cv(w = VW, h = VH) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return [c, c.getContext('2d')];
  }
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

  // ---------- pixelation ----------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function quantize(c, palette, spread, alphaCut) {
    const g = c.getContext('2d');
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data, w = c.width;
    const pal = palette.map(hexRgb);
    const cache = new Map();
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      if (alphaCut != null) {
        if (d[i + 3] < alphaCut) { d[i + 3] = 0; continue; }
      }
      d[i + 3] = 255;
      const x = px % w, y = (px / w) | 0;
      const t = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * spread;
      const r = Math.max(0, Math.min(255, d[i] + t));
      const gg = Math.max(0, Math.min(255, d[i + 1] + t));
      const b = Math.max(0, Math.min(255, d[i + 2] + t));
      const key = ((r >> 3) << 10) | ((gg >> 3) << 5) | (b >> 3);
      let k = cache.get(key);
      if (k === undefined) {
        let best = 1e9;
        for (let j = 0; j < pal.length; j++) {
          const dr = r - pal[j][0], dg = gg - pal[j][1], db = b - pal[j][2];
          const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (dist < best) { best = dist; k = j; }
        }
        cache.set(key, k);
      }
      d[i] = pal[k][0]; d[i + 1] = pal[k][1]; d[i + 2] = pal[k][2];
    }
    g.putImageData(img, 0, 0);
  }

  // rim light on edges facing the light, then a 1px outline tinted from the neighbour colour
  function finishFigure(c, rimHex, lightX, strength = 1) {
    const g = c.getContext('2d');
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data, w = c.width, h = c.height;
    const src = new Uint8ClampedArray(d);
    const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
    const rim = hexRgb(rimHex);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (src[i + 3]) {
          const up = !op(x, y - 1), side = !op(x + lightX, y);
          if (up || side) {
            const a = (up && side ? 0.7 : 0.5) * strength;
            for (let k = 0; k < 3; k++) d[i + k] = src[i + k] * (1 - a) + rim[k] * a;
          }
        } else {
          let n = -1;
          if (op(x, y + 1)) n = ((y + 1) * w + x) * 4;
          else if (op(x, y - 1)) n = ((y - 1) * w + x) * 4;
          else if (op(x - 1, y)) n = (y * w + x - 1) * 4;
          else if (op(x + 1, y)) n = (y * w + x + 1) * 4;
          if (n >= 0) {
            d[i] = src[n] * 0.28; d[i + 1] = src[n + 1] * 0.26; d[i + 2] = src[n + 2] * 0.3; d[i + 3] = 255;
          }
        }
      }
    }
    g.putImageData(img, 0, 0);
  }

  // ---------- painting primitives ----------
  function limb(g, a, b, r1, r2, col) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
    const R = Math.max(r1, r2), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const gr = g.createLinearGradient(mx + nx * R, my + ny * R, mx - nx * R, my - ny * R);
    gr.addColorStop(0, shade(col, 0.4));
    gr.addColorStop(0.35, col);
    gr.addColorStop(1, shade(col, -0.5));
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(a[0] + nx * r1, a[1] + ny * r1);
    g.lineTo(b[0] + nx * r2, b[1] + ny * r2);
    g.lineTo(b[0] - nx * r2, b[1] - ny * r2);
    g.lineTo(a[0] - nx * r1, a[1] - ny * r1);
    g.closePath();
    g.fill();
    g.beginPath(); g.arc(a[0], a[1], r1, 0, TAU); g.fill();
    g.beginPath(); g.arc(b[0], b[1], r2, 0, TAU); g.fill();
  }
  function ell(g, x, y, rx, ry, fill, rot = 0) {
    g.fillStyle = fill;
    g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill();
  }
  function radial(g, x, y, r, col, hx = -0.35, hy = -0.4) {
    const gr = g.createRadialGradient(x + r * hx, y + r * hy, r * 0.1, x, y, r * 1.05);
    gr.addColorStop(0, shade(col, 0.55));
    gr.addColorStop(0.45, col);
    gr.addColorStop(1, shade(col, -0.55));
    return gr;
  }
  function line(g, a, b, w, col) {
    g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  }
  function ball(g, x, y, ang, len = 6) {
    g.save();
    g.translate(x, y); g.rotate(ang);
    const gr = g.createRadialGradient(-len * 0.3, -len * 0.35, 0.5, 0, 0, len);
    gr.addColorStop(0, '#c97a45'); gr.addColorStop(0.5, '#8a4520'); gr.addColorStop(1, '#4a200c');
    ell(g, 0, 0, len, len * 0.58, gr);
    line(g, [-len * 0.4, -len * 0.18], [len * 0.4, -len * 0.18], 0.9, '#f4f0e8');
    for (let i = -1; i <= 1; i++) line(g, [i * len * 0.22, -len * 0.33], [i * len * 0.22, -len * 0.04], 0.7, '#f4f0e8');
    g.restore();
  }

  // ---------- figure (side / action view) ----------
  function makeKit(p) {
    const T = p.team, L = p.look;
    const pants = lum(T.secondary) > 0.55 ? T.secondary : '#e6e2d6';
    return {
      jersey: T.primary,
      second: T.secondary,
      pants,
      pantStripe: pants === T.secondary ? T.primary : T.secondary,
      sock: T.primary,
      helmet: T.helmet,
      hstripe: T.secondary === T.helmet ? T.primary : T.secondary,
      mask: L.mask,
      glove: lum(T.secondary) > 0.5 ? T.secondary : '#efefef',
      skin: L.skin[0],
      skinD: L.skin[1],
      arm: L.sleeve ? '#1d1f26' : L.skin[0],
      visor: L.visor,
      eyeBlack: L.eyeBlack,
      angry: L.angry,
      number: String(p.number),
    };
  }

  function figPalette(k) {
    const cols = [k.jersey, k.second, k.pants, k.helmet, k.hstripe, k.mask, k.glove, k.skin, k.arm, '#8a4520', '#2a2a30', '#f4f0e8'];
    if (k.visor) cols.push(k.visor[0], k.visor[1]);
    return [...new Set(cols)].flatMap((c) => ramp(c));
  }

  function leg(g, hip, kn, ft, k, far, dir) {
    const dk = far ? -0.22 : 0;
    const s = [ft[0] - kn[0], ft[1] - kn[1]], sl = Math.hypot(s[0], s[1]) || 1;
    let f = [-s[1] / sl, s[0] / sl];
    if (f[0] * dir < 0 || (f[0] === 0 && dir < 0)) f = [-f[0], -f[1]];
    limb(g, kn, ft, 4.3, 3.3, shade(k.sock, dk));
    const cx = ft[0] + f[0] * 2.6 + (s[0] / sl) * 1.2, cy = ft[1] + f[1] * 2.6 + (s[1] / sl) * 1.2;
    const cg = g.createLinearGradient(cx, cy - 3, cx, cy + 3);
    cg.addColorStop(0, '#55565e'); cg.addColorStop(1, '#141418');
    ell(g, cx, cy, 5, 2.5, cg, Math.atan2(f[1], f[0]));
    line(g, [cx - f[0] * 2, cy - f[1] * 2 - 0.5], [cx + f[0] * 1.5, cy + f[1] * 1.5 - 0.5], 0.9, far ? '#9a9aa2' : '#e8e8ee');
    const kneeOut = lerp(hip, kn, 1.14);
    limb(g, hip, kneeOut, 6.4, 4.9, shade(k.pants, dk));
    line(g, lerp(hip, kn, 0.1), lerp(hip, kn, 1.05), 1.4, shade(k.pantStripe, dk));
  }

  function arm(g, sh, el, hd, k, far) {
    const dk = far ? -0.22 : 0;
    limb(g, el, hd, 3.3, 2.7, shade(k.arm, dk));
    limb(g, sh, el, 4.6, 3.7, shade(k.jersey, dk));
    const m = lerp(sh, el, 0.62), dx = el[0] - sh[0], dy = el[1] - sh[1], L = Math.hypot(dx, dy) || 1;
    const n = [-dy / L * 3.6, dx / L * 3.6];
    line(g, [m[0] + n[0], m[1] + n[1]], [m[0] - n[0], m[1] - n[1]], 1.6, shade(k.second, dk));
    ell(g, hd[0], hd[1], 3.2, 3.2, radial(g, hd[0], hd[1], 3.2, shade(k.glove, dk)));
  }

  function torso(g, neck, hip, k) {
    const s = [hip[0] - neck[0], hip[1] - neck[1]], sl = Math.hypot(s[0], s[1]);
    const top = [neck[0] + (s[0] / sl) * 2, neck[1] + (s[1] / sl) * 2];
    limb(g, top, hip, 9.8, 8, k.jersey);
    limb(g, lerp(neck, hip, 0.74), hip, 8.2, 7.6, k.pants);
  }

  function pads(g, neck, hip, k) {
    const c = lerp(neck, hip, 0.17);
    const ang = Math.atan2(hip[1] - neck[1], hip[0] - neck[0]) + Math.PI / 2;
    ell(g, c[0], c[1], 12, 7.6, radial(g, c[0], c[1], 12, k.jersey), ang);
  }

  function helmet(g, c, tilt, k, dir, empty = false) {
    g.save();
    g.translate(c[0], c[1]);
    g.rotate(tilt);
    g.scale(dir, 1);
    // face behind the opening
    const fg = g.createLinearGradient(2, 0, 9, 6);
    fg.addColorStop(0, empty ? '#2a2a2e' : k.skin); fg.addColorStop(1, empty ? '#0e0e10' : k.skinD);
    ell(g, 5.2, 3.4, 4.4, 4.8, fg);
    // shell
    g.fillStyle = radial(g, 0, -0.5, 9.2, k.helmet);
    g.beginPath(); g.arc(0, -0.5, 9.2, Math.PI * 0.42, Math.PI * 2.05); g.lineTo(1.5, 3); g.closePath(); g.fill();
    g.strokeStyle = k.hstripe; g.lineWidth = 2.4;
    g.beginPath(); g.arc(0, -0.5, 7.6, Math.PI * 1.02, Math.PI * 1.86); g.stroke();
    ell(g, -2.6, 1.2, 1.8, 1.8, shade(k.helmet, -0.6));
    ell(g, -2.6, 1.2, 0.8, 0.8, shade(k.helmet, 0.5));
    ell(g, -4.6, -5, 2, 1.2, 'rgba(255,255,255,0.55)', -0.5);
    // eyes / visor
    if (!empty) ell(g, 6.8, 1.6, 0.9, 0.9, '#20140e');
    if (k.eyeBlack && !empty) { g.fillStyle = '#0d0d0d'; g.fillRect(5.6, 2.8, 2.6, 0.9); }
    if (k.visor && !empty) {
      const vg = g.createLinearGradient(4, 0, 9, 3);
      vg.addColorStop(0, k.visor[0]); vg.addColorStop(1, k.visor[1]);
      g.fillStyle = vg; g.fillRect(3.6, -0.4, 6, 3.2);
    }
    // facemask
    const m = k.mask;
    line(g, [3.2, 2.6], [10.6, 2.4], 1.1, m);
    line(g, [3.4, 5.6], [10.2, 6], 1.1, m);
    line(g, [10.6, 0], [10.2, 7.2], 1.1, m);
    line(g, [8.6, -1.6], [10.6, 0], 1.1, m);
    line(g, [2.6, -0.5], [3.4, 6.2], 1.1, m);
    line(g, [2.2, 4.5], [6, 8.8], 0.9, '#eeeeee');
    g.restore();
  }

  // Poses face right; x is mirrored for dir = -1.
  const POSES = {
    throw: {
      zoom: 1.18, head: [70, 22], neck: [68, 32], hip: [64, 62], tilt: -0.05,
      fSh: [70, 36], fEl: [80, 42], fHd: [90, 38],
      nSh: [65, 35], nEl: [52, 32], nHd: [50, 19],
      fKn: [56, 80], fFt: [46, 96], nKn: [76, 78], nFt: [86, 96],
      ball: [49, 12, -1.1], shadow: [66, 99, 30],
    },
    sprint: {
      zoom: 1.15, head: [84, 24], neck: [79, 33], hip: [63, 58], tilt: 0.15,
      fSh: [80, 36], fEl: [92, 42], fHd: [96, 30],
      nSh: [77, 37], nEl: [70, 50], nHd: [80, 50],
      fKn: [50, 74], fFt: [36, 86], nKn: [80, 66], nFt: [74, 84],
      ball: [84, 47, -0.35], shadow: [62, 100, 28], fx: 'speed',
    },
    dive: {
      zoom: 1.0, head: [98, 42], neck: [89, 46], hip: [58, 58], tilt: -0.25,
      fSh: [90, 45], fEl: [102, 37], fHd: [112, 30],
      nSh: [88, 48], nEl: [101, 42], nHd: [113, 36],
      fKn: [40, 66], fFt: [22, 74], nKn: [39, 58], nFt: [20, 52],
      ball: [119, 32, -0.3], shadow: [70, 102, 36], fx: 'speed',
    },
    stance: {
      zoom: 1.12, head: [88, 56], neck: [78, 58], hip: [48, 58], tilt: 0.1,
      fSh: [76, 59], fEl: [68, 70], fHd: [64, 76],
      nSh: [77, 61], nEl: [80, 77], nHd: [82, 93],
      fKn: [38, 72], fFt: [30, 92], nKn: [64, 70], nFt: [58, 92],
      shadow: [62, 96, 36],
    },
    tackle: {
      zoom: 1.02, head: [98, 46], neck: [89, 49], hip: [58, 54], tilt: 0.2,
      fSh: [90, 48], fEl: [100, 38], fHd: [110, 31],
      nSh: [89, 52], nEl: [101, 60], nHd: [112, 54],
      fKn: [40, 60], fFt: [22, 70], nKn: [56, 74], nFt: [42, 92],
      shadow: [66, 99, 36], fx: 'speed',
    },
    kick: {
      zoom: 1.12, head: [55, 21], neck: [57, 31], hip: [60, 58], tilt: -0.2,
      fSh: [61, 33], fEl: [72, 38], fHd: [82, 44],
      nSh: [58, 33], nEl: [46, 40], nHd: [36, 36],
      fKn: [58, 78], fFt: [57, 96], nKn: [76, 46], nFt: [92, 30],
      flyBall: [118, 14, -0.6], trail: [96, 28], shadow: [60, 99, 18],
    },
    leap: {
      zoom: 1.12, head: [70, 26], neck: [68, 35], hip: [66, 62], tilt: -0.1,
      fSh: [67, 37], fEl: [70, 22], fHd: [73, 9],
      nSh: [70, 38], nEl: [76, 24], nHd: [79, 10],
      fKn: [58, 80], fFt: [47, 95], nKn: [76, 78], nFt: [70, 94],
      ball: [77, 6, -0.2], shadow: [66, 104, 18],
    },
  };

  function figure(g, P, k, dir) {
    const z = P.zoom || 1, gy = P.shadow ? P.shadow[1] : VH;
    g.save();
    g.translate(VW / 2, gy); g.scale(z, z); g.translate(-VW / 2, -gy);
    const m = (pt) => (pt ? [dir > 0 ? pt[0] : VW - pt[0], pt[1]] : null);
    const J = {};
    for (const key of ['head', 'neck', 'hip', 'fSh', 'fEl', 'fHd', 'nSh', 'nEl', 'nHd', 'fKn', 'fFt', 'nKn', 'nFt']) J[key] = m(P[key]);
    const ang = (a) => (dir > 0 ? a : Math.PI - a);
    leg(g, J.hip, J.fKn, J.fFt, k, true, dir);
    arm(g, J.fSh, J.fEl, J.fHd, k, true);
    limb(g, J.neck, lerp(J.neck, J.head, 0.6), 3.8, 3.4, k.skinD);
    torso(g, J.neck, J.hip, k);
    leg(g, J.hip, J.nKn, J.nFt, k, false, dir);
    pads(g, J.neck, J.hip, k);
    helmet(g, J.head, P.tilt * dir, k, dir);
    if (P.ball) { const b = m(P.ball); ball(g, b[0], b[1], ang(P.ball[2]), 6.5); }
    arm(g, J.nSh, J.nEl, J.nHd, k, false);
    if (P.flyBall) {
      const b = m(P.flyBall);
      ball(g, b[0], b[1], ang(P.flyBall[2]), 5.5);
    }
    g.restore();
  }

  // ---------- close-up portrait (3/4 view) ----------
  function bust(g, k, dir) {
    g.save();
    if (dir < 0) { g.translate(VW, 0); g.scale(-1, 1); }
    // shoulders
    g.fillStyle = radial(g, 66, 100, 62, k.jersey, -0.4, -0.6);
    g.beginPath(); g.ellipse(66, 100, 62, 26, 0, 0, TAU); g.fill();
    g.fillRect(14, 100, 104, 8);
    g.strokeStyle = k.second; g.lineWidth = 4;
    g.beginPath(); g.ellipse(66, 100, 55, 21, 0, Math.PI * 1.06, Math.PI * 1.2); g.stroke();
    g.beginPath(); g.ellipse(66, 100, 55, 21, 0, Math.PI * 1.8, Math.PI * 1.94); g.stroke();
    // neck + collar
    const ng = g.createLinearGradient(60, 72, 86, 90);
    ng.addColorStop(0, k.skin); ng.addColorStop(1, shade(k.skinD, -0.3));
    ell(g, 73, 82, 13, 12, ng);
    g.strokeStyle = shade(k.second, -0.1); g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(62, 85); g.lineTo(72, 92); g.lineTo(84, 85); g.stroke();
    // helmet shell + jaw
    const sh = radial(g, 64, 44, 31, k.helmet, -0.45, -0.55);
    ell(g, 64, 44, 30, 30, sh);
    ell(g, 58, 62, 16, 16, sh);
    g.save();
    g.beginPath(); g.arc(64, 44, 30, 0, TAU); g.clip();
    g.strokeStyle = k.hstripe; g.lineWidth = 6; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(34, 34); g.quadraticCurveTo(56, 4, 92, 24); g.stroke();
    g.restore();
    ell(g, 44, 44, 7, 7, radial(g, 44, 44, 7, k.hstripe));
    ell(g, 44, 44, 3, 3, shade(k.hstripe, -0.35));
    ell(g, 52, 58, 3.6, 3.6, shade(k.helmet, -0.65));
    ell(g, 52, 58, 1.5, 1.5, shade(k.helmet, 0.4));
    ell(g, 48, 24, 7, 3.5, 'rgba(255,255,255,0.6)', -0.6);
    // face
    g.save();
    g.beginPath(); g.rect(0, 42, VW, VH); g.clip();
    const fg = g.createLinearGradient(66, 46, 96, 70);
    fg.addColorStop(0, shade(k.skin, 0.12)); fg.addColorStop(0.55, k.skin); fg.addColorStop(1, shade(k.skinD, -0.25));
    ell(g, 80, 58, 15, 19, fg);
    g.restore();
    line(g, [64, 42], [96, 42], 2, shade(k.helmet, -0.4));
    ell(g, 80, 45, 14, 2.4, rgba(shade(k.skinD, -0.5), 0.5));
    // eyes, brows, nose, mouth
    const pupil = '#24150e';
    for (const [ex, ey] of [[73, 51], [87, 50]]) {
      ell(g, ex, ey, 3, 1.8, '#efe8df');
      ell(g, ex + 1, ey, 1.5, 1.5, pupil);
      ell(g, ex + 1.5, ey - 0.6, 0.5, 0.5, '#ffffff');
    }
    const brow = shade(k.skinD, -0.55);
    if (k.angry) { line(g, [69, 46], [76, 48.5], 1.6, brow); line(g, [84, 47.5], [91, 45.5], 1.6, brow); }
    else { line(g, [69, 47], [76, 47], 1.4, brow); line(g, [84, 46.5], [91, 46.5], 1.4, brow); }
    if (k.eyeBlack) { g.fillStyle = '#0d0d0d'; g.fillRect(70, 54, 7, 1.6); g.fillRect(84, 53.5, 7, 1.6); }
    line(g, [82, 52], [84, 60], 1.3, shade(k.skinD, -0.15));
    line(g, [80, 61], [85, 61], 1.2, shade(k.skinD, -0.35));
    line(g, [77, 66.5], [86, 66], 1.4, shade(k.skinD, -0.45));
    if (k.visor) {
      const vg = g.createLinearGradient(66, 45, 96, 56);
      vg.addColorStop(0, k.visor[0]); vg.addColorStop(0.7, shade(k.visor[0], 0.15)); vg.addColorStop(1, k.visor[1]);
      g.fillStyle = vg;
      g.beginPath(); g.moveTo(65, 45); g.lineTo(97, 44); g.lineTo(96, 56); g.lineTo(66, 57); g.closePath(); g.fill();
      line(g, [69, 47], [80, 46.5], 1.2, rgba(k.visor[1], 0.9));
    }
    // facemask
    const shadowM = 'rgba(0,0,0,0.35)';
    const bars = (col, o) => {
      g.strokeStyle = col; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(64, 60 + o); g.quadraticCurveTo(82, 65 + o, 98, 58 + o); g.stroke();
      g.beginPath(); g.moveTo(66, 70 + o); g.quadraticCurveTo(82, 75 + o, 96, 68 + o); g.stroke();
      g.beginPath(); g.moveTo(81, 58 + o); g.lineTo(81, 75 + o); g.stroke();
      g.beginPath(); g.moveTo(91, 56 + o); g.lineTo(90, 71 + o); g.stroke();
      g.beginPath(); g.moveTo(63, 50 + o); g.lineTo(65, 72 + o); g.stroke();
    };
    bars(shadowM, 1.5);
    bars(k.mask, 0);
    ell(g, 84, 78, 6, 3.2, '#f2f2f2');
    g.restore();
  }

  // ---------- backgrounds ----------
  function bgRays(g, pal) {
    const cx = VW / 2, cy = 50, n = 18;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? pal.bgA : pal.bgB;
      g.beginPath(); g.moveTo(cx, cy);
      g.arc(cx, cy, 200, (i / n) * TAU, ((i + 1) / n) * TAU);
      g.closePath(); g.fill();
    }
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 70);
    glow.addColorStop(0, 'rgba(255,255,255,0.4)'); glow.addColorStop(0.5, 'rgba(255,255,255,0.05)'); glow.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.fillStyle = glow; g.fillRect(0, 0, VW, VH);
    return { keys: [pal.bgA, pal.bgB, '#ffffff', '#000000'], light: [cx, 0] };
  }

  const BG = {
    night: { sky: ['#060a1c', '#1b2650'], stands: '#121729', field: ['#2c6e36', '#173f20'], light: [16, 6] },
    day: { sky: ['#4d9fe0', '#cbe8ff'], stands: '#535c70', field: ['#4f9a48', '#2b6a2e'], light: [124, 2] },
    snow: { sky: ['#3a4252', '#8a93a3'], stands: '#2a303c', field: ['#8aa592', '#4c6a55'], light: [20, 6] },
  };

  function bgStadium(g, type, k, R) {
    const B = BG[type];
    const horizon = 58;
    let gr = g.createLinearGradient(0, 0, 0, 30);
    gr.addColorStop(0, B.sky[0]); gr.addColorStop(1, B.sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, VW, horizon);
    // stands, painted at half res then upscaled smooth = depth-of-field blur
    const [sc, sg] = cv(68, 22);
    sg.fillStyle = B.stands; sg.fillRect(0, 0, 68, 22);
    const crowd = [k.jersey, k.second, '#f2f2f2', '#d9b38c', '#8c5a3c', '#c0392b', '#3a6fd8', shade(B.stands, 0.25)];
    for (let i = 0; i < 520; i++) {
      sg.fillStyle = rgba(crowd[Math.floor(R() * crowd.length)], 0.55 + R() * 0.4);
      sg.fillRect(Math.floor(R() * 68), 2 + Math.floor(R() * 19), 1, 1);
    }
    for (let y = 5; y < 22; y += 5) { sg.fillStyle = 'rgba(0,0,0,0.35)'; sg.fillRect(0, y, 68, 1); }
    g.imageSmoothingEnabled = true;
    g.drawImage(sc, 0, 16, VW, 40);
    g.fillStyle = shade(B.stands, -0.6); g.fillRect(0, 13, VW, 4);
    // camera flashes
    for (let i = 0; i < 10; i++) ell(g, R() * VW, 20 + R() * 32, 1 + R(), 1 + R(), 'rgba(255,255,240,0.85)');
    // ad board
    gr = g.createLinearGradient(0, 53, 0, 59);
    gr.addColorStop(0, shade(k.jersey, 0.2)); gr.addColorStop(1, shade(k.jersey, -0.4));
    g.fillStyle = gr; g.fillRect(0, 53, VW, 6);
    for (let x = 6; x < VW; x += 22) { g.fillStyle = rgba(k.second, 0.8); g.fillRect(x, 55, 10, 2); }
    // field
    gr = g.createLinearGradient(0, horizon, 0, VH);
    gr.addColorStop(0, B.field[0]); gr.addColorStop(1, B.field[1]);
    g.fillStyle = gr; g.fillRect(0, horizon, VW, VH - horizon);
    for (let i = 0; i < 8; i += 2) {
      const y0 = horizon + 50 * Math.pow(i / 8, 1.6), y1 = horizon + 50 * Math.pow((i + 1) / 8, 1.6);
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, y0, VW, y1 - y0);
    }
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    for (let i = -7; i <= 7; i++) {
      g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(VW / 2 + i * 13, horizon); g.lineTo(VW / 2 + i * 34, VH); g.stroke();
    }
    if (type === 'night') {
      for (const lx of [16, VW - 16]) {
        const lg = g.createRadialGradient(lx, 6, 0, lx, 6, 46);
        lg.addColorStop(0, 'rgba(255,250,220,0.9)'); lg.addColorStop(0.25, 'rgba(255,250,220,0.25)'); lg.addColorStop(1, 'rgba(255,250,220,0)');
        g.fillStyle = lg; g.fillRect(0, 0, VW, VH);
        g.fillStyle = '#fffbe6'; g.fillRect(lx - 7, 3, 14, 5);
        g.fillStyle = 'rgba(0,0,0,0.4)'; for (let x = lx - 6; x < lx + 7; x += 3) g.fillRect(x, 3, 1, 5);
      }
      const fl = g.createRadialGradient(VW / 2, 84, 0, VW / 2, 84, 70);
      fl.addColorStop(0, 'rgba(255,255,230,0.18)'); fl.addColorStop(1, 'rgba(0,0,0,0.25)');
      g.fillStyle = fl; g.fillRect(0, horizon, VW, VH);
    } else if (type === 'day') {
      const sg2 = g.createRadialGradient(124, 2, 0, 124, 2, 50);
      sg2.addColorStop(0, 'rgba(255,250,215,0.95)'); sg2.addColorStop(0.3, 'rgba(255,245,200,0.3)'); sg2.addColorStop(1, 'rgba(255,245,200,0)');
      g.fillStyle = sg2; g.fillRect(0, 0, VW, VH);
    } else {
      for (let i = 0; i < 60; i++) ell(g, R() * VW, horizon + R() * 50, 3 + R() * 9, 1 + R() * 2.5, 'rgba(236,242,248,0.65)');
      for (let i = 0; i < 140; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(R() * VW, R() * VH, 1, 1); }
    }
    return { keys: [...B.sky, B.stands, ...B.field, k.jersey, k.second, '#ffffff', '#d9b38c', '#c0392b', '#3a6fd8', '#fff4c8'], light: B.light };
  }

  // ---------- scene selection ----------
  const POS_SCENES = {
    QB: ['throw', 'throw', 'sprint'], RB: ['sprint', 'sprint', 'dive'], WR: ['sprint', 'dive', 'leap'],
    TE: ['sprint', 'dive'], OL: ['stance'], DL: ['stance', 'tackle'], LB: ['tackle', 'tackle', 'stance'],
    CB: ['leap', 'dive', 'sprint'], S: ['tackle', 'leap', 'dive'], K: ['kick'],
  };
  function pickScene(p) {
    const r = p.look.sceneRoll ?? 0;
    if (r < 0.25) return 'portrait';
    const list = POS_SCENES[p.pos.id] || ['sprint'];
    return list[Math.min(list.length - 1, Math.floor(((r - 0.25) / 0.75) * list.length))];
  }
  function pickBg(p, scene) {
    const r = p.look.bgRoll ?? 0;
    if (scene === 'portrait') return r < 0.5 ? 'rays' : r < 0.8 ? 'night' : 'day';
    if (p.rarity === 'Legendary' && r < 0.4) return 'rays';
    return r < 0.45 ? 'night' : r < 0.85 ? 'day' : 'snow';
  }

  function sparkle(g, x, y, c) {
    g.fillStyle = c;
    g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5);
    g.fillStyle = '#ffffff'; g.fillRect(x, y, 1, 1);
  }

  function render(p, pal) {
    const R = rng((p.look.grain ^ 0x9e3779b9) >>> 0);
    const scene = pickScene(p), bgType = pickBg(p, scene);
    const dir = p.look.flip ? -1 : 1;
    const k = makeKit(p);
    const P = POSES[scene];
    const rim = p.rarityRank >= 2 ? pal.hi === '#ffffff' ? '#ffe9a8' : pal.hi
      : bgType === 'night' ? '#cfe4ff' : bgType === 'day' ? '#fff3c8' : bgType === 'snow' ? '#eef4ff' : pal.bannerHi;

    // figure layer
    const [fc, fg] = cv();
    if (scene === 'portrait') bust(fg, k, dir); else figure(fg, P, k, dir);
    quantize(fc, figPalette(k), 12, 110);
    finishFigure(fc, rim, -dir);

    // background layer
    const [bc, bg] = cv();
    const info = bgType === 'rays' ? bgRays(bg, pal) : bgStadium(bg, bgType, k, R);
    if (P && P.shadow) {
      const [sx, sy, sr] = P.shadow, z = P.zoom || 1;
      const zx = VW / 2 + ((dir > 0 ? sx : VW - sx) - VW / 2) * z;
      ell(bg, zx, sy, sr * z, sr * z * 0.16, 'rgba(0,0,0,0.38)');
    }
    if (p.rarityRank >= 2) {
      const [lx, ly] = info.light;
      const fl = bg.createRadialGradient(lx, ly, 0, lx, ly, 34);
      fl.addColorStop(0, rgba(rim, 0.8)); fl.addColorStop(1, rgba(rim, 0));
      bg.fillStyle = fl; bg.fillRect(0, 0, VW, VH);
      for (const [t, r] of [[0.45, 5], [0.7, 3], [1.1, 7]]) {
        ell(bg, lx + (VW / 2 - lx) * t, ly + (VH / 2 - ly) * t, r, r, rgba(rim, 0.18));
      }
    }
    if (P && P.fx === 'speed') {
      bg.globalAlpha = 0.24; bg.drawImage(fc, -dir * 9, 0);
      bg.globalAlpha = 0.1; bg.drawImage(fc, -dir * 18, 0);
      bg.globalAlpha = 1;
      for (let i = 0; i < 9; i++) {
        const y = 20 + R() * 70, len = 10 + R() * 26;
        const x = dir > 0 ? 4 + R() * 40 : VW - 4 - R() * 40 - len;
        bg.fillStyle = 'rgba(255,255,255,0.45)'; bg.fillRect(x, y, len, 1);
      }
    }
    if (P && P.trail) {
      const a = P.trail, b = P.flyBall;
      for (let i = 1; i < 7; i++) {
        const t = i / 7, z = P.zoom || 1, gy = P.shadow[1];
        const x0 = a[0] + (b[0] - a[0]) * t, y0 = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 6;
        const x = VW / 2 + ((dir > 0 ? x0 : VW - x0) - VW / 2) * z, y = gy + (y0 - gy) * z;
        ell(bg, x, y, 1.2 + t * 1.5, 1.2 + t * 1.5, `rgba(255,255,255,${0.15 + t * 0.35})`);
      }
    }
    const bgPal = [...new Set(info.keys)].flatMap((c) => ramp(c)).concat(ramp(k.jersey), ramp(rim));
    quantize(bc, bgPal, 22, null);

    // foreground fx (not quantized)
    const [xc, xg] = cv();
    if (bgType === 'snow') {
      for (let i = 0; i < 26; i++) { xg.fillStyle = '#ffffff'; const s = R() < 0.3 ? 2 : 1; xg.fillRect(Math.floor(R() * VW), Math.floor(R() * VH), s, s); }
    }
    if (p.rarity === 'Legendary') {
      for (let i = 0; i < 6; i++) sparkle(xg, 4 + Math.floor(R() * (VW - 8)), 4 + Math.floor(R() * (VH - 8)), rim);
    }
    return { bg: bc, fig: fc, fx: xc, scene, bgType };
  }


  // ---------- vintage card: candid sideline photo, early-90s print look ----------
  const VTW = 164, VTH = 208;

  // washed-out print: lower saturation, warm cast, lifted blacks
  const gradeRgb = (r, g, b) => {
    const l = 0.3 * r + 0.59 * g + 0.11 * b;
    r = l + (r - l) * 0.78; g = l + (g - l) * 0.78; b = l + (b - l) * 0.78;
    return [r * 0.88 + 30, g * 0.88 + 24, b * 0.86 + 16];
  };
  const gradeHex = (hex) => rgbHex(gradeRgb(...hexRgb(hex)));
  function printGrade(c) {
    const g = c.getContext('2d');
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const [r, gg, b] = gradeRgb(d[i], d[i + 1], d[i + 2]);
      d[i] = r; d[i + 1] = gg; d[i + 2] = b;
    }
    g.putImageData(img, 0, 0);
  }

  function hairCap(g, hair, style) {
    g.save();
    g.beginPath(); g.ellipse(86, 92, 26.5, 32.5, 0, 0, TAU); g.clip();
    const hg = g.createRadialGradient(98, 62, 2, 84, 76, 34);
    hg.addColorStop(0, shade(hair, style === 'buzz' ? 0.3 : 0.4)); hg.addColorStop(0.5, hair); hg.addColorStop(1, shade(hair, -0.5));
    g.fillStyle = hg;
    g.beginPath();
    g.moveTo(56, 100); g.lineTo(58, 76);
    g.quadraticCurveTo(70, 62, 92, 66);
    g.quadraticCurveTo(106, 68, 112, 80);
    g.lineTo(112, 50); g.lineTo(56, 50); g.closePath();
    g.globalAlpha = style === 'buzz' ? 0.78 : 1;
    g.fill();
    g.globalAlpha = 1;
    ell(g, 64, 88, 6, 11, hg); // sideburn / temple
    if (style === 'braids') {
      for (let i = 0; i < 6; i++) {
        g.strokeStyle = shade(hair, -0.55); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(108 - i * 3, 68 + i * 1.5); g.quadraticCurveTo(84 - i * 2, 56 + i * 4, 60, 76 + i * 3); g.stroke();
      }
    }
    g.restore();
    if (style === 'short' || style === 'locs') ell(g, 84, 63, 25, 8, radial(g, 84, 63, 25, hair, 0.4, -0.8));
    if (style === 'curls') {
      for (let a = 190; a <= 350; a += 13) {
        const t = (a * Math.PI) / 180, x = 85 + 26 * Math.cos(t), y = 88 + 31 * Math.sin(t);
        ell(g, x, y, 5.5, 5.5, radial(g, x, y, 5.5, hair, 0.3, -0.5));
      }
    }
  }

  function candid(g, k, dir, L) {
    const W = VTW, H = VTH;
    g.save();
    if (dir < 0) { g.translate(W, 0); g.scale(-1, 1); }
    g.translate(82, 208); g.scale(1.16, 1.16); g.translate(-82, -218);
    const hair = L.hairColor || '#1a120c', style = L.hair || 'short';
    // locs hang behind the head
    if (style === 'locs') {
      for (let i = 0; i < 8; i++) {
        limb(g, [60 + i * 3.5, 70 + (i % 2) * 2], [50 + i * 4, 128 + (i % 3) * 7], 3.2, 2.6, shade(hair, (i % 2) * 0.12));
      }
    }
    // shoulder pads + jersey (light from the front-right)
    g.fillStyle = radial(g, 82, 178, 74, k.jersey, 0.35, -0.6);
    g.beginPath(); g.ellipse(82, 178, 76, 36, 0, 0, TAU); g.fill();
    g.fillRect(6, 178, 152, 70);
    g.strokeStyle = k.second; g.lineWidth = 6;
    g.beginPath(); g.ellipse(82, 178, 68, 29, 0, Math.PI * 1.04, Math.PI * 1.17); g.stroke();
    g.beginPath(); g.ellipse(82, 178, 68, 29, 0, Math.PI * 1.83, Math.PI * 1.96); g.stroke();
    // neck, jaw shadow, collar
    const ng = g.createLinearGradient(104, 120, 66, 150);
    ng.addColorStop(0, k.skin); ng.addColorStop(1, shade(k.skinD, -0.35));
    ell(g, 86, 136, 18, 24, ng);
    ell(g, 90, 124, 17, 6, rgba(shade(k.skinD, -0.6), 0.45));
    g.strokeStyle = k.second; g.lineWidth = 7; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(64, 148); g.lineTo(87, 166); g.lineTo(110, 148); g.stroke();
    // ear on the far side
    ell(g, 61, 96, 5.5, 9, k.skinD);
    ell(g, 62, 97, 2.4, 5, shade(k.skinD, -0.35));
    // head
    const fg = g.createLinearGradient(110, 74, 60, 118);
    fg.addColorStop(0, shade(k.skin, 0.16)); fg.addColorStop(0.5, k.skin); fg.addColorStop(1, shade(k.skinD, -0.2));
    ell(g, 86, 92, 25, 31, fg);
    ell(g, 90, 108, 19, 16, fg);
    ell(g, 70, 104, 7, 13, rgba(shade(k.skinD, -0.3), 0.45));
    hairCap(g, hair, style);
    // brows
    const brow = shade(hair, -0.2);
    line(g, [72, 83.5], [83, 82], 2.6, brow);
    line(g, [93, 82], [105, 83], 2.6, brow);
    // eyes, glancing off to the side
    for (const [ex, ey, rx] of [[78, 90, 3.6], [99, 89, 4.3]]) {
      ell(g, ex, ey, rx, 2.3, '#ece3d6');
      ell(g, ex + 1.3, ey, 2.1, 2.1, '#2a180e');
      ell(g, ex + 1.8, ey - 0.7, 0.7, 0.7, '#ffffff');
      line(g, [ex - rx - 0.5, ey - 1.6], [ex + rx + 0.5, ey - 2], 1.4, shade(k.skinD, -0.6));
    }
    if (k.eyeBlack) { g.fillStyle = '#111111'; g.fillRect(73, 95, 9, 2.6); g.fillRect(95, 94, 10, 2.6); }
    // nose
    line(g, [93, 88], [97, 101], 1.8, rgba(shade(k.skinD, -0.2), 0.7));
    ell(g, 97, 103, 4, 3, shade(k.skin, 0.12));
    ell(g, 95, 105, 1.6, 1, shade(k.skinD, -0.55));
    ell(g, 97, 107.5, 4, 1, rgba(shade(k.skinD, -0.4), 0.6));
    // mouth
    line(g, [86, 114], [101, 113.5], 1.8, shade(k.skinD, -0.5));
    ell(g, 94, 117, 6, 2, shade(k.skin, -0.12));
    ell(g, 95, 116.6, 2.5, 0.7, shade(k.skin, 0.2));
    // far forearm + glove, behind the helmet
    limb(g, [14, 236], [62, 180], 11, 9, k.arm);
    ell(g, 64, 178, 8, 7, radial(g, 64, 178, 8, k.glove));
    // helmet held at the chest by the facemask
    g.save(); g.translate(74, 178); g.scale(3, 3);
    helmet(g, [0, 0], -0.2, k, 1, true);
    g.restore();
    // near forearm, wristband, glove gripping the mask
    limb(g, [156, 236], [110, 186], 12, 10, k.arm);
    limb(g, [124, 193], [114, 188], 10.8, 10.4, shade(k.jersey, -0.1));
    ell(g, 104, 182, 9, 8, radial(g, 104, 182, 9, k.glove));
    for (let i = 0; i < 3; i++) line(g, [98, 176 + i * 4], [108, 178 + i * 4], 1, shade(k.glove, -0.35));
    g.restore();
  }

  function bgSideline(g, k, R) {
    const W = VTW, H = VTH;
    const [sc, sg] = cv(41, 34);
    sg.fillStyle = '#5c6372'; sg.fillRect(0, 0, 41, 34);
    const shirts = [k.jersey, k.second, '#f2f2f2', '#c0392b', '#3a6fd8', '#e8c84a', '#2b2b2b', '#8a5a3c'];
    const skins = ['#f2c9a0', '#c68a5a', '#8a5532', '#e0ac7e'];
    for (let y = 1; y < 34; y += 3) {
      for (let x = (y % 2); x < 41; x += 2) {
        if (R() < 0.15) continue;
        sg.fillStyle = skins[Math.floor(R() * skins.length)]; sg.fillRect(x, y, 1, 1);
        sg.fillStyle = shirts[Math.floor(R() * shirts.length)]; sg.fillRect(x, y + 1, 1, 2);
      }
    }
    g.imageSmoothingEnabled = true;
    g.drawImage(sc, 0, 0, W, 132);
    const haze = g.createLinearGradient(0, 0, 0, 132);
    haze.addColorStop(0, 'rgba(255,255,255,0.18)'); haze.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = haze; g.fillRect(0, 0, W, 132);
    // padded sideline wall
    const wg = g.createLinearGradient(0, 122, 0, 156);
    wg.addColorStop(0, shade(k.jersey, 0.3)); wg.addColorStop(0.2, k.jersey); wg.addColorStop(1, shade(k.jersey, -0.45));
    g.fillStyle = wg; g.fillRect(0, 122, W, 34);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = 18; x < W; x += 34) g.fillRect(x, 124, 2, 32);
    // turf
    const tg = g.createLinearGradient(0, 156, 0, H);
    tg.addColorStop(0, '#5e9a4e'); tg.addColorStop(1, '#2f6a30');
    g.fillStyle = tg; g.fillRect(0, 156, W, H - 156);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, 170, W, 3);
    return [...shirts, ...skins, '#5c6372', k.jersey, '#5e9a4e', '#2f6a30', '#ffffff'];
  }

  function renderVintage(p) {
    const R = rng((p.look.grain ^ 0x51ed270b) >>> 0);
    const dir = p.look.flip ? -1 : 1;
    const k = makeKit(p);
    const [fc, fg] = cv(VTW, VTH);
    candid(fg, k, dir, p.look);
    printGrade(fc);
    const fpal = [...figPalette(k), ...ramp(p.look.hairColor || '#1a120c'), ...ramp('#ece3d6')].map(gradeHex);
    quantize(fc, fpal, 10, 110);
    finishFigure(fc, gradeHex('#fff1d2'), dir, 0.45);
    const [bc, bg] = cv(VTW, VTH);
    const keys = bgSideline(bg, k, R);
    printGrade(bc);
    quantize(bc, [...new Set(keys)].flatMap((c) => ramp(c)).map(gradeHex), 18, null);
    return { bg: bc, fig: fc, scene: 'candid', bgType: 'sideline' };
  }

  // ---------- graffiti card: sticker cut-out over gold paint-marker doodles ----------
  const GW = 172, GH = 198;
  const GOLD = '#e3b53c', GOLD_D = '#9c6f12', GOLD_H = '#fff1a8', INK = '#141414';

  // single-stroke marker letters traced from the 3x5 bitmap font, with hand jitter
  function markerText(items, str, ox, oy, cell, rot, R, w, step) {
    const c = Math.cos(rot), s = Math.sin(rot);
    [...str].forEach((ch, n) => {
      const gl = PixelArt.FONT[ch];
      if (!gl) return;
      const on = (i, j) => i >= 0 && i < 3 && j >= 0 && j < 5 && gl[j * 3 + i] === '1';
      const pts = {};
      const P = (i, j) => {
        const key = i + ',' + j;
        if (!pts[key]) {
          const lx = (i - 1) * cell + (R() - 0.5) * cell * 0.22 + n * step;
          const ly = (j - 2) * cell + (R() - 0.5) * cell * 0.22;
          pts[key] = [ox + lx * c - ly * s, oy + lx * s + ly * c];
        }
        return pts[key];
      };
      const segs = [];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) {
        if (!on(i, j)) continue;
        if (on(i + 1, j)) segs.push([P(i, j), P(i + 1, j)]);
        if (on(i, j + 1)) segs.push([P(i, j), P(i, j + 1)]);
        if (on(i + 1, j + 1) && !on(i + 1, j) && !on(i, j + 1)) segs.push([P(i, j), P(i + 1, j + 1)]);
        if (on(i - 1, j + 1) && !on(i - 1, j) && !on(i, j + 1)) segs.push([P(i, j), P(i - 1, j + 1)]);
        let alone = true;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if ((di || dj) && on(i + di, j + dj)) alone = false;
        if (alone) { const p = P(i, j); segs.push([p, [p[0] + 0.01, p[1]]]); }
      }
      items.push({ w, draw: (g) => { g.beginPath(); for (const [a, b] of segs) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } } });
    });
  }
  const pathItem = (w, fn) => ({ w, draw: (g) => { g.beginPath(); fn(g); } });
  function xMark(x, y, r, w) {
    return pathItem(w, (g) => { g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); });
  }
  function arrow(x0, y0, x1, y1, bend, w) {
    const cx = (x0 + x1) / 2 - (y1 - y0) * bend, cy = (y0 + y1) / 2 + (x1 - x0) * bend;
    const a = Math.atan2(y1 - cy, x1 - cx), h = 7;
    return pathItem(w, (g) => {
      g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1);
      g.moveTo(x1 - h * Math.cos(a - 0.55), y1 - h * Math.sin(a - 0.55)); g.lineTo(x1, y1);
      g.lineTo(x1 - h * Math.cos(a + 0.55), y1 - h * Math.sin(a + 0.55));
    });
  }
  function paintGold(g, items, dots) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [dx, dy, col, wm] of [[1.5, 1.5, GOLD_D, 1], [0, 0, GOLD, 1], [-0.8, -0.8, GOLD_H, 0.34]]) {
      for (const it of items) {
        g.save(); g.translate(dx, dy); g.strokeStyle = col; g.lineWidth = it.w * wm; it.draw(g); g.stroke(); g.restore();
      }
      for (const [x, y, r] of dots) ell(g, x + dx, y + dy, wm < 1 ? r * 0.35 : r, wm < 1 ? r * 0.35 : r, col);
    }
  }
  function paintInk(g, items) {
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = INK;
    for (const it of items) { g.lineWidth = it.w; it.draw(g); g.stroke(); }
  }

  // white sticker border + thin light-blue edge around the figure
  function sticker(c, r = 3) {
    const w = c.width, h = c.height;
    const src = c.getContext('2d').getImageData(0, 0, w, h).data;
    const [o, og] = cv(w, h);
    const img = og.createImageData(w, h), d = img.data;
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
    const near = (x, y, rad) => {
      for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy <= rad * rad + 1 && solid(x + dx, y + dy)) return true;
      }
      return false;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (solid(x, y)) continue;
      if (near(x, y, r)) { d[i] = 246; d[i + 1] = 246; d[i + 2] = 240; d[i + 3] = 255; }
      else if (near(x, y, r + 1)) { d[i] = 150; d[i + 1] = 206; d[i + 2] = 236; d[i + 3] = 255; }
    }
    og.putImageData(img, 0, 0);
    og.drawImage(c, 0, 0);
    return o;
  }
  function bbox(c) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function nickname(p) {
    const L = p.last.toUpperCase(), F = p.first.toUpperCase();
    if (L.length <= 5) return L;
    if (F.length <= 5) return F;
    return L.slice(0, 4) + 'Y';
  }

  function renderGraffiti(p) {
    const R = rng((p.look.grain ^ 0x2f6b40aa) >>> 0);
    const k = makeKit(p);
    const dir = R() < 0.5 ? -1 : 1;
    const back = (x) => (dir > 0 ? x : GW - x);       // side behind the player
    const front = (x) => (dir > 0 ? GW - x : x);

    // cut-out action figure
    let scene = pickScene(p);
    if (scene === 'portrait') scene = POS_SCENES[p.pos.id][0];
    const [tc, tg] = cv(224, 200);
    tg.translate(10, 22); tg.scale(1.5, 1.5);
    figure(tg, POSES[scene], k, dir);
    quantize(tc, figPalette(k), 12, 110);
    finishFigure(tc, '#fff6dc', -dir, 0.55);
    const st = sticker(tc, 3);
    const bb = bbox(st);

    // panel background: team colour with a little paper grain
    const [ac, ag] = cv(GW, GH);
    ag.fillStyle = k.jersey; ag.fillRect(0, 0, GW, GH);
    for (let i = 0; i < 700; i++) {
      ag.fillStyle = R() < 0.5 ? rgba(shade(k.jersey, -0.25), 0.6) : rgba(shade(k.jersey, 0.18), 0.6);
      ag.fillRect(Math.floor(R() * GW), Math.floor(R() * GH), 1, 1);
    }

    // doodles
    const gold = [], ink = [], dots = [];
    const nick = nickname(p);
    const step = Math.min(36, 176 / nick.length);
    [...nick].forEach((ch, i) => {
      markerText(gold, ch, back(20 + (i % 2) * 14 + (R() - 0.5) * 6), 22 + i * step + (R() - 0.5) * 4, 7.5, (R() - 0.5) * 0.36, R, 4.6, 0);
    });
    const city = p.team.name.split(' ')[0].slice(0, 3).toUpperCase();
    [...city].forEach((ch, i) => {
      markerText(gold, ch, front(30 + i * 19), 22 + i * 9 + (R() - 0.5) * 4, 6, -0.15 + (R() - 0.5) * 0.3, R, 4.2, 0);
    });
    for (let i = 0; i < 3; i++) {
      const x0 = 50 + R() * 80, y0 = 50 + R() * 90, a = R() * Math.PI * 2, L = 22 + R() * 18;
      (i < 2 ? gold : ink).push(arrow(x0, y0, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L, (R() - 0.5) * 0.6, i < 2 ? 3.4 : 2.4));
    }
    for (let i = 0; i < 6; i++) {
      const x = 48 + R() * 118, y = 8 + R() * 150;
      (i < 4 ? ink : gold).push(xMark(x, y, 4 + R() * 3, i < 4 ? 2.4 : 3.2));
    }
    for (let i = 0; i < 11; i++) dots.push([8 + R() * (GW - 16), 8 + R() * (GH - 30), 2 + R() * 3]);
    for (let i = 0; i < 2; i++) {
      const x = 50 + R() * 110, y = 20 + R() * 130, r = 5 + R() * 4;
      gold.push(pathItem(2.6, (g) => g.arc(x, y, r, 0, TAU)));
    }
    // X-eyed smiley + crown on the open side
    const sx = front(32), sy = 150;
    gold.push(pathItem(4, (g) => g.arc(sx, sy, 19, 0, TAU)));
    gold.push(xMark(sx - 7, sy - 5, 3.2, 3));
    gold.push(xMark(sx + 7, sy - 5, 3.2, 3));
    gold.push(pathItem(3.4, (g) => g.arc(sx, sy + 2, 10, 0.25, Math.PI - 0.25)));
    const cx0 = front(40), cy0 = 92;
    gold.push(pathItem(3.4, (g) => {
      g.moveTo(cx0 - 14, cy0 + 8); g.lineTo(cx0 - 14, cy0 - 6); g.lineTo(cx0 - 6, cy0 + 1); g.lineTo(cx0, cy0 - 10);
      g.lineTo(cx0 + 6, cy0 + 1); g.lineTo(cx0 + 14, cy0 - 6); g.lineTo(cx0 + 14, cy0 + 8); g.closePath();
    }));

    const [gc, gg] = cv(GW, GH);
    paintGold(gg, gold, dots);
    quantize(gc, [GOLD_D, shade(GOLD, -0.2), GOLD, shade(GOLD, 0.3), GOLD_H], 0, 110);
    const [ic, ig] = cv(GW, GH);
    paintInk(ig, ink);
    quantize(ic, [INK], 0, 110);

    ag.drawImage(gc, 0, 0);
    ag.drawImage(ic, 0, 0);
    // place the sticker: centred, standing on the bottom of the panel
    const px = Math.round((GW - bb.w) / 2 - bb.x), py = Math.round(GH - 6 - (bb.y + bb.h));
    const shadowC = (() => { const [c2, g2] = cv(st.width, st.height); g2.drawImage(st, 0, 0); g2.globalCompositeOperation = 'source-in'; g2.fillStyle = 'rgba(0,0,0,0.35)'; g2.fillRect(0, 0, st.width, st.height); return c2; })();
    ag.drawImage(shadowC, px + 3, py + 3);
    ag.drawImage(st, px, py);
    // a couple of ink marks scribbled over the top
    const [oc, og] = cv(GW, GH);
    paintInk(og, [xMark(back(70) , 60 + R() * 40, 4, 2.4), arrow(front(64), 120, front(80), 104, 0.3, 2.2)]);
    quantize(oc, [INK], 0, 110);
    ag.drawImage(oc, 0, 0);

    // headshot: helmet-off face from the vintage candid, cropped tight
    const [hc, hg] = cv(54, 62);
    const hb = hg.createRadialGradient(27, 24, 4, 27, 30, 44);
    hb.addColorStop(0, shade(k.jersey, 0.35)); hb.addColorStop(1, shade(k.jersey, -0.35));
    hg.fillStyle = hb; hg.fillRect(0, 0, 54, 62);
    hg.save(); hg.translate(-12, -3.8); hg.scale(0.45, 0.45);
    candid(hg, k, 1, p.look);
    hg.restore();
    quantize(hc, [...figPalette(k), ...ramp(p.look.hairColor || '#1a120c'), ...ramp('#ece3d6')], 8, null);

    return { art: ac, gold: gc, head: hc, scene };
  }

  return { render, renderVintage, renderGraffiti, GW, GH, W: VW, H: VH, VTW, VTH };
})();
