/* Profile Theme Shop Canvas Artwork Renderer (card & emblem modes) */

function seededRand(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawStarPolygon(ctx, cx, cy, outerR, innerR, points, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = rotation + (i * Math.PI) / points;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawFlamePath(ctx, cx, cy, scale) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22 * scale);
  ctx.bezierCurveTo(cx + 15 * scale, cy - 8 * scale, cx + 18 * scale, cy + 10 * scale, cx, cy + 20 * scale);
  ctx.bezierCurveTo(cx - 18 * scale, cy + 10 * scale, cx - 15 * scale, cy - 6 * scale, cx - 4 * scale, cy - 10 * scale);
  ctx.bezierCurveTo(cx - 6 * scale, cy - 2 * scale, cx + 2 * scale, cy - 12 * scale, cx, cy - 22 * scale);
  ctx.closePath();
}

function drawSunflower(ctx, cx, cy, r, petals = 14) {
  ctx.save();
  for (let i = 0; i < petals; i++) {
    const angle = (i * Math.PI * 2) / petals;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(r * 0.62, 0, r * 0.45, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#f59e0b';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = '#451a03';
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.stroke();
  ctx.restore();
}

function drawCardArtwork(ctx, w, h, themeId) {
  const rand = seededRand(String(themeId).split('').reduce((a, ch) => a + ch.charCodeAt(0) * 31, 7));

  switch (themeId) {
    case 'band-dongker': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#09090b');
      bg.addColorStop(1, '#3f0707');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(w * 0.42, 0);
      for (let y = 0; y <= h; y += 14) {
        const jag = (rand() - 0.5) * 16;
        ctx.lineTo(w * 0.58 + (y / h) * w * 0.18 + jag, y);
      }
      ctx.lineTo(w, h);
      ctx.lineTo(w, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.42)';
      ctx.fill();
      drawFlamePath(ctx, w * 0.82, h * 0.56, Math.min(w, h) * 0.015);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.82)';
      ctx.fill();
      drawFlamePath(ctx, w * 0.82, h * 0.6, Math.min(w, h) * 0.0085);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.fill();
      break;
    }
    case 'band-panturas': {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0c2d48');
      bg.addColorStop(0.55, '#075985');
      bg.addColorStop(1, '#7c2d12');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const sunX = w * 0.78;
      const sunY = h * 0.44;
      const sunR = Math.min(w, h) * 0.26;
      const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
      sunGrad.addColorStop(0, '#fde047');
      sunGrad.addColorStop(0.55, '#fb923c');
      sunGrad.addColorStop(1, '#dc2626');
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
      ctx.fillStyle = sunGrad;
      ctx.fill();
      for (let layer = 0; layer < 3; layer++) {
        const baseY = h * (0.68 + layer * 0.11);
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, baseY);
        ctx.bezierCurveTo(w * 0.28, baseY - 26, w * 0.56, baseY + 22, w, baseY - 14);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = layer === 0 ? 'rgba(14, 165, 233, 0.48)' : layer === 1 ? 'rgba(6, 182, 212, 0.55)' : 'rgba(12, 45, 72, 0.85)';
        ctx.fill();
      }
      break;
    }
    case 'band-changcuters': {
      const bg = ctx.createRadialGradient(w * 0.72, h * 0.35, 10, w * 0.5, h * 0.5, w * 0.9);
      bg.addColorStop(0, '#b91c1c');
      bg.addColorStop(0.6, '#450a0a');
      bg.addColorStop(1, '#111827');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w * 0.8, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(8, -42);
      ctx.lineTo(-18, 4);
      ctx.lineTo(-2, 4);
      ctx.lineTo(-14, 44);
      ctx.lineTo(22, -6);
      ctx.lineTo(4, -6);
      ctx.closePath();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'band-hindia': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#09090b');
      bg.addColorStop(0.65, '#18181b');
      bg.addColorStop(1, '#291c09');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.45, Math.min(w, h) * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.79, h * 0.47, Math.min(w, h) * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#09090b';
      ctx.fill();
      break;
    }
    case 'band-dipha-barus': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#1e0b36');
      bg.addColorStop(0.55, '#3b0764');
      bg.addColorStop(1, '#083344');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const bars = 24;
      const bw = w / bars;
      for (let i = 0; i < bars; i++) {
        const bh = 16 + Math.abs(Math.sin(i * 0.55)) * (h * 0.38);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 211, 238, 0.55)' : 'rgba(168, 85, 247, 0.45)';
        ctx.fillRect(i * bw + 2, h - bh, Math.max(2, bw - 4), bh);
      }
      break;
    }
    case 'band-sal-priadi': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0c2240');
      bg.addColorStop(0.55, '#1d4ed8');
      bg.addColorStop(1, '#451a03');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawSunflower(ctx, w * 0.8, h * 0.54, Math.min(w, h) * 0.3, 14);
      break;
    }
    case 'band-nadin-amizah': {
      const bg = ctx.createRadialGradient(w * 0.78, h * 0.45, 6, w * 0.6, h * 0.5, w * 0.9);
      bg.addColorStop(0, '#7f1d1d');
      bg.addColorStop(0.55, '#3b151e');
      bg.addColorStop(1, '#1c1012');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(w * 0.8 - 5, h * 0.58 - 10, 10, 38);
      drawFlamePath(ctx, w * 0.8, h * 0.58 - 24, 0.7);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      break;
    }
    case 'band-fstvlst': {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w * 0.78, h * 0.24);
      ctx.lineTo(w * 0.9, h * 0.5);
      ctx.lineTo(w * 0.78, h * 0.76);
      ctx.lineTo(w * 0.66, h * 0.5);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.fill();
      break;
    }
    case 'band-lomba-sihir': {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1e1b4b');
      bg.addColorStop(0.55, '#581c87');
      bg.addColorStop(1, '#9d174d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.42, 34, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.fill();
      const blds = [[0.52, 0.09, 0.45], [0.64, 0.1, 0.58], [0.76, 0.11, 0.64], [0.88, 0.09, 0.42]];
      blds.forEach(([x, bw, bh]) => {
        ctx.fillStyle = '#0f0a24';
        ctx.fillRect(w * x, h * (1 - bh), w * bw, h * bh);
      });
      break;
    }
    case 'band-alkateri': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0b1026');
      bg.addColorStop(1, '#312e81');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, rand() * 1.4 + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      drawStarPolygon(ctx, w * 0.78, h * 0.42, 16, 6, 4, 0);
      ctx.fillStyle = '#fcd34d';
      ctx.fill();
      break;
    }
    case 'independence-day': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#450a0a');
      bg.addColorStop(0.55, '#991b1b');
      bg.addColorStop(1, '#1f2937');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStarPolygon(ctx, w * 0.8, h * 0.48, 28, 12, 8);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.75)';
      ctx.fill();
      break;
    }
    case 'halloween': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#130724');
      bg.addColorStop(0.6, '#3b0764');
      bg.addColorStop(1, '#431407');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.ellipse(w * 0.79, h * 0.64, 26, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'merry-christmas': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#052e16');
      bg.addColorStop(0.6, '#14532d');
      bg.addColorStop(1, '#450a0a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      drawStarPolygon(ctx, w * 0.8, h * 0.44, 20, 8, 5);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      break;
    }
    case 'ramadan-lentera': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#022c22');
      bg.addColorStop(1, '#064e3b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.beginPath();
      ctx.arc(w * 0.78, h * 0.42, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#fcd34d';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(w * 0.81, h * 0.4, 19, 0, Math.PI * 2);
      ctx.fillStyle = '#043c2e';
      ctx.fill();
      break;
    }
    case 'casual-senja': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#291d14');
      bg.addColorStop(1, '#452c1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      [34, 24, 14].forEach((r) => {
        ctx.beginPath();
        ctx.arc(w * 0.79, h * 0.54, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
      break;
    }
    case 'casual-mint': {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#062b26');
      bg.addColorStop(1, '#0f3f4a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.36)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, h * (0.45 + i * 0.14));
        ctx.bezierCurveTo(w * 0.35, h * (0.2 + i * 0.1), w * 0.7, h * (0.8 - i * 0.08), w, h * (0.35 + i * 0.12));
        ctx.stroke();
      }
      break;
    }
    default: {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, '#1e293b');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 1.6;
      [26, 44, 62].forEach((r) => {
        ctx.beginPath();
        ctx.arc(w * 0.82, h * 0.5, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      break;
    }
  }
}

export function renderThemeCanvas(canvas, themeId, mode = 'card') {
  const rect = canvas.getBoundingClientRect();
  const logicalW = Math.max(24, Math.round(rect.width || canvas.width || 300));
  const logicalH = Math.max(24, Math.round(rect.height || canvas.height || 140));
  const dpr = Math.min(2, window.devicePixelRatio || 1);

  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  drawCardArtwork(ctx, logicalW, logicalH, mode === 'emblem' ? themeId : themeId);
  ctx.restore();
}

export function hydrateThemeCanvases(rootEl) {
  rootEl.querySelectorAll('canvas[data-theme-canvas]').forEach((canvas) => {
    const id = canvas.getAttribute('data-theme-canvas') || 'default';
    const mode = canvas.getAttribute('data-theme-mode') || 'card';
    renderThemeCanvas(canvas, id, mode);
  });
}
