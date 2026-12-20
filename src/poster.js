/** Compose the shareable 1080 × 1350 fluffy Christmas polaroid. */

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('海报素材加载失败'));
    image.src = src;
  });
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

function drawSpaced(ctx, text, x, y, spacing, align = 'left') {
  const chars = Array.from(text);
  const width = chars.reduce((total, ch) => total + ctx.measureText(ch).width, 0) + Math.max(0, chars.length - 1) * spacing;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  for (const ch of chars) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prev;
  return width;
}

function drawStar(ctx, cx, cy, outer, inner, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlake(ctx, cx, cy, r, color, lineWidth = 2.5) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = lineWidth;
  for (let i = 0; i < 6; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(-r * 0.25, -r * 0.82);
    ctx.moveTo(0, -r * 0.62);
    ctx.lineTo(r * 0.25, -r * 0.82);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of Array.from(paragraph)) {
      const candidate = current + ch;
      if (current && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current.trimEnd());
        current = ch === ' ' ? '' : ch;
      } else current = candidate;
    }
    if (current) lines.push(current.trimEnd());
  }
  return lines;
}

function fitSingleLine(ctx, text, family, weight, style, desired, maxWidth, min = 20) {
  let size = desired;
  while (size > min) {
    ctx.font = `${style} ${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export async function buildPoster({ snapshot, card, outfitName, qrDataUrl }) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const shot = await loadImage(snapshot);
  const qr = await loadImage(qrDataUrl);

  // Berry-red velvet backdrop.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#b22846');
  bg.addColorStop(0.48, '#971d39');
  bg.addColorStop(1, '#6e172b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(520, 490, 30, 520, 520, 700);
  glow.addColorStop(0, 'rgba(255,194,130,0.24)');
  glow.addColorStop(1, 'rgba(255,194,130,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Scattered snow dots and little golden stars behind the card.
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 70; i += 1) {
    const x = 44 + rnd() * (W - 88);
    const y = 50 + rnd() * (H - 100);
    const r = 1 + rnd() * 2.7;
    ctx.globalAlpha = 0.16 + rnd() * 0.38;
    ctx.fillStyle = i % 5 === 0 ? '#ffe2a7' : '#fff5e4';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const [x, y, r, a] of [[116, 190, 13, 0.45], [949, 222, 11, 0.42], [1010, 1007, 16, 0.38], [70, 1260, 10, 0.36], [111, 787, 8, 0.32]]) {
    ctx.globalAlpha = a;
    drawFlake(ctx, x, y, r, '#ffe0a3', 2.2);
  }
  ctx.globalAlpha = 1;

  // Fine double festive border.
  ctx.save();
  roundRect(ctx, 25, 25, W - 50, H - 50, 36);
  ctx.strokeStyle = 'rgba(255,226,174,0.95)';
  ctx.lineWidth = 4;
  ctx.stroke();
  roundRect(ctx, 39, 39, W - 78, H - 78, 25);
  ctx.strokeStyle = 'rgba(255,231,190,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Masthead.
  ctx.fillStyle = '#ffe4b2';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 21px "Nunito Variable", sans-serif';
  drawSpaced(ctx, 'A VERY FLUFFY CHRISTMAS', W / 2, 91, 5.5, 'center');
  const title = 'Fluffy Little Christmas';
  const titleSize = fitSingleLine(ctx, title, '"Fraunces Variable", Georgia, serif', '540', 'italic', 86, 920, 58);
  ctx.font = `italic 540 ${titleSize}px "Fraunces Variable", Georgia, serif`;
  ctx.fillStyle = '#fff2dc';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(48,7,20,0.35)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 5;
  ctx.fillText(title, W / 2, 172);
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.textAlign = 'left';

  // Tilted cream polaroid with the live snow-globe frame.
  ctx.save();
  ctx.translate(W / 2, 487);
  ctx.rotate(-0.023);
  ctx.translate(-W / 2, -487);
  ctx.save();
  ctx.shadowColor = 'rgba(38,4,17,0.42)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 18;
  roundRect(ctx, 66, 200, W - 132, 586, 27);
  ctx.fillStyle = '#fff8eb';
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, 89, 223, W - 178, 506, 18);
  ctx.clip();
  ctx.drawImage(shot, 89, 223, W - 178, 506);
  ctx.restore();
  roundRect(ctx, 89, 223, W - 178, 506, 18);
  ctx.strokeStyle = 'rgba(117,38,34,0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Polaroid bottom strip.
  ctx.fillStyle = '#7a2335';
  ctx.font = '700 20px "STKaiti", "KaiTi", "Microsoft YaHei", serif';
  ctx.fillText(`今日冬装 · ${outfitName}`, 102, 766);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#b12843';
  ctx.font = '700 19px "Nunito Variable", sans-serif';
  drawSpaced(ctx, 'MADE OF SNOW & CUDDLES', W - 96, 766, 2.6, 'right');
  ctx.textAlign = 'left';
  // Washi tape holding the photo.
  ctx.save();
  ctx.translate(W / 2, 207);
  ctx.rotate(0.018);
  ctx.fillStyle = 'rgba(248,201,114,0.93)';
  ctx.fillRect(-74, -16, 148, 34);
  ctx.fillStyle = 'rgba(255,248,224,0.35)';
  for (let i = -60; i < 70; i += 25) ctx.fillRect(i, -16, 7, 34);
  ctx.restore();
  ctx.restore();

  // To. line and wish.
  const left = 88;
  const column = 720;
  const toText = `To. ${card.to}`;
  const toSize = fitSingleLine(ctx, toText, '"Fraunces Variable", "STKaiti", "KaiTi", "Microsoft YaHei", serif', '560', 'italic', 44, column, 26);
  ctx.fillStyle = '#ffe1ab';
  ctx.font = `italic 560 ${toSize}px "Fraunces Variable", "STKaiti", "KaiTi", "Microsoft YaHei", serif`;
  ctx.fillText(toText, left, 846);

  let fontPx = 48;
  let leading = 66;
  let lines = [];
  const messageFamily = '"STKaiti", "KaiTi", "Songti SC", "STSong", "Microsoft YaHei", serif';
  for (; fontPx >= 30; fontPx -= 2) {
    leading = Math.round(fontPx * 1.43);
    ctx.font = `600 ${fontPx}px ${messageFamily}`;
    lines = wrapText(ctx, card.message, column);
    if (lines.length * leading <= 292) break;
  }
  ctx.fillStyle = '#fff5e5';
  ctx.font = `600 ${fontPx}px ${messageFamily}`;
  let baseline = 916;
  for (const line of lines.slice(0, 6)) {
    if (line) ctx.fillText(line, left, baseline);
    baseline += leading;
  }
  let fromBottom = baseline + 15;
  if (card.from) {
    ctx.fillStyle = '#ffdda5';
    ctx.textAlign = 'right';
    ctx.font = '600 28px "STKaiti", "KaiTi", "STSong", "Microsoft YaHei", serif';
    fromBottom = Math.min(1260, baseline + 20);
    ctx.fillText(card.from, left + column, fromBottom);
    ctx.textAlign = 'left';
  }

  // QR plaque on the right.
  const qx = 834;
  const qy = 1144;
  const qb = 158;
  ctx.fillStyle = 'rgba(255,228,181,0.85)';
  ctx.font = '600 19px "STKaiti", "KaiTi", "Microsoft YaHei", serif';
  ctx.textAlign = 'center';
  ctx.fillText('扫码，一起过绒绒圣诞', qx + qb / 2, qy - 20);
  ctx.textAlign = 'left';
  ctx.save();
  ctx.shadowColor = 'rgba(45,4,15,0.3)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, qx, qy, qb, qb, 18);
  ctx.fillStyle = '#fff8eb';
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, qx, qy, qb, qb, 18);
  ctx.clip();
  ctx.drawImage(qr, qx + 12, qy + 12, qb - 24, qb - 24);
  ctx.restore();
  ctx.fillStyle = '#ffdca5';
  drawStar(ctx, qx + 24, qy - 47, 8, 2.2, '#ffdca5');
  drawStar(ctx, qx + qb - 20, qy - 54, 4.7, 1.3, '#ffe8c0');

  // Tiny footer with hearts.
  ctx.fillStyle = 'rgba(255,235,204,0.62)';
  ctx.font = '800 15px "Nunito Variable", sans-serif';
  drawSpaced(ctx, 'FLUFFY LITTLE CHRISTMAS', left, 1297, 3.4);
  ctx.fillStyle = 'rgba(255,221,170,0.68)';
  ctx.font = '500 22px "Nunito Variable", sans-serif';
  ctx.fillText('♥', left + 388, 1298);
  void fromBottom;

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('贺卡生成失败'))), 'image/png');
  });
}

export function posterFileName(card) {
  const label = String(card?.to || 'fluffy-christmas')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 24);
  return `fluffy-christmas-${label || 'card'}.png`;
}
