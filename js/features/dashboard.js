/* Beranda (Main Dashboard) + Daily Reward + Announcements, FAQ & Interactive Feature Poll */
import { api } from '/js/api-client.js';
import { claimDailyReward } from '/js/database.js';
import { cleanReadableText, escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { getLevelForXp, LEVELS } from '/js/levels.js';
import { navigateTo } from '/js/router.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';

function getTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function renderDashboardHtml() {
  const user = state.user || {};
  const docs = state.documents || [];
  const quizzes = state.quizzes || [];
  const schedules = state.schedules || [];
  const xp = Number(user.xp || 0);
  const lvl = getLevelForXp(xp);
  const nextLvl = LEVELS[LEVELS.indexOf(lvl) + 1];
  const progressPct = nextLvl
    ? Math.min(100, Math.round(((xp - lvl.minXp) / Math.max(1, nextLvl.minXp - lvl.minXp)) * 100))
    : 100;
  const claimedToday = user.lastDailyRewardDate === getTodayKey();
  const pendingSchedules = schedules.filter((s) => !s.completed).slice(0, 3);

  return `
    <div class="bk-stack-lg">
      <!-- Greeting & Level Hero -->
      <section class="bk-card" style="background:linear-gradient(135deg, rgba(14,165,233,0.14), rgba(37,99,235,0.08));">
        <div class="bk-between" style="align-items:flex-start;">
          <div style="max-width:640px;">
            <span class="bk-badge">${icon('sparkles', 13)}<span>${escapeHtml(user.level || 'Beginner')} &bull; ${escapeHtml(user.educationLevel || 'Pelajar')}</span></span>
            <h2 style="font-size:1.6rem;margin-top:0.65rem;">Halo, ${escapeHtml(user.displayName || 'Pelajar')}!</h2>
            <p class="bk-text-secondary" style="margin-top:0.35rem;font-size:0.9rem;">
              Siap melanjutkan belajar hari ini? Unggah catatan, tanya AI Tutor, atau uji pemahaman lewat Kuis Adaptif.
            </p>
            <div style="margin-top:1rem;max-width:420px;">
              <div class="bk-between" style="font-size:0.75rem;margin-bottom:0.35rem;">
                <span class="bk-text-muted">Progres ke ${escapeHtml(nextLvl ? nextLvl.name : 'Level Maksimal')}</span>
                <strong class="font-mono-tabular">${xp} XP${nextLvl ? ` / ${nextLvl.minXp}` : ''}</strong>
              </div>
              <div class="bk-progress-track">
                <div class="bk-progress-fill" style="width:${progressPct}%;"></div>
              </div>
            </div>
          </div>

          <div class="bk-stack" style="gap:0.6rem;align-items:flex-end;">
            <button type="button" class="bk-btn ${claimedToday ? 'bk-btn--secondary' : 'bk-btn--primary'}" id="dash-daily-reward-btn" ${claimedToday ? 'disabled' : ''}>
              ${icon('zap', 16)}
              <span>${claimedToday ? 'Hadiah Harian Diklaim' : 'Klaim Hadiah Harian (+40 XP)'}</span>
            </button>
            <div class="bk-row" style="gap:0.5rem;">
              <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-dash-nav="belajar">
                ${icon('upload', 14)}<span>Proses Materi</span>
              </button>
              <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-dash-nav="kuis">
                ${icon('helpCircle', 14)}<span>Buat Kuis</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- KPI Stats -->
      <section class="bk-grid-4">
        <div class="bk-card">
          <div class="bk-between"><span class="bk-text-muted" style="font-size:0.78rem;">Total XP</span><span class="bk-text-cyan">${icon('zap', 17)}</span></div>
          <div class="font-mono-tabular" style="font-size:1.6rem;font-weight:800;margin-top:0.4rem;">${xp}</div>
        </div>
        <div class="bk-card">
          <div class="bk-between"><span class="bk-text-muted" style="font-size:0.78rem;">Streak Belajar</span><span style="color:#fbbf24;">${icon('flame', 17)}</span></div>
          <div class="font-mono-tabular" style="font-size:1.6rem;font-weight:800;margin-top:0.4rem;">${Number(user.streakDays || 1)} Hari</div>
        </div>
        <div class="bk-card">
          <div class="bk-between"><span class="bk-text-muted" style="font-size:0.78rem;">Materi Dipelajari</span><span class="bk-text-cyan">${icon('bookOpen', 17)}</span></div>
          <div class="font-mono-tabular" style="font-size:1.6rem;font-weight:800;margin-top:0.4rem;">${docs.length}</div>
        </div>
        <div class="bk-card">
          <div class="bk-between"><span class="bk-text-muted" style="font-size:0.78rem;">Kuis Dikerjakan</span><span class="bk-text-emerald">${icon('helpCircle', 17)}</span></div>
          <div class="font-mono-tabular" style="font-size:1.6rem;font-weight:800;margin-top:0.4rem;">${quizzes.length}</div>
        </div>
      </section>

      <!-- Recent Docs & Upcoming Schedule -->
      <section class="bk-grid-2">
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <h3 style="font-size:1.05rem;">Materi Terbaru</h3>
            <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-dash-nav="belajar">Buka Semua</button>
          </div>
          ${docs.length === 0 ? `
            <div class="bk-card-elevated bk-text-muted" style="text-align:center;padding:1.5rem;font-size:0.86rem;">
              Belum ada materi. Mulai di <strong>Pusat Belajar</strong> untuk merangkum PDF, foto catatan, atau topik pelajaran.
            </div>
          ` : `
            <div class="bk-stack" style="gap:0.65rem;">
              ${docs.slice(0, 4).map((d) => `
                <button type="button" class="bk-card-elevated bk-between" data-open-doc="${escapeHtml(d.id)}" style="cursor:pointer;text-align:left;">
                  <div style="min-width:0;flex:1;">
                    <strong class="truncate" style="display:block;font-size:0.88rem;">${escapeHtml(d.title)}</strong>
                    <span class="bk-text-muted" style="font-size:0.74rem;">${escapeHtml(d.subject || 'Umum')} &bull; ${(d.concepts || []).length} konsep</span>
                  </div>
                  <span class="bk-badge">${escapeHtml(d.sourceType || 'materi')}</span>
                </button>
              `).join('')}
            </div>
          `}
        </div>

        <div class="bk-card bk-stack">
          <div class="bk-between">
            <h3 style="font-size:1.05rem;">Jadwal Belajar Mendatang</h3>
            <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-dash-nav="jadwal">Atur Jadwal</button>
          </div>
          ${pendingSchedules.length === 0 ? `
            <div class="bk-card-elevated bk-text-muted" style="text-align:center;padding:1.5rem;font-size:0.86rem;">
              Belum ada jadwal ulangan terjadwal. Jadwalkan sesi Spaced Repetition agar materi lebih awet diingat!
            </div>
          ` : `
            <div class="bk-stack" style="gap:0.65rem;">
              ${pendingSchedules.map((s) => `
                <div class="bk-card-elevated bk-between">
                  <div>
                    <strong style="font-size:0.86rem;">${escapeHtml(s.title)}</strong>
                    <div class="bk-text-muted" style="font-size:0.74rem;">${escapeHtml(s.scheduledDate)} &bull; ${escapeHtml(s.scheduledTime || '19:00')} &bull; ${escapeHtml(s.subject)}</div>
                  </div>
                  <span class="bk-badge bk-badge--amber">${Number(s.durationMinutes || 30)} mnt</span>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </section>

      <!-- Papan Info BKUY! (Pengumuman, FAQ & Voting Fitur Interaktif) -->
      <section class="bk-card bk-stack" id="dash-board-section">
        <div class="bk-between">
          <div>
            <h3 style="font-size:1.08rem;">Papan Info &amp; Voting Fitur BKUY!</h3>
            <p class="bk-text-muted" style="font-size:0.8rem;">Pengumuman resmi, panduan FAQ, dan pemungutan suara pengembangan fitur.</p>
          </div>
          <div class="bk-tabs" id="dash-info-tabs">
            <button type="button" class="bk-tab is-active" data-info-tab="all">Semua</button>
            <button type="button" class="bk-tab" data-info-tab="announcement">Pengumuman</button>
            <button type="button" class="bk-tab" data-info-tab="faq">FAQ</button>
            <button type="button" class="bk-tab" data-info-tab="update_poll">Voting Fitur</button>
          </div>
        </div>
        <div id="dash-info-list" class="bk-stack" style="gap:0.75rem;">
          <div class="bk-text-muted" style="font-size:0.84rem;">Memuat papan informasi...</div>
        </div>
      </section>
    </div>
  `;
}

export function mountDashboard(containerEl) {
  let activeTab = 'all';
  let announcements = [];
  let pollVotes = {};

  containerEl.querySelectorAll('[data-dash-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.getAttribute('data-dash-nav')));
  });

  containerEl.querySelectorAll('[data-open-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateTo('belajar', { docId: btn.getAttribute('data-open-doc') });
    });
  });

  containerEl.querySelector('#dash-daily-reward-btn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await claimDailyReward();
      if (res.alreadyClaimed) {
        showToast('Hadiah harianmu untuk hari ini sudah diklaim.', 'info');
      } else {
        showToast(`Selamat! Kamu menerima +${res.rewardXp || 40} XP hadiah harian!`, 'success');
        btn.innerHTML = `${icon('check', 16)}<span>Hadiah Harian Diklaim</span>`;
      }
    } catch (err) {
      btn.disabled = false;
      showToast(err instanceof Error ? err.message : 'Gagal klaim hadiah harian.', 'error');
    }
  });

  const listEl = containerEl.querySelector('#dash-info-list');
  const renderInfoList = () => {
    if (!listEl) return;
    const filtered = activeTab === 'all' ? announcements : announcements.filter((a) => (a.kind || 'announcement') === activeTab);
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="bk-card-elevated bk-text-muted" style="text-align:center;font-size:0.84rem;">Belum ada konten pada kategori ini.</div>';
      return;
    }

    const uid = state.user?.uid;
    listEl.innerHTML = filtered.map((ann) => {
      const kind = ann.kind || 'announcement';
      if (kind === 'faq') {
        return `
          <details class="bk-card-elevated" style="padding:0.9rem;">
            <summary style="cursor:pointer;font-weight:700;font-size:0.9rem;list-style:none;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
              <span><span class="bk-badge bk-badge--emerald" style="margin-right:0.45rem;">FAQ</span>${escapeHtml(ann.title)}</span>
              ${icon('chevronDown', 15)}
            </summary>
            <p class="bk-text-secondary" style="font-size:0.85rem;margin-top:0.65rem;line-height:1.6;">${escapeHtml(cleanReadableText(ann.body))}</p>
          </details>
        `;
      }

      if (kind === 'update_poll' && Array.isArray(ann.pollOptions) && ann.pollOptions.length > 0) {
        const votesMap = pollVotes[ann.id] || {};
        const voteEntries = Object.values(votesMap);
        const totalVotes = voteEntries.length;
        const myVote = uid && votesMap[uid] ? Number(votesMap[uid].optionIndex) : -1;

        return `
          <div class="bk-card-elevated bk-stack" style="gap:0.65rem;">
            <div class="bk-between">
              <span class="bk-badge bk-badge--amber">Voting Fitur</span>
              <span class="bk-text-muted font-mono-tabular" style="font-size:0.75rem;">${totalVotes} suara</span>
            </div>
            <div>
              <strong style="font-size:0.95rem;">${escapeHtml(ann.pollQuestion || ann.title)}</strong>
              <p class="bk-text-secondary" style="font-size:0.82rem;margin-top:0.2rem;">${escapeHtml(cleanReadableText(ann.body))}</p>
            </div>
            <div class="bk-stack" style="gap:0.45rem;">
              ${ann.pollOptions.map((opt, idx) => {
                const count = voteEntries.filter((v) => Number(v.optionIndex) === idx).length;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                const picked = myVote === idx;
                return `
                  <button type="button" data-dash-vote="${escapeHtml(ann.id)}|${idx}" class="bk-surface" style="position:relative;overflow:hidden;border-radius:0.75rem;padding:0.6rem 0.85rem;text-align:left;cursor:pointer;border:1px solid ${picked ? 'var(--accent-secondary)' : 'var(--border-hairline)'};width:100%;">
                    <div style="position:absolute;inset:0;width:${pct}%;background:${picked ? 'rgba(56,189,248,0.2)' : 'rgba(148,163,184,0.12)'};pointer-events:none;"></div>
                    <div class="bk-between" style="position:relative;z-index:1;">
                      <span style="font-size:0.84rem;font-weight:${picked ? '700' : '500'};color:var(--text-primary);">
                        ${picked ? '✓ ' : ''}${escapeHtml(opt)}
                      </span>
                      <span class="font-mono-tabular bk-text-muted" style="font-size:0.76rem;">${pct}% (${count})</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      return `
        <div class="bk-card-elevated bk-stack" style="gap:0.35rem;">
          <div class="bk-between">
            <span class="bk-badge">Pengumuman</span>
            <span class="bk-text-muted" style="font-size:0.74rem;">${new Date(ann.createdAt).toLocaleDateString('id-ID')}</span>
          </div>
          <strong style="font-size:0.95rem;">${escapeHtml(ann.title)}</strong>
          <p class="bk-text-secondary" style="font-size:0.85rem;line-height:1.55;">${escapeHtml(cleanReadableText(ann.body))}</p>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-dash-vote]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [annId, optStr] = btn.getAttribute('data-dash-vote').split('|');
        try {
          const res = await api.post(`/api/community/announcements/${encodeURIComponent(annId)}/vote`, {
            optionIndex: Number(optStr),
          });
          pollVotes[annId] = res.votes || {};
          renderInfoList();
          showToast('Pilihan voting kamu tercatat!', 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal mengirim voting.', 'error');
        }
      });
    });
  };

  containerEl.querySelectorAll('[data-info-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      activeTab = tabBtn.getAttribute('data-info-tab');
      containerEl.querySelectorAll('[data-info-tab]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-info-tab') === activeTab);
      });
      renderInfoList();
    });
  });

  api.get('/api/community/announcements')
    .then((res) => {
      announcements = res.announcements || [];
      pollVotes = res.votes || {};
      renderInfoList();
    })
    .catch(() => {
      if (listEl) listEl.innerHTML = '<div class="bk-text-muted" style="font-size:0.84rem;">Tidak dapat memuat papan info saat ini.</div>';
    });
}
