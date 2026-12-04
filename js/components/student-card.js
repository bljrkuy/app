/* Interactive BelajarKuy Official Digital Student Card + High-Res PNG Export */
import { escapeHtml } from '/js/format-text.js';
import { getProfileTheme } from '/js/profile-themes.js';

export const STUDENT_CARD_PRESETS = [
  { id: 'navy', label: 'Navy Blue', bg: 'linear-gradient(135deg, #07142b 0%, #0f2952 58%, #0a1b38 100%)', accent: '#38bdf8', badgeBg: 'rgba(56,189,248,0.18)' },
  { id: 'crimson', label: 'Crimson Red', bg: 'linear-gradient(135deg, #22090e 0%, #681224 58%, #340b15 100%)', accent: '#fb7185', badgeBg: 'rgba(251,113,133,0.18)' },
  { id: 'emerald', label: 'Emerald Mint', bg: 'linear-gradient(135deg, #04251e 0%, #0a4d3f 58%, #07332c 100%)', accent: '#34d399', badgeBg: 'rgba(52,211,153,0.18)' },
  { id: 'gold', label: 'Scholar Gold', bg: 'linear-gradient(135deg, #1b1506 0%, #4d3609 58%, #281d07 100%)', accent: '#fbbf24', badgeBg: 'rgba(251,191,36,0.18)' },
];

export function renderStudentCardHtml(user, presetId = 'navy', privateInfo = null) {
  const preset = STUDENT_CARD_PRESETS.find((p) => p.id === presetId) || STUDENT_CARD_PRESETS[0];
  const theme = getProfileTheme(user?.activeProfileTheme);
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
    : '2026';

  return `
    <div class="student-card-frame" style="background:${preset.bg};padding:1.35rem;border-color:${preset.accent}55;">
      <div class="bk-between" style="margin-bottom:1.1rem;">
        <div>
          <div style="font-size:0.68rem;letter-spacing:0.12em;text-transform:uppercase;color:${preset.accent};font-weight:700;">KARTU PELAJAR RESMI BKUY!</div>
          <div style="font-size:0.74rem;color:#cbd5e1;">No One Is Left Behind &bull; belajarkuy.id</div>
        </div>
        <span style="padding:0.25rem 0.65rem;border-radius:999px;font-size:0.7rem;font-weight:700;background:${preset.badgeBg};color:${preset.accent};border:1px solid ${preset.accent}44;">
          ${escapeHtml(user?.level || 'Beginner')}
        </span>
      </div>

      <div class="bk-row" style="gap:1rem;align-items:center;margin-bottom:1.25rem;">
        <div style="width:62px;height:62px;border-radius:16px;padding:2px;background:${theme.ringGradient};flex-shrink:0;">
          <div style="width:100%;height:100%;border-radius:14px;background:#091326;display:flex;align-items:center;justify-content:center;font-family:Outfit,sans-serif;font-weight:800;font-size:1.35rem;overflow:hidden;">
            ${user?.avatarUrl
              ? `<img src="${escapeHtml(user.avatarUrl)}" alt="${escapeHtml(user.displayName)}" style="width:100%;height:100%;object-fit:cover;" />`
              : escapeHtml((user?.displayName || 'P').slice(0, 2).toUpperCase())}
          </div>
        </div>
        <div style="min-width:0;flex:1;">
          <div class="truncate" style="font-size:1.2rem;font-weight:800;font-family:Outfit,sans-serif;">${escapeHtml(user?.displayName || 'Pelajar BelajarKuy')}</div>
          <div style="font-size:0.8rem;color:#cbd5e1;">@${escapeHtml(user?.username || 'pelajar')} &bull; ${escapeHtml(user?.educationLevel || 'SMA')} (${escapeHtml(user?.gradeOrSemester || '-')})</div>
          <div class="font-mono-tabular" style="font-size:0.76rem;color:${preset.accent};margin-top:0.2rem;font-weight:600;">
            ${escapeHtml(user?.studentId || 'BKUY-2026-0001')}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.65rem;padding-top:0.85rem;border-top:1px solid rgba(255,255,255,0.14);font-size:0.74rem;">
        <div>
          <div style="color:#94a3b8;">Total XP</div>
          <strong class="font-mono-tabular" style="font-size:0.95rem;">${Number(user?.xp || 0)}</strong>
        </div>
        <div>
          <div style="color:#94a3b8;">Domisili</div>
          <strong class="truncate" style="display:block;">${escapeHtml(user?.city || 'Indonesia')}</strong>
        </div>
        <div>
          <div style="color:#94a3b8;">Bergabung</div>
          <strong>${escapeHtml(privateInfo?.institution ? privateInfo.institution.slice(0, 18) : memberSince)}</strong>
        </div>
      </div>
    </div>
  `;
}

export function downloadStudentCardPng(user, presetId = 'navy') {
  const preset = STUDENT_CARD_PRESETS.find((p) => p.id === presetId) || STUDENT_CARD_PRESETS[0];
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 960, 560);
  if (preset.id === 'crimson') {
    grad.addColorStop(0, '#22090e');
    grad.addColorStop(1, '#681224');
  } else if (preset.id === 'emerald') {
    grad.addColorStop(0, '#04251e');
    grad.addColorStop(1, '#0a4d3f');
  } else if (preset.id === 'gold') {
    grad.addColorStop(0, '#1b1506');
    grad.addColorStop(1, '#4d3609');
  } else {
    grad.addColorStop(0, '#07142b');
    grad.addColorStop(1, '#0f2952');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 560);

  ctx.strokeStyle = preset.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 920, 520);

  ctx.fillStyle = preset.accent;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('KARTU PELAJAR RESMI BELAJARKUY (BKUY!)', 56, 78);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '18px sans-serif';
  ctx.fillText('No One Is Left Behind — belajarkuy.id', 56, 108);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText(String(user?.displayName || 'Pelajar BelajarKuy'), 56, 220);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '24px sans-serif';
  ctx.fillText(`@${user?.username || 'pelajar'}  •  ${user?.educationLevel || 'SMA'} (${user?.gradeOrSemester || '-'})`, 56, 265);

  ctx.fillStyle = preset.accent;
  ctx.font = 'bold 26px monospace';
  ctx.fillText(String(user?.studentId || 'BKUY-2026-0001'), 56, 318);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(56, 370, 848, 2);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px sans-serif';
  ctx.fillText('LEVEL & XP', 56, 425);
  ctx.fillText('STREAK BELAJAR', 380, 425);
  ctx.fillText('DOMISILI', 660, 425);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(`${user?.level || 'Beginner'} (${Number(user?.xp || 0)} XP)`, 56, 465);
  ctx.fillText(`${Number(user?.streakDays || 1)} Hari`, 380, 465);
  ctx.fillText(String(user?.city || 'Indonesia').slice(0, 18), 660, 465);

  const link = document.createElement('a');
  link.download = `Kartu-Pelajar-BKUY-${user?.studentId || 'member'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
