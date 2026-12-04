/* Bounded Anti-Overflow Visual Concept Canvas + Context-Aware Topic/Question Inference */
import { api } from '/js/api-client.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';

function clamp(v, min, max) {
  return max < min ? min : Math.max(min, Math.min(max, v));
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const sw = Math.max(2, w);
  const sh = Math.max(2, h);
  const rad = Math.max(0, Math.min(r, sw / 2, sh / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + sw - rad, y);
  ctx.quadraticCurveTo(x + sw, y, x + sw, y + rad);
  ctx.lineTo(x + sw, y + sh - rad);
  ctx.quadraticCurveTo(x + sw, y + sh, x + sw - rad, y + sh);
  ctx.lineTo(x + rad, y + sh);
  ctx.quadraticCurveTo(x, y + sh, x, y + sh - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function truncateText(ctx, text, maxW) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean || maxW <= 8) return '';
  if (ctx.measureText(clean).width <= maxW) return clean;
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${clean.slice(0, mid)}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo <= 0 ? '…' : `${clean.slice(0, lo).trimEnd()}…`;
}

function wrapTextLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let cur = '';
  let truncated = false;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW) {
      cur = cand;
    } else if (!cur) {
      lines.push(truncateText(ctx, w, maxW));
      if (lines.length >= maxLines) { truncated = true; break; }
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length >= maxLines) { truncated = true; break; }
    }
  }
  if (!truncated && cur && lines.length < maxLines) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; truncated = true; }
  if (truncated && lines.length > 0) {
    lines[lines.length - 1] = truncateText(ctx, `${lines[lines.length - 1]}…`, maxW);
  }
  return { lines, truncated };
}

function fitWrappedText(ctx, text, maxW, maxH, { maxFont = 12, minFont = 9, weight = '600', family = 'sans-serif', maxLines = 2, ratio = 1.2 } = {}) {
  for (let fs = maxFont; fs >= minFont; fs -= 0.5) {
    ctx.font = `${weight} ${fs}px ${family}`;
    const lh = fs * ratio;
    const allowed = Math.max(1, Math.min(maxLines, Math.floor(maxH / lh)));
    const { lines, truncated } = wrapTextLines(ctx, text, maxW, allowed);
    if (!truncated && lines.length * lh <= maxH + 1) return { fontSize: fs, lines, lineHeight: lh };
  }
  ctx.font = `${weight} ${minFont}px ${family}`;
  const lh = minFont * ratio;
  const allowed = Math.max(1, Math.min(maxLines, Math.floor(maxH / lh)));
  const { lines } = wrapTextLines(ctx, text, maxW, allowed);
  return { fontSize: minFont, lines, lineHeight: lh };
}

