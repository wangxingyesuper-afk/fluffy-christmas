/**
 * FluffyStage — tracks the two dancing plushies in the uploaded clip and
 * paints fluffy winter knitwear on top of them in real time.  The original
 * video remains underneath (and carries the untouched original soundtrack).
 */

export const SOURCE_W = 1550;
export const SOURCE_H = 872;
export const PAINT_W = 640;
export const PAINT_H = 360;
const TRACK_W = 310;
const TRACK_H = 174;
const SX = PAINT_W / TRACK_W;
const SY = PAINT_H / TRACK_H;

export const OUTFITS = [
  {
    id: 'berry',
    name: '莓果松针',
    note: '红莓毛衣 × 松针绿围巾',
    left: { knit: 'berry', hat: '#c92b46', hatDark: '#8e1930', scarf: '#0f604d', scarfStripe: '#fff0d7', pom: '#fff5e4', emblem: '#fff0d7' },
    right: { knit: 'pine', hat: '#105e4d', hatDark: '#073d32', scarf: '#c92b46', scarfStripe: '#fff0d7', pom: '#fff5e4', emblem: '#ffe8b7' },
  },
  {
    id: 'candy',
    name: '奶油糖果',
    note: '松针绿毛衣 × 玫瑰糖霜围巾',
    left: { knit: 'pine', hat: '#0f604d', hatDark: '#073d32', scarf: '#c92b46', scarfStripe: '#fff0d7', pom: '#fff5e4', emblem: '#ffe8b7' },
    right: { knit: 'rose', hat: '#de6276', hatDark: '#9c334f', scarf: '#0f604d', scarfStripe: '#fff0d7', pom: '#fff7e9', emblem: '#fff0d6' },
  },
];

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const rgba = (hex, alpha) => `rgba(${rgb(hex).join(',')},${alpha})`;

