import './ambient.css';

/**
 * Warm, frame-like winter scenery drawn over the untouched full-bleed video:
 * a soft evergreen garland, string lights, candle jars, little presents,
 * golden bokeh and a slow snowfall.  No text, controls or interactive layers.
 * Append ?plain=1 (or ?cozy=off) to switch the decorations off completely.
 */

const canvas = document.getElementById('cozyCanvas');
const params = new URLSearchParams(window.location.search);
const plain = params.get('plain') === '1' || params.get('cozy') === 'off';
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

if (plain) document.documentElement.classList.add('plain-mode');
else if (canvas) start();

function start() {
  document.documentElement.classList.add('has-cozy');
  const ctx = canvas.getContext('2d');
  const backdrop = document.createElement('canvas');
  const bctx = backdrop.getContext('2d');
  const TAU = Math.PI * 2;
  const SWAGS = 4;
  const GREEN = ['#124334', '#174f3c', '#1d5d46', '#276b51', '#30795c', '#0b372c'];
  let W = 1600;
  let H = 900;
  let s = 1;
  let time = 0;
  let last = performance.now();
  let animated = !reducedMotion;
  let raf = 0;
  let snow = [];
  let bokeh = [];
  let sparks = [];
  let bulbs = [];
  let flames = [];

  // ------------------------------------------------------------------ utils
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a += 0x6d2b79f5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundedRect(c, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function rgba(rgb, alpha) {
    return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
  }

  function starPath(c, cx, cy, outer, inner, points = 4) {
    c.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? outer : inner;
      const a = -Math.PI / 2 + (i * Math.PI) / points;
      if (i === 0) c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.closePath();
  }

  // Kept deliberately shallow so the garland never covers the plushies' hats
  // when they jump.  (The tallest frames reach roughly 8.5% down the screen.)
  const garlandY = (t) => H * (0.01 + Math.pow(Math.sin(Math.PI * ((t * SWAGS) % 1)), 0.92) * 0.026);
  const wireY = (t) => H * (0.016 + Math.pow(Math.sin(Math.PI * ((t * SWAGS) % 1)), 1.12) * 0.037);

  // ----------------------------------------------------------- static scene
  function drawEvergreenBand(c, rnd) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Dense dark base so the wall behind feels softly curtained.
    c.beginPath();
    for (let i = 0; i <= 240; i += 1) {
      const t = i / 240;
      const x = W * t;
      const y = garlandY(t);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.strokeStyle = '#0e3b2f';
    c.lineWidth = 24 * s;
    c.stroke();
    c.strokeStyle = '#18523f';
    c.lineWidth = 12 * s;
    c.stroke();

    // Pine needle fans along the whole swag.
    const steps = Math.round(W / (3.6 * s));
    for (let i = 0; i < steps; i += 1) {
      const t = (i + rnd()) / steps;
      const x = W * t;
      const y = garlandY(t);
      const branches = 2 + ((rnd() * 2) | 0);
      for (let b = 0; b < branches; b += 1) {
        const down = rnd() < 0.57;
        const side = down ? 1 : -1;
        const angle = (down ? Math.PI / 2 : -Math.PI / 2) + (rnd() - 0.5) * 2.15;
        const len = (9 + rnd() * 16) * s;
        const sx = x + (rnd() - 0.5) * 15 * s;
        const sy = y + (rnd() - 0.5) * 11 * s;
        const ex = sx + Math.cos(angle) * len;
        const ey = sy + Math.sin(angle) * len * 0.82 + side * 3.5 * s;
        c.globalAlpha = 0.58 + rnd() * 0.37;
        c.strokeStyle = GREEN[(rnd() * GREEN.length) | 0];
        c.lineWidth = (0.8 + rnd() * 1.35) * s;
        c.beginPath();
        c.moveTo(sx, sy);
        c.quadraticCurveTo(sx + (ex - sx) * 0.45 + (rnd() - 0.5) * 10 * s, sy + (ey - sy) * 0.45, ex, ey);
        c.stroke();
      }
    }
    c.globalAlpha = 1;

    // Soft moss-green highlights.
    for (let i = 0; i < Math.round(W / 22); i += 1) {
      const t = rnd();
      const x = W * t + (rnd() - 0.5) * 12 * s;
      const y = garlandY(t) + (rnd() - 0.52) * 20 * s;
      c.strokeStyle = rnd() < 0.25 ? '#78b993' : '#458e6e';
      c.globalAlpha = 0.24 + rnd() * 0.32;
      c.lineWidth = (0.7 + rnd() * 0.8) * s;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + (rnd() - 0.5) * 10 * s, y + (rnd() - 0.5) * 7 * s, x + (rnd() - 0.5) * 20 * s, y + (rnd() - 0.5) * 14 * s);
      c.stroke();
    }
    c.globalAlpha = 1;

    // Frost dusted over the top of the branches.
    for (let i = 0; i < Math.round(W / 17); i += 1) {
      const t = rnd();
      const x = W * t;
      const y = garlandY(t) - (4 + rnd() * 14) * s;
      c.globalAlpha = 0.14 + rnd() * 0.38;
      c.fillStyle = i % 4 === 0 ? '#fff0d0' : '#f4fcff';
      c.beginPath();
      c.arc(x, y, (0.6 + rnd() * 1.7) * s, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;

    // Clusters of red berries nestling in the swags.
    for (let j = 0; j <= SWAGS; j += 1) {
      const t = Math.min(0.995, Math.max(0.005, j / SWAGS));
      const cx = W * t;
      const cy = garlandY(t) + 9 * s;
      const n = 3 + (j % 2);
      for (let k = 0; k < n; k += 1) {
        const bx = cx + (k - (n - 1) / 2) * 11 * s + (rnd() - 0.5) * 4 * s;
        const by = cy + (k % 2) * 6 * s + rnd() * 3 * s;
        const rad = (5.2 + rnd() * 2.2) * s;
        const grad = c.createRadialGradient(bx - rad * 0.35, by - rad * 0.4, 0.5, bx, by, rad);
        grad.addColorStop(0, '#ffb7aa');
        grad.addColorStop(0.4, '#e74658');
        grad.addColorStop(1, '#8f1830');
        c.fillStyle = grad;
        c.beginPath();
        c.arc(bx, by, rad, 0, TAU);
        c.fill();
      }
    }

    // A few tiny warm seed-pearls of gold for richness.
    for (let i = 0; i < 26; i += 1) {
      const t = rnd();
      const x = W * t;
      const y = garlandY(t) + (rnd() - 0.5) * 27 * s;
      c.globalAlpha = 0.35 + rnd() * 0.45;
      c.fillStyle = '#ffd58c';
      c.beginPath();
      c.arc(x, y, (1 + rnd() * 1.25) * s, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  function drawStringWire(c) {
    c.save();
    c.strokeStyle = 'rgba(233, 197, 134, 0.68)';
    c.lineWidth = Math.max(1, 1.15 * s);
    c.beginPath();
    for (let i = 0; i <= 260; i += 1) {
      const t = i / 260;
      const x = W * t;
      const y = wireY(t);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.restore();
  }

  function drawBough(c, x0, y0, x1, y1, bend, rnd, density = 18) {
    c.save();
    c.lineCap = 'round';
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 - bend;
    const point = (t) => {
      const u = 1 - t;
      return { x: u * u * x0 + 2 * u * t * cx + t * t * x1, y: u * u * y0 + 2 * u * t * cy + t * t * y1 };
    };
    const tangent = (t) => {
      const u = 1 - t;
      return { x: 2 * u * (cx - x0) + 2 * t * (x1 - cx), y: 2 * u * (cy - y0) + 2 * t * (y1 - cy) };
    };
    c.strokeStyle = '#3c2a1c';
    c.lineWidth = 2.1 * s;
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(cx, cy, x1, y1);
    c.stroke();

    for (let i = 0; i < density; i += 1) {
      const t = 0.12 + (i / density) * 0.88;
      const p = point(t);
      const tng = tangent(t);
      const angle = Math.atan2(tng.y, tng.x);
      for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 3; k += 1) {
          const len = (14 + rnd() * 22) * s;
          const aa = angle + side * (0.62 + rnd() * 0.4) + (rnd() - 0.5) * 0.35;
          const ex = p.x + Math.cos(aa) * len;
          const ey = p.y + Math.sin(aa) * len;
          c.globalAlpha = 0.55 + rnd() * 0.35;
          c.strokeStyle = GREEN[(rnd() * GREEN.length) | 0];
          c.lineWidth = (0.75 + rnd() * 1.2) * s;
          c.beginPath();
          c.moveTo(p.x + side * 1.5 * s, p.y);
          c.quadraticCurveTo(p.x + Math.cos(aa) * len * 0.45, p.y + Math.sin(aa) * len * 0.45 + side * 2 * s, ex, ey);
          c.stroke();
        }
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function drawBerryCluster(c, cx, cy, n, rnd, scale = 1) {
    for (let k = 0; k < n; k += 1) {
      const bx = cx + (k - (n - 1) / 2) * 11 * s * scale + (rnd() - 0.5) * 3 * s;
      const by = cy + (k % 2) * 5 * s * scale + (rnd() - 0.5) * 2 * s;
      const rad = (4.8 + rnd() * 2) * s * scale;
      const grad = c.createRadialGradient(bx - rad * 0.35, by - rad * 0.45, 0.4, bx, by, rad);
      grad.addColorStop(0, '#ffbeb2');
      grad.addColorStop(0.38, '#e14459');
      grad.addColorStop(1, '#891729');
      c.fillStyle = grad;
      c.beginPath();
      c.arc(bx, by, rad, 0, TAU);
      c.fill();
    }
  }

  function drawGift(c, x, y, w, h, colors, ribbon, rnd) {
    c.save();
    c.shadowColor = 'rgba(44, 12, 10, 0.37)';
    c.shadowBlur = 17 * s;
    c.shadowOffsetY = 7 * s;
    roundedRect(c, x, y, w, h, 8 * s);
    const grad = c.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(0.55, colors[1]);
    grad.addColorStop(1, colors[2]);
    c.fillStyle = grad;
    c.fill();
    c.restore();

    c.save();
    roundedRect(c, x, y, w, h, 8 * s);
    c.clip();
    // Ribbon strips.
    c.fillStyle = ribbon;
    c.fillRect(x + w * 0.42, y, w * 0.16, h);
    c.fillRect(x, y + h * 0.43, w, h * 0.15);
    // Light on lid and side.
    const lid = c.createLinearGradient(x, y, x, y + h * 0.28);
    lid.addColorStop(0, 'rgba(255,255,255,0.28)');
    lid.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = lid;
    c.fillRect(x, y, w, h * 0.28);
    c.fillStyle = 'rgba(42,7,12,0.15)';
    c.fillRect(x + w * 0.84, y, w * 0.16, h);
    c.strokeStyle = 'rgba(255,246,225,0.33)';
    c.lineWidth = 1.4 * s;
    c.beginPath();
    c.moveTo(x + w * 0.42, y + 1);
    c.lineTo(x + w * 0.42, y + h);
    c.stroke();
    c.restore();

    // A little bow resting on top.
    c.save();
    c.shadowColor = 'rgba(40, 8, 9, 0.24)';
    c.shadowBlur = 7 * s;
    c.shadowOffsetY = 4 * s;
    c.fillStyle = ribbon;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + w * 0.5 + side * w * 0.125, y - h * 0.035, w * 0.15, h * 0.085, side * 0.44, 0, TAU);
      c.fill();
    }
    c.beginPath();
    c.arc(x + w * 0.5, y - h * 0.025, w * 0.052, 0, TAU);
    c.fill();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.32)';
    c.beginPath();
    c.ellipse(x + w * 0.49 - w * 0.125, y - h * 0.07, w * 0.045, h * 0.02, -0.5, 0, TAU);
    c.fill();
    // Gold speckles on ribbon.
    for (let k = 0; k < Math.round(w / 12); k += 1) {
      c.globalAlpha = 0.26 + rnd() * 0.3;
      c.fillStyle = '#fff8d8';
      c.beginPath();
      c.arc(x + w * (0.42 + rnd() * 0.16), y + rnd() * h, (0.7 + rnd()) * s, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawGifts(c, rnd) {
    // Left-bottom evergreen bough and snow glow sit behind the presents.
    let glow = c.createRadialGradient(W - 100 * s, H + 30 * s, 0, W - 100 * s, H + 30 * s, 280 * s);
    glow.addColorStop(0, 'rgba(255,246,226,0.33)');
    glow.addColorStop(0.55, 'rgba(255,238,211,0.11)');
    glow.addColorStop(1, 'rgba(255,238,211,0)');
    c.fillStyle = glow;
    c.fillRect(W - 400 * s, H - 300 * s, 400 * s, 300 * s);

    drawBough(c, W + 28 * s, H - 15 * s, W - 190 * s, H - 104 * s, 45 * s, rnd, 18);
    drawBerryCluster(c, W - 232 * s, H - 82 * s, 3, rnd, 0.85);

    const base = H - 10 * s;
    drawGift(c, W - 181 * s, base - 100 * s, 126 * s, 100 * s, ['#d14662', '#b32140', '#7e142b'], '#ffd78e', rnd);
    drawGift(c, W - 290 * s, base - 70 * s, 100 * s, 70 * s, ['#2d866a', '#17614e', '#0a3e32'], '#f9b5a5', rnd);
    drawGift(c, W - 143 * s, base - 150 * s, 67 * s, 55 * s, ['#ffe5ac', '#e9bd70', '#b58045'], '#bb2b45', rnd);
    // Tiny snow resting on the large present's bow / edge.
    c.fillStyle = 'rgba(255,251,234,0.58)';
    c.beginPath();
    c.ellipse(W - 117 * s, base - 100 * s, 32 * s, 4.2 * s, -0.05, 0, TAU);
    c.fill();
  }

  function drawCandle(c, x, base, w, h) {
    const y = base - h;
    c.save();
    c.shadowColor = 'rgba(46, 17, 10, 0.35)';
    c.shadowBlur = 13 * s;
    c.shadowOffsetY = 5 * s;
    roundedRect(c, x, y, w, h, 6 * s);
    const grad = c.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#d8bf9f');
    grad.addColorStop(0.2, '#fff2d8');
    grad.addColorStop(0.55, '#fff8e8');
    grad.addColorStop(1, '#c6a680');
    c.fillStyle = grad;
    c.fill();
    c.restore();
    // Melted wax cap and drips.
    c.fillStyle = '#fff5dd';
    c.beginPath();
    c.ellipse(x + w / 2, y + 2 * s, w / 2, 6.5 * s, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#f5e3c8';
    roundedRect(c, x - 1.3 * s, y + 2 * s, w * 0.18, h * 0.23, 4 * s);
    c.fill();
    roundedRect(c, x + w * 0.8, y + 2 * s, w * 0.17, h * 0.15, 4 * s);
    c.fill();
    // Faint embossed snowflake on the tall candle.
    if (h > 110 * s) {
      c.save();
      c.globalAlpha = 0.19;
      c.strokeStyle = '#a16a3f';
      c.lineWidth = 1.5 * s;
      const cx = x + w / 2;
      const cy = y + h * 0.56;
      for (let i = 0; i < 6; i += 1) {
        c.save();
        c.translate(cx, cy);
        c.rotate((i * Math.PI) / 3);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -13 * s);
        c.moveTo(0, -8 * s);
        c.lineTo(-4 * s, -12 * s);
        c.moveTo(0, -8 * s);
        c.lineTo(4 * s, -12 * s);
        c.stroke();
        c.restore();
      }
      c.restore();
    }
    // Wick.
    c.strokeStyle = '#654232';
    c.lineWidth = 1.8 * s;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x + w / 2, y);
    c.lineTo(x + w / 2 + 0.8 * s, y - 6 * s);
    c.stroke();
    flames.push({ x: x + w / 2 + 0.8 * s, y: y - 6 * s, size: Math.max(8 * s, w * 0.5), phase: flames.length * 1.7 + 0.5 });
  }

  function drawCandles(c, rnd) {
    const base = H - 16 * s;
    let glow = c.createRadialGradient(88 * s, H + 10 * s, 0, 88 * s, H + 10 * s, 260 * s);
    glow.addColorStop(0, 'rgba(255,199,113,0.5)');
    glow.addColorStop(0.42, 'rgba(255,178,89,0.18)');
    glow.addColorStop(1, 'rgba(255,178,89,0)');
    c.fillStyle = glow;
    c.fillRect(0, H - 280 * s, 360 * s, 280 * s);

    // Small oval wooden tray.
    c.save();
    c.shadowColor = 'rgba(40, 12, 8, 0.38)';
    c.shadowBlur = 14 * s;
    c.shadowOffsetY = 6 * s;
    c.fillStyle = '#9a623c';
    roundedRect(c, 19 * s, H - 20 * s, 158 * s, 12 * s, 6 * s);
    c.fill();
    c.restore();
    c.fillStyle = '#c78d59';
    roundedRect(c, 22 * s, H - 24 * s, 152 * s, 8 * s, 4 * s);
    c.fill();

    drawBough(c, -22 * s, H - 8 * s, 182 * s, H - 100 * s, 38 * s, rnd, 17);
    drawCandle(c, 39 * s, base, 35 * s, 128 * s);
    drawCandle(c, 82 * s, base, 31 * s, 94 * s);
    drawCandle(c, 120 * s, base, 27 * s, 63 * s);
    drawBerryCluster(c, 25 * s, H - 74 * s, 3, rnd, 0.8);
    drawBerryCluster(c, 158 * s, H - 45 * s, 2, rnd, 0.82);
  }

  function drawBackdrop() {
    const c = bctx;
    c.clearRect(0, 0, W, H);
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    const rnd = mulberry32(0xc0ffee);

    // Warm vignette + candlelit edges.
    const v = c.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.33, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
    v.addColorStop(0, 'rgba(30,10,9,0)');
    v.addColorStop(0.64, 'rgba(30,10,9,0.035)');
    v.addColorStop(1, 'rgba(23,7,8,0.38)');
    c.fillStyle = v;
    c.fillRect(0, 0, W, H);

    const topShade = c.createLinearGradient(0, 0, 0, H * 0.16);
    topShade.addColorStop(0, 'rgba(10,28,22,0.27)');
    topShade.addColorStop(1, 'rgba(10,28,22,0)');
    c.fillStyle = topShade;
    c.fillRect(0, 0, W, H * 0.16);

    // Frosty snow softness gathers in the lower corners behind the props.
    for (const side of [0, 1]) {
      const gx = side === 0 ? 50 * s : W - 50 * s;
      const g = c.createRadialGradient(gx, H + 34 * s, 0, gx, H + 34 * s, 290 * s);
      g.addColorStop(0, 'rgba(255,249,235,0.31)');
      g.addColorStop(0.55, 'rgba(255,244,226,0.11)');
      g.addColorStop(1, 'rgba(255,244,226,0)');
      c.fillStyle = g;
      c.fillRect(side === 0 ? 0 : W - 360 * s, H - 270 * s, 360 * s, 270 * s);
    }

    drawEvergreenBand(c, rnd);
    drawStringWire(c);

    // Present box + candle corner clusters.
    drawGifts(c, rnd);
    drawCandles(c, rnd);

    // Soft frosty floor line near the corners.
    for (const side of [0, 1]) {
      const gx = side === 0 ? 0 : W;
      const g = c.createLinearGradient(gx, 0, side === 0 ? 235 * s : W - 235 * s, 0);
      g.addColorStop(0, 'rgba(255,248,234,0.22)');
      g.addColorStop(1, 'rgba(255,248,234,0)');
      c.fillStyle = g;
      c.fillRect(side === 0 ? 0 : W - 240 * s, H - 28 * s, 240 * s, 28 * s);
    }
  }

  // ------------------------------------------------------------- particles
  function rebuild() {
    const rnd = mulberry32(0x5eed123);
    snow = [];
    const count = Math.max(26, Math.round((W / 1920) * 58));
    for (let i = 0; i < count; i += 1) {
      snow.push({
        x: rnd() * W,
        y: rnd() * H,
        r: (1.1 + Math.pow(rnd(), 1.8) * 3.7) * s,
        vy: (12 + rnd() * 23) * s,
        amp: (3 + rnd() * 12) * s,
        sway: 0.35 + rnd() * 0.8,
        phase: rnd() * TAU,
        alpha: 0.28 + rnd() * 0.54,
        star: rnd() > 0.86,
        spin: (rnd() - 0.5) * 1.2,
        wind: (rnd() - 0.5) * 7 * s,
      });
    }

    bokeh = [];
    for (let i = 0; i < 17; i += 1) {
      const zone = rnd();
      const onLeft = zone < 0.43;
      const onRight = zone >= 0.43 && zone < 0.86;
      const x = onLeft ? rnd() * W * 0.22 - 14 * s : onRight ? W - rnd() * W * 0.22 + 14 * s : W * (0.2 + rnd() * 0.6);
      bokeh.push({
        x,
        y: onLeft || onRight ? H * (0.09 + rnd() * 0.8) : H * (0.15 + rnd() * 0.25),
        r: (13 + rnd() * 44) * s,
        alpha: 0.035 + rnd() * 0.07,
        speed: 0.1 + rnd() * 0.24,
        phase: rnd() * TAU,
        drift: (6 + rnd() * 10) * s,
      });
    }

    sparks = [];
    for (let i = 0; i < 26; i += 1) {
      const zone = rnd();
      let x;
      let y;
      if (zone < 0.42) { x = rnd() * W; y = H * (0.045 + rnd() * 0.085); }
      else if (zone < 0.71) { x = rnd() * W * 0.19; y = H * (0.68 + rnd() * 0.25); }
      else { x = W - rnd() * W * 0.19; y = H * (0.67 + rnd() * 0.25); }
      sparks.push({
        x, y,
        r: (1.2 + rnd() * 1.9) * s,
        speed: 0.5 + rnd() * 1.25,
        phase: rnd() * TAU,
        bob: (3 + rnd() * 6) * s,
        warm: rnd() < 0.65,
      });
    }

    bulbs = [];
    const brnd = mulberry32(0xbeef77);
    for (let i = 0; i < 16; i += 1) {
      bulbs.push({
        t: (i + 0.5) / 16,
        phase: brnd() * TAU,
        speed: 0.8 + brnd() * 1.55,
        palette: i % 5 === 1 ? 1 : i % 5 === 3 ? 2 : 0,
        droop: (2 + brnd() * 2.5) * s,
        r: (4.3 + brnd() * 1.3) * s,
      });
    }
    flames = [];
  }

  function layout() {
    const cssW = Math.max(320, window.innerWidth);
    const cssH = Math.max(240, window.innerHeight);
    const targetW = Math.min(1920, Math.max(640, Math.round(cssW * Math.min(window.devicePixelRatio || 1, 2))));
    const targetH = Math.round(targetW * (cssH / cssW));
    canvas.width = backdrop.width = targetW;
    canvas.height = backdrop.height = targetH;
    W = targetW;
    H = targetH;
    s = Math.min(W / 1600, H / 900);
    smallScreen = W < 900;
    rebuild();
    drawBackdrop();
  }

  let smallScreen = false;

  // ------------------------------------------------------------- animation
  function drawBokeh(c) {
    for (const b of bokeh) {
      const x = b.x + Math.sin(time * b.speed + b.phase) * b.drift;
      const y = b.y + Math.cos(time * b.speed * 0.8 + b.phase * 1.4) * b.drift * 0.6;
      const pulse = 0.82 + 0.18 * Math.sin(time * b.speed * 1.7 + b.phase);
      const g = c.createRadialGradient(x, y, 0, x, y, b.r);
      g.addColorStop(0, `rgba(255,224,163,${(b.alpha * pulse).toFixed(3)})`);
      g.addColorStop(0.58, `rgba(255,196,111,${(b.alpha * 0.55 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,186,95,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, b.r, 0, TAU);
      c.fill();
    }
  }

  function drawBulbs(c) {
    const palettes = [
      { light: '#fff8d1', mid: '#ffd486', glow: [255, 191, 103] },
      { light: '#fff3df', mid: '#ffb777', glow: [255, 157, 90] },
      { light: '#ffe3ce', mid: '#ff9d9e', glow: [255, 136, 137] },
    ];
    for (const b of bulbs) {
      const x = b.t * W;
      const y = wireY(b.t) + b.droop;
      const twinkle = 0.72 + 0.28 * Math.sin(time * b.speed + b.phase);
      const p = palettes[b.palette];
      const haloR = b.r * 5.6;
      const halo = c.createRadialGradient(x, y, 0, x, y, haloR);
      halo.addColorStop(0, rgba(p.glow, 0.38 * twinkle));
      halo.addColorStop(0.35, rgba(p.glow, 0.17 * twinkle));
      halo.addColorStop(1, rgba(p.glow, 0));
      c.fillStyle = halo;
      c.beginPath();
      c.arc(x, y, haloR, 0, TAU);
      c.fill();

      // Tiny holder cap.
      c.fillStyle = 'rgba(77, 49, 30, 0.8)';
      c.fillRect(x - b.r * 0.33, y - b.r * 0.98, b.r * 0.66, b.r * 0.45);
      const orb = c.createRadialGradient(x - b.r * 0.28, y - b.r * 0.32, 0.4, x, y, b.r * 1.25);
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.28, p.light);
      orb.addColorStop(0.68, p.mid);
      orb.addColorStop(1, rgba(p.glow, 0.88));
      c.fillStyle = orb;
      c.save();
      c.shadowColor = rgba(p.glow, 0.85 * twinkle);
      c.shadowBlur = 13 * s;
      c.beginPath();
      c.ellipse(x, y + b.r * 0.24, b.r, b.r * 1.14, 0, 0, TAU);
      c.fill();
      c.restore();
      // Highlight glint.
      c.fillStyle = 'rgba(255,255,250,0.86)';
      c.beginPath();
      c.arc(x - b.r * 0.3, y + b.r * 0.18, b.r * 0.22, 0, TAU);
      c.fill();
    }
  }

  function drawFlames(c) {
    for (const f of flames) {
      const sway = Math.sin(time * 6.2 + f.phase) * f.size * 0.09;
      const lift = Math.sin(time * 8.3 + f.phase * 1.9) * f.size * 0.07;
      const cx = f.x + sway;
      const cy = f.y - f.size * 0.44 + lift;
      const haloR = f.size * 4.6;
      const halo = c.createRadialGradient(cx, cy, 0, cx, cy, haloR);
      halo.addColorStop(0, 'rgba(255,207,126,0.36)');
      halo.addColorStop(0.3, 'rgba(255,175,91,0.16)');
      halo.addColorStop(1, 'rgba(255,153,69,0)');
      c.fillStyle = halo;
      c.beginPath();
      c.arc(cx, cy, haloR, 0, TAU);
      c.fill();
      // Outer orange flame.
      c.save();
      c.translate(cx, cy);
      const sw = 1 + Math.sin(time * 7.1 + f.phase) * 0.05;
      c.scale(sw, 1);
      const outer = c.createLinearGradient(0, f.size * 0.7, 0, -f.size * 1.2);
      outer.addColorStop(0, 'rgba(255,171,83,0.95)');
      outer.addColorStop(0.55, 'rgba(255,210,116,0.98)');
      outer.addColorStop(1, 'rgba(255,244,196,0.35)');
      c.fillStyle = outer;
      c.beginPath();
      c.moveTo(0, f.size * 0.68);
      c.bezierCurveTo(-f.size * 0.72, f.size * 0.56, -f.size * 0.72, -f.size * 0.12, 0, -f.size * 1.05);
      c.bezierCurveTo(f.size * 0.17, -f.size * 0.5, f.size * 0.74, -f.size * 0.15, f.size * 0.62, f.size * 0.28);
      c.bezierCurveTo(f.size * 0.55, f.size * 0.57, f.size * 0.25, f.size * 0.73, 0, f.size * 0.68);
      c.fill();
      // Pale inner flame.
      c.fillStyle = 'rgba(255,249,222,0.88)';
      c.beginPath();
      c.moveTo(0, f.size * 0.52);
      c.bezierCurveTo(-f.size * 0.3, f.size * 0.42, -f.size * 0.24, f.size * 0.04, 0, -f.size * 0.37);
      c.bezierCurveTo(f.size * 0.34, f.size * 0.06, f.size * 0.24, f.size * 0.5, 0, f.size * 0.52);
      c.fill();
      c.restore();
    }
  }

  function updateAndDrawSnow(c, dt) {
    for (const f of snow) {
      f.x += (Math.sin(time * f.sway + f.phase) * f.amp + f.wind) * dt;
      f.y += f.vy * dt;
      if (f.y > H + 20 * s || f.x < -40 * s || f.x > W + 40 * s) {
        f.y = -15 * s;
        f.x = ((f.x % W) + W) % W;
        if (!Number.isFinite(f.x)) f.x = 0;
      }
      c.save();
      c.globalAlpha = f.alpha;
      c.translate(f.x, f.y);
      if (f.star) {
        c.rotate(time * f.spin + f.phase);
        c.strokeStyle = '#fffdf5';
        c.shadowColor = 'rgba(255,223,170,0.85)';
        c.shadowBlur = f.r * 2.1;
        c.lineWidth = Math.max(0.9, f.r * 0.32);
        c.lineCap = 'round';
        for (let i = 0; i < 3; i += 1) {
          c.rotate(Math.PI / 3);
          c.beginPath();
          c.moveTo(-f.r * 1.3, 0);
          c.lineTo(f.r * 1.3, 0);
          c.stroke();
        }
      } else {
        c.fillStyle = 'rgba(255,253,244,0.97)';
        c.shadowColor = 'rgba(255,229,184,0.8)';
        c.shadowBlur = f.r * 2.3;
        c.beginPath();
        c.arc(0, 0, f.r, 0, TAU);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.85)';
        c.beginPath();
        c.arc(-f.r * 0.2, -f.r * 0.25, f.r * 0.42, 0, TAU);
        c.fill();
      }
      c.restore();
    }
  }

  function drawSparks(c) {
    for (const q of sparks) {
      const y = q.y + Math.sin(time * q.speed + q.phase) * q.bob;
      const a = 0.18 + 0.64 * Math.pow(Math.max(0, Math.sin(time * q.speed + q.phase)), 2);
      c.save();
      c.translate(q.x, y);
      c.globalAlpha = a;
      if (q.warm) {
        c.fillStyle = '#ffe2a1';
        c.shadowColor = 'rgba(255,199,108,0.9)';
      } else {
        c.fillStyle = '#fff7e7';
        c.shadowColor = 'rgba(219,244,255,0.8)';
      }
      c.shadowBlur = q.r * 5;
      starPath(c, 0, 0, q.r * 2.4, q.r * 0.38, 4);
      c.fill();
      c.restore();
    }
  }

  function render(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (animated) time += dt;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(backdrop, 0, 0);
    drawBokeh(ctx);
    drawBulbs(ctx);
    drawFlames(ctx);
    if (animated) updateAndDrawSnow(ctx, dt);
    else drawFrozenSnow(ctx);
    drawSparks(ctx);
  }

  function drawFrozenSnow(c) {
    for (const f of snow) {
      c.globalAlpha = f.alpha * 0.9;
      c.fillStyle = '#fffdf5';
      c.beginPath();
      c.arc(f.x, f.y, f.r * (f.star ? 0.65 : 0.88), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function frame(now) {
    render(now);
    if (animated) raf = requestAnimationFrame(frame);
  }

  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      layout();
      render(performance.now());
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && animated && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });

  layout();
  if (animated) raf = requestAnimationFrame(frame);
  else render(performance.now());
}