function drawBoxText(ctx, x, y, w, h, title, detail) {
  const padX = Math.max(7, Math.min(11, w * 0.08));
  const innerW = Math.max(30, w - padX * 2);
  const innerH = Math.max(20, h - 10);
  const cleanDetail = String(detail || '').replace(/\s+/g, ' ').trim();

  if (!cleanDetail) {
    const f = fitWrappedText(ctx, title, innerW, innerH, { maxFont: 12.5, minFont: 9.5, weight: '700', maxLines: 3 });
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${f.fontSize}px Outfit, sans-serif`;
    const sy = y + h / 2 - (f.lines.length * f.lineHeight) / 2 + f.lineHeight / 2;
    f.lines.forEach((line, i) => ctx.fillText(line, x + w / 2, sy + i * f.lineHeight, innerW));
    return;
  }

  const tf = fitWrappedText(ctx, title, innerW, innerH * 0.52, { maxFont: 12, minFont: 9.5, weight: '700', maxLines: 2 });
  const df = fitWrappedText(ctx, cleanDetail, innerW, innerH * 0.44, { maxFont: 10.5, minFont: 8.5, weight: '500', maxLines: 2 });
  const blockH = tf.lines.length * tf.lineHeight + 3 + df.lines.length * df.lineHeight;
  let cy = y + h / 2 - blockH / 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${tf.fontSize}px Outfit, sans-serif`;
  tf.lines.forEach((l) => { ctx.fillText(l, x + w / 2, cy + tf.lineHeight / 2, innerW); cy += tf.lineHeight; });
  cy += 3;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 ${df.fontSize}px sans-serif`;
  df.lines.forEach((l) => { ctx.fillText(l, x + w / 2, cy + df.lineHeight / 2, innerW); cy += df.lineHeight; });
}

function drawArrow(ctx, x1, y1, x2, y2, color = '#38bdf8', lw = 2.2) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - 8 * Math.cos(ang - Math.PI / 6), y2 - 8 * Math.sin(ang - Math.PI / 6));
  ctx.lineTo(x2 - 8 * Math.cos(ang + Math.PI / 6), y2 - 8 * Math.sin(ang + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLabelTag(ctx, text, cx, cy, fg = '#f8fafc', bounds) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const maxAllowed = bounds ? Math.max(70, Math.min(200, bounds.w - 20)) : 200;
  const fitted = fitWrappedText(ctx, clean, maxAllowed - 16, 28, { maxFont: 11, minFont: 9, weight: '600', maxLines: 2 });
  ctx.font = `600 ${fitted.fontSize}px sans-serif`;
  const maxLW = fitted.lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const bw = Math.min(maxAllowed, maxLW + 16);
  const bh = fitted.lines.length * fitted.lineHeight + 8;
  const bx = bounds ? clamp(cx - bw / 2, 8, bounds.w - bw - 8) : cx - bw / 2;
  const by = bounds ? clamp(cy - bh / 2, bounds.minTop, bounds.h - bh - 8) : cy - bh / 2;
  drawRoundedRect(ctx, bx, by, bw, bh, 7);
  ctx.fillStyle = 'rgba(11, 25, 54, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sy = by + bh / 2 - ((fitted.lines.length - 1) * fitted.lineHeight) / 2;
  fitted.lines.forEach((l, i) => ctx.fillText(l, bx + bw / 2, sy + i * fitted.lineHeight, bw - 12));
}

export function inferVisualSceneFromTopic(title = '', subject = '', summary = '', deepExplanation = '') {
  const hay = `${title} ${subject}`.toLowerCase();
  const full = `${hay} ${summary} ${deepExplanation}`.toLowerCase();
  const cleanTitle = String(title || 'Visual Konsep').trim().slice(0, 52);

  if (/\b(tata surya|planet|rotasi|revolusi|gerhana|orbit)\b/.test(hay)) {
    return { kind: 'solar_system', backdrop: 'space', title: 'Visualisasi Orbit & Tata Surya', subtitle: 'Matahari sebagai pusat dan orbit elips planet' };
  }
  if (/\b(fotosintesis|klorofil|daur air|metamorfosis|peredaran darah)\b/.test(full)) {
    return {
      kind: 'science_cycle',
      backdrop: 'nature',
      title: cleanTitle || 'Siklus Proses Sains',
      subtitle: 'Urutan berkesinambungan antar tahapan konsep',
      cycleSteps: [
        { title: '1. Tahap Awal', detail: 'Input energi & bahan' },
        { title: '2. Proses Inti', detail: 'Transformasi utama' },
        { title: '3. Hasil', detail: 'Produk yang terbentuk' },
        { title: '4. Siklus Lanjut', detail: 'Kembali ke lingkungan' },
      ],
    };
  }
  if (/\b(pythagoras|hipotenusa|segitiga siku)\b/.test(hay)) {
    return { kind: 'geometry_2d', shapeName: 'segitiga_siku', backdrop: 'blueprint', title: 'Teorema Pythagoras', subtitle: 'Hubungan kuadrat sisi tegak dan miring (a² + b² = c²)' };
  }
  if (/\b(lingkaran|jari-jari|diameter|keliling lingkaran)\b/.test(hay)) {
    return { kind: 'geometry_2d', shapeName: 'lingkaran', backdrop: 'blueprint', title: 'Bangun Datar Lingkaran', subtitle: 'Pusat O, jari-jari (r), dan diameter (d = 2r)' };
  }
  if (/\b(kubus|balok|tabung|kerucut|bola|limas|prisma)\b/.test(hay)) {
    const shape = /\b(tabung)\b/.test(hay) ? 'tabung' : /\b(kerucut)\b/.test(hay) ? 'kerucut' : /\b(bola)\b/.test(hay) ? 'bola' : /\b(balok)\b/.test(hay) ? 'balok' : 'kubus';
    return { kind: 'geometry_3d', shapeName: shape, backdrop: 'blueprint', title: `Visual 3D: ${shape.toUpperCase()}`, subtitle: 'Seret kanvas untuk memutar sudut pandang 3D' };
  }
  if (/\b(fungsi kuadrat|parabola|persamaan garis|gradien|trigonometri|sinus)\b/.test(hay)) {
    const gt = /\b(kuadrat|parabola)\b/.test(hay) ? 'quadratic' : /\b(sinus|trigonometri)\b/.test(hay) ? 'sine' : 'linear';
    return { kind: 'coordinate_graph', graphType: gt, backdrop: 'blueprint', title: cleanTitle, subtitle: 'Grafik koordinat Kartesius interaktif' };
  }
  if (/\b(diagram batang|rata-rata|mean|median|modus|statistika)\b/.test(hay)) {
    return {
      kind: 'bar_chart',
      backdrop: 'blueprint',
      title: 'Diagram Batang Statistik',
      subtitle: 'Perbandingan nilai tiap kelompok data',
      chartBars: [{ label: 'Data A', value: 65 }, { label: 'Data B', value: 82 }, { label: 'Data C', value: 74 }, { label: 'Data D', value: 92 }],
    };
  }
  if (/\b(atom|elektron|proton|neutron|molekul)\b/.test(hay)) {
    return { kind: 'atom_molecule', backdrop: 'lab', title: 'Struktur Atom & Elektron', subtitle: 'Inti bermuatan positif dikelilingi kulit elektron' };
  }

  return {
    kind: 'flow_chart',
    backdrop: 'classroom',
    title: cleanTitle,
    subtitle: `${subject || 'Konsep Utama'} · Peta alur gagasan utama`,
    cycleSteps: [
      { title: '1. Pengenalan', detail: subject || 'Topik inti' },
      { title: '2. Mekanisme', detail: 'Prinsip kerja utama' },
      { title: '3. Penerapan', detail: 'Contoh & soal' },
    ],
  };
}

export function renderVisualSceneToCanvas(canvas, scene, rState) {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(320, Math.round(rect.width || 680));
  const cssH = Math.max(220, Math.round(rect.height || 360));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  // Backdrop
  const bg = ctx.createLinearGradient(0, 0, cssW, cssH);
  if (scene.backdrop === 'nature') { bg.addColorStop(0, '#071b2d'); bg.addColorStop(1, '#092421'); }
  else if (scene.backdrop === 'space') { bg.addColorStop(0, '#040818'); bg.addColorStop(1, '#120f2d'); }
  else { bg.addColorStop(0, '#061229'); bg.addColorStop(1, '#0b1e42'); }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cssW, cssH);

  // Grid overlay
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.07)';
  ctx.lineWidth = 1;
  for (let x = 32; x < cssW; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, cssH); ctx.stroke(); }
  for (let y = 32; y < cssH; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cssW, y); ctx.stroke(); }

  // Header bounded
  const padX = 16;
  const maxW = cssW - padX * 2;
  const tFit = fitWrappedText(ctx, scene.title || 'Visual Konsep', maxW, 38, { maxFont: 14, minFont: 11, weight: '700', maxLines: 2 });
  let headerY = 12;
  ctx.fillStyle = '#e0f2fe';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${tFit.fontSize}px Outfit, sans-serif`;
  tFit.lines.forEach((l) => { ctx.fillText(l, padX, headerY); headerY += tFit.lineHeight; });
  if (scene.subtitle) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 11px sans-serif';
    ctx.fillText(truncateText(ctx, scene.subtitle, maxW), padX, headerY + 2);
    headerY += 16;
  }

  const bounds = { w: cssW, h: cssH, minTop: Math.max(48, Math.ceil(headerY + 8)) };
  const availH = Math.max(120, cssH - bounds.minTop - 14);
  const cx = cssW / 2;
  const cy = bounds.minTop + availH / 2;
  const scale = 0.72 + (rState.stepParam / 100) * 0.36;

  if (scene.kind === 'geometry_2d') {
    if (scene.shapeName === 'lingkaran') {
      const r = Math.min(cssW * 0.23, availH * 0.36) * scale;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)'; ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.stroke();
      const ang = rState.timeSec * 0.7;
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r); ctx.stroke();
      if (rState.showLabels) {
        drawLabelTag(ctx, 'Pusat (O)', cx, cy + 20, '#f8fafc', bounds);
        drawLabelTag(ctx, 'Jari-jari (r)', cx + Math.cos(ang) * r * 0.55, cy + Math.sin(ang) * r * 0.55 - 12, '#fde68a', bounds);
      }
    } else {
      const unit = Math.min(cssW * 0.42, availH * 0.58) * scale;
      const a = unit * 0.9;
      const b = unit * 0.72;
      const x0 = cx - a * 0.4;
      const y0 = cy + b * 0.35;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + a, y0); ctx.lineTo(x0, y0 - b); ctx.closePath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.24)'; ctx.fill();
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#fbbf24'; ctx.strokeRect(x0, y0 - 14, 14, 14);
      if (rState.showLabels) {
        drawLabelTag(ctx, 'alas (a)', x0 + a / 2, y0 + 18, '#f8fafc', bounds);
        drawLabelTag(ctx, 'tinggi (b)', x0 - 38, y0 - b / 2, '#f8fafc', bounds);
        drawLabelTag(ctx, 'miring (c)', x0 + a * 0.56 + 26, y0 - b * 0.52 - 10, '#fde68a', bounds);
      }
    }
  } else if (scene.kind === 'geometry_3d') {
    const s = Math.min(cssW * 0.18, availH * 0.28) * scale;
    const verts = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
    const proj = verts.map(([x, y, z]) => {
      const x1 = x * Math.cos(rState.rotY) - z * Math.sin(rState.rotY);
      const z1 = x * Math.sin(rState.rotY) + z * Math.cos(rState.rotY);
      const y2 = y * Math.cos(rState.rotX) - z1 * Math.sin(rState.rotX);
      const z2 = y * Math.sin(rState.rotX) + z1 * Math.cos(rState.rotX);
      const p = 5 / (5 + z2 * 0.35);
      return { x: cx + x1 * s * p, y: cy + y2 * s * p };
    });
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.5;
    edges.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(proj[a].x, proj[a].y); ctx.lineTo(proj[b].x, proj[b].y); ctx.stroke(); });
    if (rState.showLabels) drawLabelTag(ctx, 'Bangun Ruang 3D', cx, cy + s * 1.45, '#fde68a', bounds);
  } else if (scene.kind === 'coordinate_graph') {
    const pad = 42;
    const ox = cssW / 2;
    const oy = bounds.minTop + availH * 0.55;
    ctx.strokeStyle = 'rgba(203,213,225,0.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(pad, oy); ctx.lineTo(cssW - pad, oy); ctx.moveTo(ox, bounds.minTop + 8); ctx.lineTo(ox, cssH - 18); ctx.stroke();
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let px = pad; px <= cssW - pad; px += 4) {
      const nx = (px - ox) / (cssW * 0.14);
      const ny = scene.graphType === 'quadratic' ? 0.55 * nx * nx - 1 : scene.graphType === 'sine' ? Math.sin(nx * 2 + rState.timeSec) * 1.2 : 0.7 * nx;
      const py = clamp(oy - ny * (availH * 0.18), bounds.minTop + 8, cssH - 16);
      if (px === pad) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else if (scene.kind === 'solar_system') {
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, Math.PI * 2); ctx.fillStyle = '#fbbf24'; ctx.fill();
    [48, 82, 118].forEach((rx, idx) => {
      const ry = rx * 0.44;
      ctx.strokeStyle = 'rgba(148,163,184,0.3)'; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      const ang = rState.timeSec * (1.2 - idx * 0.3) + idx;
      ctx.fillStyle = idx === 1 ? '#38bdf8' : '#f87171';
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry, 5 + idx, 0, Math.PI * 2); ctx.fill();
    });
  } else if (scene.kind === 'atom_molecule') {
    ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fillStyle = '#f43f5e'; ctx.fill();
    [0, 1, 2].forEach((i) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate((i * Math.PI) / 3);
      ctx.strokeStyle = 'rgba(56,189,248,0.5)'; ctx.beginPath(); ctx.ellipse(0, 0, 82, 28, 0, 0, Math.PI * 2); ctx.stroke();
      const t = rState.timeSec * 2 + i * 2;
      ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(Math.cos(t) * 82, Math.sin(t) * 28, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
  } else if (scene.kind === 'bar_chart') {
    const bars = (scene.chartBars || [{ label: 'A', value: 60 }, { label: 'B', value: 85 }, { label: 'C', value: 72 }]).slice(0, 6);
    const maxV = Math.max(10, ...bars.map((b) => Math.abs(b.value)));
    const slot = (cssW - 80) / bars.length;
    const bw = Math.min(54, slot * 0.55);
    const baseY = cssH - 34;
    bars.forEach((b, idx) => {
      const bh = (Math.abs(b.value) / maxV) * Math.max(40, baseY - bounds.minTop - 24);
      const bx = 40 + idx * slot + (slot - bw) / 2;
      drawRoundedRect(ctx, bx, baseY - bh, bw, bh, 6);
      ctx.fillStyle = idx % 2 === 0 ? '#3b82f6' : '#06b6d4'; ctx.fill();
      if (rState.showLabels) {
        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.font = '700 11px monospace';
        ctx.fillText(String(b.value), bx + bw / 2, baseY - bh - 10);
        ctx.fillStyle = '#cbd5e1'; ctx.font = '500 11px sans-serif';
        ctx.fillText(truncateText(ctx, b.label, slot - 4), bx + bw / 2, baseY + 14);
      }
    });
  } else {
    // Flow chart / science_cycle with bounded anti-overflow cards
    const steps = (scene.cycleSteps && scene.cycleSteps.length >= 2 ? scene.cycleSteps : [
      { title: '1. Konsep', detail: 'Gagasan inti' },
      { title: '2. Proses', detail: 'Alur utama' },
      { title: '3. Hasil', detail: 'Kesimpulan' },
    ]).slice(0, 5);
    const count = steps.length;
    const cols = cssW < 420 ? Math.min(2, count) : count;
    const rows = Math.ceil(count / cols);
    const gapX = 16;
    const boxW = Math.max(92, (cssW - 36 - (cols - 1) * gapX) / cols);
    const boxH = rows === 1 ? Math.min(108, availH * 0.56) : Math.min(82, (availH - 24) / rows);
    const startY = bounds.minTop + Math.max(8, (availH - (rows * boxH + (rows - 1) * 18)) / 2);
    const activeIdx = Math.floor(rState.timeSec * 0.75) % count;

    steps.forEach((st, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rowCount = row === rows - 1 ? count - row * cols : cols;
      const x0 = (cssW - (rowCount * boxW + (rowCount - 1) * gapX)) / 2;
      const bx = x0 + col * (boxW + gapX);
      const by = startY + row * (boxH + 18);

      if (i < count - 1 && Math.floor((i + 1) / cols) === row) {
        drawArrow(ctx, bx + boxW + 2, by + boxH / 2, bx + boxW + gapX - 2, by + boxH / 2);
      }

      drawRoundedRect(ctx, bx, by, boxW, boxH, 11);
      ctx.fillStyle = i === activeIdx ? 'rgba(37, 99, 235, 0.55)' : 'rgba(11, 25, 54, 0.9)';
      ctx.fill();
      ctx.strokeStyle = i === activeIdx ? '#fbbf24' : 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = i === activeIdx ? 2.2 : 1.4;
      ctx.stroke();
      drawBoxText(ctx, bx, by, boxW, boxH, st.title, st.detail);
    });
  }

  ctx.restore();
}

export function renderVisualCanvasShellHtml({ id, title, scene, height = 310 }) {
  return `
    <div class="bk-surface-elevated" style="border-radius:1rem;padding:0.85rem;" data-visual-wrap="${escapeHtml(id)}">
      <div class="bk-between" style="margin-bottom:0.65rem;gap:0.5rem;">
        <div class="bk-row" style="gap:0.45rem;">
          <span class="bk-badge">${icon('sparkles', 12)}<span>Visual Konsep Interaktif</span></span>
          <strong style="font-size:0.85rem;">${escapeHtml(scene?.title || title || 'Diagram Konsep')}</strong>
        </div>
        <div class="bk-row" style="gap:0.35rem;">
          <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-vc-toggle="${escapeHtml(id)}" title="Play / Pause animasi">${icon('pause', 14)}</button>
          <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-vc-labels="${escapeHtml(id)}" title="Tampilkan / sembunyikan label">Label</button>
          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-vc-regen="${escapeHtml(id)}">${icon('sparkles', 13)}<span>Buat Ulang AI</span></button>
        </div>
      </div>
      <canvas id="${escapeHtml(id)}" style="width:100%;height:${height}px;border-radius:0.85rem;display:block;touch-action:none;"></canvas>
      <div class="bk-between" style="margin-top:0.55rem;gap:0.75rem;font-size:0.75rem;">
        <span class="bk-text-muted">Skala / Sudut Interaktif:</span>
        <input type="range" min="10" max="100" value="55" data-vc-slider="${escapeHtml(id)}" style="width:160px;" />
      </div>
    </div>
  `;
}

export function mountVisualConceptCanvas(canvasEl, initialScene, { topic = '', subject = '', context = '', onRegenerate = null } = {}) {
  if (!canvasEl) return () => {};
  const id = canvasEl.id;
  const wrap = canvasEl.closest(`[data-visual-wrap="${id}"]`);
  let scene = initialScene || inferVisualSceneFromTopic(topic, subject, context);
  let playing = true;
  const rState = { timeSec: 0, rotX: 0.42, rotY: -0.58, stepParam: 55, showLabels: true };
  let dragging = false;
  let lastPt = { x: 0, y: 0 };
  let rafId = 0;
  let lastTs = performance.now();

  const tick = (now) => {
    const dt = (now - lastTs) / 1000;
    lastTs = now;
    if (playing) {
      rState.timeSec += dt;
      if (scene.kind === 'geometry_3d' && !dragging) rState.rotY += dt * 0.4;
    }
    renderVisualSceneToCanvas(canvasEl, scene, rState);
    rafId = window.requestAnimationFrame(tick);
  };
  rafId = window.requestAnimationFrame(tick);

  canvasEl.addEventListener('pointerdown', (e) => { dragging = true; lastPt = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    rState.rotY += (e.clientX - lastPt.x) * 0.01;
    rState.rotX += (e.clientY - lastPt.y) * 0.01;
    lastPt = { x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointerup', () => { dragging = false; });

  wrap?.querySelector(`[data-vc-toggle="${id}"]`)?.addEventListener('click', (e) => {
    playing = !playing;
    e.currentTarget.innerHTML = icon(playing ? 'pause' : 'play', 14);
  });

  wrap?.querySelector(`[data-vc-labels="${id}"]`)?.addEventListener('click', () => {
    rState.showLabels = !rState.showLabels;
  });

  wrap?.querySelector(`[data-vc-slider="${id}"]`)?.addEventListener('input', (e) => {
    rState.stepParam = Number(e.target.value || 55);
  });

  wrap?.querySelector(`[data-vc-regen="${id}"]`)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await api.post('/api/ai/visualize-topic', {
        title: topic || scene.title,
        subject,
        context,
        educationLevel: state.user?.educationLevel || 'Umum',
      });
      if (res?.visualScene) {
        scene = res.visualScene;
        if (typeof onRegenerate === 'function') onRegenerate(scene);
        showToast('Visual konsep berhasil diperbarui oleh AI!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memperbarui visual AI.', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  return () => window.cancelAnimationFrame(rafId);
}
