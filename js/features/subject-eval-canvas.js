/* Subject Evaluation Rubric Canvas (Kurang, Cukup Baik, Baik, Sangat Baik) */
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';

const LOGICAL_WIDTH = 820;
const LOGICAL_HEIGHT = 174;

const RATING_OPTIONS = [
  { value: 'Kurang', rangeLabel: 'Skor < 55%', darkAccent: '#fb923c', lightAccent: '#ea580c' },
  { value: 'Cukup Baik', rangeLabel: 'Skor 55–71%', darkAccent: '#fbbf24', lightAccent: '#d97706' },
  { value: 'Baik', rangeLabel: 'Skor 72–84%', darkAccent: '#22d3ee', lightAccent: '#0284c7' },
  { value: 'Sangat Baik', rangeLabel: 'Skor 85–100%', darkAccent: '#34d399', lightAccent: '#059669' },
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function renderSubjectEvalContainerHtml({ canvasId, isAutoRating = true }) {
  return `
    <div class="bk-stack" style="gap:0.55rem;">
      <div style="width:100%;overflow-x:auto;">
        <canvas id="${escapeHtml(canvasId)}" style="width:100%;min-width:600px;height:auto;border-radius:1rem;display:block;aspect-ratio:${LOGICAL_WIDTH}/${LOGICAL_HEIGHT};"></canvas>
      </div>
      <div class="bk-between" style="font-size:0.75rem;">
        <span class="bk-text-muted">Klik salah satu kotak di kanvas untuk mengubah centang penilaian secara manual.</span>
        <div class="bk-row" style="gap:0.45rem;">
          ${!isAutoRating ? `<button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-eval-reset="${escapeHtml(canvasId)}">${icon('rotateCcw', 13)}<span>Sesuaikan Hasil Belajar</span></button>` : ''}
          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-eval-png="${escapeHtml(canvasId)}">${icon('download', 13)}<span>Unduh Form PNG</span></button>
        </div>
      </div>
    </div>
  `;
}

export function mountSubjectEvalCanvas(canvasEl, { subject, studentName, rating, isAutoRating, metrics, onSelectRating }) {
  if (!canvasEl) return;
  const hitBoxes = [];
  let hoveredRating = null;

  const paint = () => {
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = LOGICAL_WIDTH * dpr;
    canvasEl.height = LOGICAL_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const activeTheme = document.documentElement.getAttribute('data-theme') || 'dark-blue';
    const isLight = activeTheme === 'light';
    const bgSurface = isLight ? '#ffffff' : activeTheme === 'dark' ? '#14171c' : '#0f172a';
    const bgHeader = isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.04)';
    const bgCell = isLight ? '#f8fafc' : 'rgba(255, 255, 255, 0.03)';
    const borderCol = isLight ? '#cbd5e1' : 'rgba(148, 163, 184, 0.24)';
    const textPrimary = isLight ? '#0f172a' : '#f8fafc';
    const textMuted = isLight ? '#475569' : '#94a3b8';

    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    drawRoundedRect(ctx, 1, 1, LOGICAL_WIDTH - 2, LOGICAL_HEIGHT - 2, 14);
    ctx.fillStyle = bgSurface;
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = borderCol;
    ctx.stroke();

    drawRoundedRect(ctx, 12, 12, LOGICAL_WIDTH - 24, 48, 10);
    ctx.fillStyle = bgHeader;
    ctx.fill();
    ctx.stroke();

    const leftMaxW = LOGICAL_WIDTH - 24 - 190;
    ctx.fillStyle = textPrimary;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`FORM PENILAIAN · ${subject}`, 24, 33, leftMaxW);

    ctx.fillStyle = textMuted;
    ctx.font = '500 11px system-ui, sans-serif';
    const scoreText = metrics.avgScore !== null ? `${metrics.avgScore}%` : 'Belum ada kuis';
    ctx.fillText(`${studentName}  ·  ${metrics.docsCount} materi  ·  ${metrics.quizzesCount} kuis  ·  Rata-rata ${scoreText}`, 24, 50, leftMaxW);

    const activeOpt = RATING_OPTIONS.find((o) => o.value === rating) || RATING_OPTIONS[1];
    const activeAccent = isLight ? activeOpt.lightAccent : activeOpt.darkAccent;
    ctx.textAlign = 'right';
    ctx.fillStyle = activeAccent;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText(`Predikat: ${rating}`, LOGICAL_WIDTH - 24, 34, 170);
    ctx.fillStyle = textMuted;
    ctx.font = '500 10px monospace';
    ctx.fillText(isAutoRating ? 'Otomatis' : 'Manual', LOGICAL_WIDTH - 24, 50, 170);

    hitBoxes.length = 0;
    const startX = 12;
    const startY = 70;
    const gap = 10;
    const colW = (LOGICAL_WIDTH - startX * 2 - gap * 3) / 4;
    const colH = 92;

    RATING_OPTIONS.forEach((opt, idx) => {
      const x = startX + idx * (colW + gap);
      const y = startY;
      const isSelected = rating === opt.value;
      const isHovered = hoveredRating === opt.value;
      const accent = isLight ? opt.lightAccent : opt.darkAccent;
      hitBoxes.push({ rating: opt.value, x, y, w: colW, h: colH });

      drawRoundedRect(ctx, x, y, colW, colH, 10);
      ctx.fillStyle = isSelected ? `${accent}22` : bgCell;
      ctx.fill();
      ctx.lineWidth = isSelected ? 1.75 : 1;
      ctx.strokeStyle = isSelected || isHovered ? accent : borderCol;
      ctx.stroke();

      drawRoundedRect(ctx, x + 14, y + 14, 22, 22, 5);
      ctx.fillStyle = isSelected ? accent : isLight ? '#ffffff' : 'rgba(15, 23, 42, 0.7)';
      ctx.fill();
      ctx.strokeStyle = isSelected || isHovered ? accent : borderCol;
      ctx.stroke();

      if (isSelected) {
        ctx.beginPath();
        ctx.moveTo(x + 19, y + 25.5);
        ctx.lineTo(x + 23.5, y + 30);
        ctx.lineTo(x + 31, y + 20.5);
        ctx.lineWidth = 2.6;
        ctx.strokeStyle = isLight ? '#ffffff' : '#0b1120';
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = isSelected ? accent : textPrimary;
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(opt.value, x + 14, y + 57, colW - 28);
      ctx.fillStyle = textMuted;
      ctx.font = '500 11px monospace';
      ctx.fillText(opt.rangeLabel, x + 14, y + 76, colW - 28);
    });
  };

  const mapPointer = (e) => {
    const rect = canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const lx = ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    const ly = ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
    return hitBoxes.find((b) => lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h)?.rating || null;
  };

  canvasEl.addEventListener('click', (e) => {
    const picked = mapPointer(e);
    if (picked && onSelectRating) onSelectRating(picked);
  });
  canvasEl.addEventListener('mousemove', (e) => {
    const next = mapPointer(e);
    if (next !== hoveredRating) {
      hoveredRating = next;
      canvasEl.style.cursor = hoveredRating ? 'pointer' : 'default';
      paint();
    }
  });
  canvasEl.addEventListener('mouseleave', () => {
    if (hoveredRating !== null) {
      hoveredRating = null;
      paint();
    }
  });

  paint();
}