function mixHex(a, b, t) {
  const ca = rgb(a);
  const cb = rgb(b);
  return `rgb(${ca.map((value, i) => Math.round(value + (cb[i] - value) * t)).join(',')})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function isDollPixel(r, g, b) {
  // The plushies are warm yellow / orange / dusty rose, so red is the
  // dominant channel for every pixel we care about.  Avoid the general HSV
  // colour conversion here: this runs on every pixel of every video frame.
  if (r < g || r < b) return false;
  const d = r - (g < b ? g : b);
  if (d < 24 || r < 138) return false;
  const h = ((g - b) / d) * 60;
  const s = d / r;
  if (h >= 24 && h <= 48 && s > 0.45) return true; // golden plush fur & orange shorts
  if (h >= 6 && h <= 27 && s > 0.115 && r > 160) return true; // dusty rose romper
  return false;
}

/**
 * Build a clean binary silhouette from the warm yellows and rosy pinks of the
 * two plushies, then keep the two biggest connected components.  The mask is
 * deliberately not dilated: the cream ruffles still connect head and body
 * through the arms, and dilation would merge the two friends when they hold
 * hands during the dance.
 */
function detectDolls(data, width, height) {
  const count = width * height;
  const mask = new Uint8Array(count);
  const labels = new Int32Array(count);
  const queue = new Int32Array(count);
  for (let i = 0, p = 0; i < count; i += 1, p += 4) {
    if (isDollPixel(data[p], data[p + 1], data[p + 2])) mask[i] = 1;
  }
  const components = [];
  let labelCount = 0;
  for (let start = 0; start < count; start += 1) {
    if (!mask[start] || labels[start]) continue;
    labelCount += 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = labelCount;
    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let x0 = width;
    let y0 = height;
    let x1 = 0;
    let y1 = 0;
    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;
      area += 1;
      sumX += x;
      sumY += y;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && mask[idx - 1] && !labels[idx - 1]) { labels[idx - 1] = labelCount; queue[tail++] = idx - 1; }
      if (x < width - 1 && mask[idx + 1] && !labels[idx + 1]) { labels[idx + 1] = labelCount; queue[tail++] = idx + 1; }
      if (y > 0 && mask[idx - width] && !labels[idx - width]) { labels[idx - width] = labelCount; queue[tail++] = idx - width; }
      if (y < height - 1 && mask[idx + width] && !labels[idx + width]) { labels[idx + width] = labelCount; queue[tail++] = idx + width; }
    }
    if (area > 1200) components.push({ area, cx: sumX / area, cy: sumY / area, label: labelCount, x0, y0, x1, y1 });
  }
  if (components.length < 2) return [];
  components.sort((a, b) => b.area - a.area);
  const found = components.slice(0, 2).sort((a, b) => a.cx - b.cx);
  // Head extents make hat placement stable even when arms are flung wide.
  for (const b of found) {
    const h = b.y1 - b.y0;
    let hxin = width;
    let hxax = 0;
    let hsum = 0;
    let hn = 0;
    const rowStart = Math.ceil(b.y0 + h * 0.2);
    const rowEnd = Math.floor(b.y0 + h * 0.38);
    for (let y = rowStart; y <= rowEnd; y += 1) {
      for (let x = Math.max(0, b.x0 - 2); x <= Math.min(width - 1, b.x1 + 2); x += 1) {
        const idx = y * width + x;
        if (mask[idx] && labels[idx] === b.label) {
          if (x < hxin) hxin = x;
          if (x > hxax) hxax = x;
          hsum += x;
          hn += 1;
        }
      }
    }
    b.headMinX = hn ? hxin : b.x0;
    b.headMaxX = hn ? hxax : b.x1;
    b.headCx = hn ? hsum / hn : (b.x0 + b.x1) / 2;
  }
  return found;
}

/** Fair-Isle knit tiles, drawn once and sampled while recolouring pixels. */
function makeKnitTile(kind) {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const palette = {
    berry: { bg: '#b72340', light: '#fff0d7', accent: '#ffc66b', deep: '#7e1630' },
    pine: { bg: '#0d5948', light: '#fff1da', accent: '#f08a7f', deep: '#073c32' },
    rose: { bg: '#d65b75', light: '#fff5e5', accent: '#0d5948', deep: '#a33251' },
  }[kind];
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical ribs make it read as knitted wool rather than flat print.
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(20,0,0,0.055)';
    ctx.fillRect(x, 0, 2, size);
  }
  // Nordic border bands.
  for (const [y, offset] of [[0, 0], [84, 8]]) {
    ctx.fillStyle = palette.light;
    ctx.fillRect(0, y, size, 12);
    ctx.fillStyle = palette.bg;
    for (let x = -12; x < size + 12; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x + offset, y + 2);
      ctx.lineTo(x + offset + 5, y + 6);
      ctx.lineTo(x + offset, y + 10);
      ctx.lineTo(x + offset - 5, y + 6);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Fine zig-zag borders beside the bands.
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  for (const y of [16, 78]) {
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const py = y + ((x / 8) % 2 === 0 ? 0 : 4);
      if (x === 0) ctx.moveTo(x, py); else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  // Central eight-point snow crystal.
  ctx.save();
  ctx.translate(size / 2, 48);
  ctx.strokeStyle = palette.light;
  ctx.fillStyle = palette.accent;
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  for (let arm = 0; arm < 4; arm += 1) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -23);
    ctx.moveTo(0, -12);
    ctx.lineTo(-6, -18);
    ctx.moveTo(0, -12);
    ctx.lineTo(6, -18);
    ctx.moveTo(0, -20);
    ctx.lineTo(-4, -24);
    ctx.moveTo(0, -20);
    ctx.lineTo(4, -24);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Little stars between the snow crystals.
  ctx.fillStyle = palette.light;
  for (const [x, y, r] of [[14, 32, 2.3], [82, 63, 2.7], [78, 31, 1.8], [17, 65, 1.6]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return { size, data: ctx.getImageData(0, 0, size, size).data };
}

function drawSnowflake(ctx, cx, cy, radius, color, width = 2.6, arms = 6) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  for (let i = 0; i < arms; i += 1) {
    ctx.save();
    ctx.rotate((i / arms) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -radius);
    ctx.moveTo(0, -radius * 0.6);
    ctx.lineTo(-radius * 0.24, -radius * 0.8);
    ctx.moveTo(0, -radius * 0.6);
    ctx.lineTo(radius * 0.24, -radius * 0.8);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.6, width * 0.8), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFuzzyPom(ctx, cx, cy, radius, color) {
  const c = rgb(color);
  const grad = ctx.createRadialGradient(cx - radius * 0.28, cy - radius * 0.32, radius * 0.08, cx, cy, radius);
  grad.addColorStop(0, 'rgba(255,255,255,0.99)');
  grad.addColorStop(0.55, `rgba(${c.join(',')},0.98)`);
  grad.addColorStop(1, `rgba(${Math.max(0, c[0] - 42)},${Math.max(0, c[1] - 36)},${Math.max(0, c[2] - 26)},0.98)`);
  ctx.save();
  ctx.shadowColor = 'rgba(45,17,15,0.24)';
  ctx.shadowBlur = radius * 0.45;
  ctx.shadowOffsetY = radius * 0.16;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Scalloped fibres around the edge.
  for (let i = 0; i < 20; i += 1) {
    const angle = (i / 20) * Math.PI * 2 + 0.15;
    const rr = radius * (0.94 + (i % 3) * 0.035);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.42)' : `rgba(${c.join(',')},0.52)`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * rr, cy + Math.sin(angle) * rr, radius * (0.17 + (i % 2) * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = Math.max(1, radius * 0.055);
  for (let i = 0; i < 7; i += 1) {
    const a = i * 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * radius * 0.15, cy + Math.sin(a) * radius * 0.15);
    ctx.lineTo(cx + Math.cos(a) * radius * 0.62, cy + Math.sin(a) * radius * 0.62);
    ctx.stroke();
  }
}

function drawFluffyBrim(ctx, halfWidth, height) {
  const c = rgb('#fff4e2');
  const grad = ctx.createLinearGradient(0, -height * 0.55, 0, height * 0.65);
  grad.addColorStop(0, '#fffdf4');
  grad.addColorStop(0.55, '#fff0d9');
  grad.addColorStop(1, '#e5cfb3');
  ctx.save();
  ctx.shadowColor = 'rgba(42,14,16,0.25)';
  ctx.shadowBlur = height * 0.45;
  ctx.shadowOffsetY = height * 0.22;
  roundRect(ctx, -halfWidth, -height * 0.56, halfWidth * 2, height * 1.12, height * 0.54);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
  // Cloud-like fleece puffs on both edges.
  const puffs = 17;
  for (let i = 0; i < puffs; i += 1) {
    const px = -halfWidth + (i / (puffs - 1)) * halfWidth * 2;
    for (const side of [-1, 1]) {
      const py = side * height * 0.48 + Math.sin(i * 2.3 + side) * height * 0.06;
      const r = height * (0.2 + ((i * 7) % 5) * 0.015);
      ctx.fillStyle = side < 0 ? 'rgba(255,252,240,0.94)' : 'rgba(255,244,224,0.92)';
      ctx.beginPath();
      ctx.arc(px + Math.sin(i * 1.9) * 3, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Soft fibre flecks.
  ctx.save();
  roundRect(ctx, -halfWidth, -height * 0.56, halfWidth * 2, height * 1.12, height * 0.54);
  ctx.clip();
  for (let i = 0; i < 26; i += 1) {
    const px = -halfWidth + ((i * 37) % 100) / 100 * halfWidth * 2;
    const py = -height * 0.5 + ((i * 53) % 100) / 100 * height;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(187,153,119,0.23)' : 'rgba(255,255,255,0.46)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + ((i % 5) - 2) * 1.7, py + ((i % 3) - 1) * 2.2);
    ctx.stroke();
  }
  ctx.restore();
  void c;
}

function drawHat(ctx, doll, outfit, seed) {
  const cx = (doll.headCx + 0.5) * SX;
  const topY = doll.y0 * SY;
  const fullH = (doll.y1 - doll.y0) * SY;
  const brimY = topY + fullH * 0.108;
  const headW = (doll.headMaxX - doll.headMinX + 1) * SX;
  const halfW = Math.min(fullH * 0.32, Math.max(headW * 0.5, fullH * 0.22));
  const domeH = fullH * 0.095;
  const brimH = fullH * 0.058;
  const tilt = seed === 0 ? -0.045 : 0.052;
  const palette = outfit;
  ctx.save();
  ctx.translate(cx, brimY);
  ctx.rotate(tilt);
  // Knitted dome.
  const dome = new Path2D();
  dome.moveTo(-halfW * 0.94, 0);
  dome.bezierCurveTo(-halfW * 1.08, -domeH * 0.62, -halfW * 0.52, -domeH, 0, -domeH);
  dome.bezierCurveTo(halfW * 0.52, -domeH, halfW * 1.08, -domeH * 0.62, halfW * 0.94, 0);
  dome.closePath();
  const domeGrad = ctx.createLinearGradient(-halfW, -domeH, halfW, 0);
  domeGrad.addColorStop(0, mixHex(palette.hat, '#ffffff', 0.25));
  domeGrad.addColorStop(0.42, palette.hat);
  domeGrad.addColorStop(1, palette.hatDark);
  ctx.save();
  ctx.shadowColor = 'rgba(35,11,17,0.26)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = domeGrad;
  ctx.fill(dome);
  ctx.restore();
  ctx.save();
  ctx.clip(dome);
  for (let i = -5; i <= 5; i += 1) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.105)' : 'rgba(0,0,0,0.095)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(i * halfW * 0.16, 0);
    ctx.quadraticCurveTo(i * halfW * 0.22, -domeH * 0.6, i * halfW * 0.08, -domeH);
    ctx.stroke();
  }
  drawSnowflake(ctx, 0, -domeH * 0.52, domeH * 0.25, rgba(palette.emblem, 0.96), 2.5, 6);
  drawSnowflake(ctx, -halfW * 0.56, -domeH * 0.35, domeH * 0.12, rgba(palette.emblem, 0.7), 1.6, 6);
  drawSnowflake(ctx, halfW * 0.55, -domeH * 0.38, domeH * 0.13, rgba(palette.emblem, 0.72), 1.6, 6);
  ctx.restore();
  // Oversized fleece brim.
  drawFluffyBrim(ctx, halfW * 1.07, brimH);
  // Pom-pom sits on top, slightly left or right for a jaunty silhouette.
  drawFuzzyPom(ctx, (seed === 0 ? -1 : 1) * halfW * 0.06, -domeH - brimH * 0.1, Math.max(15, fullH * 0.058), palette.pom);
  ctx.restore();
}

function drawScarf(ctx, doll, outfit, seed) {
  const cx = (doll.headCx + 0.5) * SX;
  const topY = doll.y0 * SY;
  const fullH = (doll.y1 - doll.y0) * SY;
  const headW = (doll.headMaxX - doll.headMinX + 1) * SX;
  const neckY = topY + fullH * 0.47;
  const hw = Math.min(fullH * 0.62, Math.max(headW, fullH * 0.44));
  const scale = fullH / 360;
  const palette = outfit;
  ctx.save();
  ctx.translate(cx, neckY);

  // A cloud-like fleece collar peeks out behind the scarf.
  const fluffCount = 12;
  for (let i = 0; i < fluffCount; i += 1) {
    const t = i / (fluffCount - 1);
    const x = (t - 0.5) * hw * 1.02;
    const y = -fullH * 0.012 + Math.sin(t * Math.PI) * fullH * 0.032;
    const r = fullH * (0.028 + (i % 3) * 0.004);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,249,235,0.96)' : 'rgba(246,231,211,0.96)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hanging fringed end on one side.
  const dir = seed === 0 ? -1 : 1;
  ctx.save();
  ctx.translate(dir * hw * 0.28, fullH * 0.03);
  ctx.rotate(dir * 0.105);
  const tailW = hw * 0.21;
  const tailH = fullH * 0.23;
  const tailX = -tailW / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(40,12,18,0.25)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, tailX, 0, tailW, tailH, tailW * 0.24);
  ctx.fillStyle = palette.scarf;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, tailX, 0, tailW, tailH, tailW * 0.24);
  ctx.clip();
  const tailGrad = ctx.createLinearGradient(tailX, 0, tailX + tailW, 0);
  tailGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
  tailGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  tailGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = tailGrad;
  ctx.fillRect(tailX, 0, tailW, tailH);
  ctx.fillStyle = rgba(palette.scarfStripe, 0.95);
  for (let i = 0; i < 3; i += 1) ctx.fillRect(tailX, tailH * (0.17 + i * 0.23), tailW, tailH * 0.064);
  for (let i = 0; i < 4; i += 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tailX + tailW * (0.18 + i * 0.21), 0);
    ctx.lineTo(tailX + tailW * (0.18 + i * 0.21), tailH);
    ctx.stroke();
  }
  ctx.restore();
  // Fringe tassels.
  ctx.strokeStyle = palette.scarfStripe;
  ctx.lineWidth = Math.max(1.5, tailW * 0.065);
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const tx = tailX + tailW * (0.15 + i * 0.18);
    ctx.beginPath();
    ctx.moveTo(tx, tailH - 1);
    ctx.lineTo(tx + (i - 2) * 1.3, tailH + tailW * 0.26);
    ctx.stroke();
  }
  ctx.restore();

  // Plump wrapped loop.
  const scarfW = Math.max(18, fullH * 0.074);
  const path = new Path2D();
  path.moveTo(-hw * 0.5, fullH * 0.015);
  path.quadraticCurveTo(-hw * 0.18, fullH * 0.078, 0, fullH * 0.05);
  path.quadraticCurveTo(hw * 0.2, fullH * 0.035, hw * 0.5, fullH * 0.012);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.shadowColor = 'rgba(38,12,18,0.3)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 6;
  ctx.strokeStyle = palette.scarf;
  ctx.lineWidth = scarfW;
  ctx.stroke(path);
  ctx.restore();
  // Woven stripes across the loop.
  ctx.save();
  ctx.setLineDash([scarfW * 0.42, scarfW * 0.72]);
  ctx.lineDashOffset = seed * scarfW * 0.25;
  ctx.strokeStyle = palette.scarfStripe;
  ctx.lineWidth = scarfW * 0.86;
  ctx.globalAlpha = 0.96;
  ctx.stroke(path);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = scarfW * 0.2;
  ctx.lineCap = 'round';
  const shine = new Path2D();
  shine.moveTo(-hw * 0.45, fullH * 0.004);
  shine.quadraticCurveTo(-hw * 0.16, fullH * 0.055, 0, fullH * 0.03);
  ctx.stroke(shine);
  ctx.restore();
  // A little golden jingle bell tucked into the knot.
  const bellX = dir * hw * 0.14;
  const bellY = fullH * 0.065;
  const bellR = Math.max(5, scale * 8);
  const bellGrad = ctx.createRadialGradient(bellX - bellR * 0.3, bellY - bellR * 0.4, 1, bellX, bellY, bellR);
  bellGrad.addColorStop(0, '#fff5c4');
  bellGrad.addColorStop(0.5, '#f6c458');
  bellGrad.addColorStop(1, '#a76a25');
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.arc(bellX, bellY, bellR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(115,68,25,0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(bellX - bellR * 0.55, bellY + bellR * 0.18);
  ctx.lineTo(bellX + bellR * 0.55, bellY + bellR * 0.18);
  ctx.stroke();
  ctx.fillStyle = 'rgba(99,58,20,0.8)';
  ctx.beginPath();
  ctx.arc(bellX, bellY + bellR * 0.45, bellR * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export class FluffyStage {
  constructor({ video, overlayCanvas, snowCanvas, outfitIndex = 0, reducedMotion = false }) {
    this.video = video;
    this.overlay = overlayCanvas;
    this.snowCanvas = snowCanvas;
    this.reducedMotion = reducedMotion;
    this.outfitIndex = ((outfitIndex % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    this.track = document.createElement('canvas');
    this.track.width = TRACK_W;
    this.track.height = TRACK_H;
    this.trackCtx = this.track.getContext('2d', { willReadFrequently: true });
    this.paintSource = document.createElement('canvas');
    this.paintSource.width = PAINT_W;
    this.paintSource.height = PAINT_H;
    this.paintSourceCtx = this.paintSource.getContext('2d', { willReadFrequently: true });
    this.overlay.width = PAINT_W;
    this.overlay.height = PAINT_H;
    this.overlayCtx = this.overlay.getContext('2d');
    this.snowCanvas.width = PAINT_W;
    this.snowCanvas.height = PAINT_H;
    this.snowCtx = this.snowCanvas.getContext('2d');
    this.outImage = this.overlayCtx.createImageData(PAINT_W, PAINT_H);
    this.tiles = { berry: makeKnitTile('berry'), pine: makeKnitTile('pine'), rose: makeKnitTile('rose') };
    this.dolls = [];
    this.flakes = [];
    this.lastSnowTime = performance.now();
    this.flakeRng = this._mulberry(0xf1a4e5);
    this.running = true;
    this._tick = this._tick.bind(this);
    this._renderFrame = this._renderFrame.bind(this);

    this._seedSnow();
    this.video.addEventListener('loadeddata', this._renderFrame);
    this.video.addEventListener('seeked', this._renderFrame);
    this.video.addEventListener('resize', this._renderFrame);
    if (typeof this.video.requestVideoFrameCallback === 'function') {
      this._frameCallback = () => {
        this.renderOutfit();
        if (this.running) this.video.requestVideoFrameCallback(this._frameCallback);
      };
      this.video.requestVideoFrameCallback(this._frameCallback);
    }
    this._snowRaf = requestAnimationFrame(this._tick);
  }

  _mulberry(seed) {
    let a = seed >>> 0;
    return () => {
      a += 0x6d2b79f5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  get outfit() {
    return OUTFITS[this.outfitIndex];
  }

  setOutfit(index) {
    this.outfitIndex = ((index % OUTFITS.length) + OUTFITS.length) % OUTFITS.length;
    this.renderOutfit();
    return this.outfit;
  }

  nextOutfit() {
    return this.setOutfit(this.outfitIndex + 1);
  }

  _renderFrame() {
    this.renderOutfit();
  }

  /** Recolour the dolls' clothes and repaint the hats, scarves and trims. */
  renderOutfit() {
    const video = this.video;
    if (!video || video.readyState < 2) return;
    const t0 = performance.now();
    this.trackCtx.drawImage(video, 0, 0, TRACK_W, TRACK_H);
    const td = this.trackCtx.getImageData(0, 0, TRACK_W, TRACK_H).data;
    const dolls = detectDolls(td, TRACK_W, TRACK_H);
    const t1 = performance.now();
    this.dolls = dolls;
    if (dolls.length < 2) {
      // A rare occluded frame: keep the previous dressed frame visible rather
      // than painting clothes on a wall or flashing bare plush fur.
      return;
    }
    this.paintSourceCtx.drawImage(video, 0, 0, PAINT_W, PAINT_H);
    const src = this.paintSourceCtx.getImageData(0, 0, PAINT_W, PAINT_H).data;
    const t2 = performance.now();
    const out = this.outImage.data;
    out.fill(0);
    const outfit = this.outfit;
    const sides = ['left', 'right'];
    for (let i = 0; i < 2; i += 1) {
      const doll = dolls[i];
      const palette = outfit[sides[i]];
      const tile = this.tiles[palette.knit];
      const x0 = Math.max(0, Math.floor(doll.x0 * SX) - 2);
      const x1 = Math.min(PAINT_W - 1, Math.ceil(doll.x1 * SX) + 2);
      const top = doll.y0 * SY;
      const fullH = (doll.y1 - doll.y0) * SY;
      const startY = Math.max(0, Math.ceil(top + fullH * 0.468));
      const endY = Math.min(PAINT_H - 1, Math.floor(top + fullH * 0.915));
      const anchorX = (doll.headCx + 0.5) * SX;
      for (let y = startY; y <= endY; y += 1) {
        const ty = (((Math.floor(y - top)) % tile.size) + tile.size) % tile.size;
        for (let x = x0; x <= x1; x += 1) {
          const p = (y * PAINT_W + x) * 4;
          const r = src[p];
          const g = src[p + 1];
          const b = src[p + 2];
          if (!isDollPixel(r, g, b)) continue;
          const tx = (((Math.floor(x - anchorX + tile.size * 0.5)) % tile.size) + tile.size) % tile.size;
          const ti = (ty * tile.size + tx) * 4;
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          const shade = 0.64 + 0.5 * lum;
          out[p] = clamp(tile.data[ti] * shade + r * 0.055, 0, 255);
          out[p + 1] = clamp(tile.data[ti + 1] * shade + g * 0.05, 0, 255);
          out[p + 2] = clamp(tile.data[ti + 2] * shade + b * 0.045, 0, 255);
          out[p + 3] = 242;
        }
      }
    }
    this.overlayCtx.putImageData(this.outImage, 0, 0);
    const t3 = performance.now();
    for (let i = 0; i < 2; i += 1) {
      const doll = dolls[i];
      const palette = outfit[sides[i]];
      drawScarf(this.overlayCtx, doll, palette, i);
      drawHat(this.overlayCtx, doll, palette, i);
    }
    const t4 = performance.now();
    this.timings = { detect: t1 - t0, read: t2 - t1, pixels: t3 - t2, vector: t4 - t3, total: t4 - t0 };
  }

  // ----- Snow globe particle layer -------------------------------------
  _newFlake({ topOnly = false, burst = false } = {}) {
    const r = this.flakeRng;
    return {
      x: r() * PAINT_W,
      y: topOnly ? -10 - r() * 80 : -10 - r() * 40,
      vx: (r() - 0.5) * (burst ? 70 : 14),
      vy: 16 + r() * (burst ? 80 : 44),
      r: 0.9 + Math.pow(r(), 2.2) * (burst ? 3.7 : 3.2),
      sway: 0.4 + r() * 1.4,
      phase: r() * Math.PI * 2,
      spin: (r() - 0.5) * 2,
      kind: r() > 0.84 ? 'star' : r() > 0.76 ? 'flake' : 'dot',
      alpha: 0.35 + r() * 0.55,
    };
  }

  _seedSnow() {
    const count = this.reducedMotion ? 18 : 58;
    for (let i = 0; i < count; i += 1) {
      const f = this._newFlake({ burst: true });
      f.y = this.flakeRng() * PAINT_H;
      this.flakes.push(f);
    }
  }

  snowBurst(amount = 70) {
    for (let i = 0; i < amount; i += 1) {
      const f = this._newFlake({ burst: true });
      f.y = -this.flakeRng() * 110;
      this.flakes.push(f);
    }
    if (this.flakes.length > 240) this.flakes.splice(0, this.flakes.length - 240);
  }

  _tick(now) {
    const dt = Math.min(0.05, (now - this.lastSnowTime) / 1000 || 0.016);
    this.lastSnowTime = now;
    if (this.running) {
      const ctx = this.snowCtx;
      ctx.clearRect(0, 0, PAINT_W, PAINT_H);
      const time = now / 1000;
      for (let i = this.flakes.length - 1; i >= 0; i -= 1) {
        const f = this.flakes[i];
        f.vy += 5 * dt;
        f.x += (f.vx + Math.sin(time * f.sway + f.phase) * 13) * dt;
        f.y += f.vy * dt;
        f.vx *= Math.exp(-1.8 * dt);
        if (f.y > PAINT_H + 12 || f.x < -30 || f.x > PAINT_W + 30) {
          if (this.flakes.length > 72) this.flakes.splice(i, 1);
          else { const fresh = this._newFlake(); fresh.y = -10; this.flakes[i] = fresh; }
          continue;
        }
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.globalAlpha = f.alpha;
        if (f.kind === 'star') {
          ctx.fillStyle = '#fff2c9';
          ctx.shadowColor = 'rgba(255,215,140,0.85)';
          ctx.shadowBlur = 8;
          this._star(ctx, f.r * 1.25);
        } else if (f.kind === 'flake') {
          ctx.rotate(time * f.spin + f.phase);
          ctx.strokeStyle = 'rgba(255,252,241,0.95)';
          ctx.lineWidth = 1.3;
          ctx.lineCap = 'round';
          for (let arm = 0; arm < 3; arm += 1) {
            ctx.rotate(Math.PI / 3);
            ctx.beginPath();
            ctx.moveTo(-f.r * 2, 0);
            ctx.lineTo(f.r * 2, 0);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.shadowColor = 'rgba(207,240,255,0.7)';
          ctx.shadowBlur = f.r * 2;
          ctx.beginPath();
          ctx.arc(0, 0, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    this._snowRaf = requestAnimationFrame(this._tick);
  }

  _star(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const rr = i % 2 === 0 ? r : r * 0.3;
      const a = -Math.PI / 2 + (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Compose the current dressed video frame + snow into a snapshot data URL. */
  captureFrame(width = 1240, height = 698) {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a0c10';
    ctx.fillRect(0, 0, width, height);
    try {
      ctx.drawImage(this.video, 0, 0, width, height);
      ctx.drawImage(this.overlay, 0, 0, width, height);
      ctx.drawImage(this.snowCanvas, 0, 0, width, height);
    } catch (error) {
      console.warn('frame capture failed', error);
    }
    return c.toDataURL('image/jpeg', 0.94);
  }

  dispose() {
    this.running = false;
    cancelAnimationFrame(this._snowRaf);
  }
}
