/* Peringkat (Leaderboard), Level Tiers & Badge Showcase */
import { api } from '/js/api-client.js';
import { isAdminUser } from '/js/auth.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { BADGE_CATALOG, LEVELS } from '/js/levels.js';
import { state } from '/js/session.js';
import { renderThemedAvatar } from '/js/components/themed-avatar.js';

export function renderLeaderboardHtml() {
  return `<div id="leaderboard-module-root"></div>`;
}

export function mountLeaderboard(containerEl) {
  const root = containerEl.querySelector('#leaderboard-module-root');
  let publicEntries = [];
  let adminEntries = [];
  let loading = true;

  const render = () => {
    const user = state.user || {};
    const earned = new Set(user.badges || []);
    const isAdmin = isAdminUser(user);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <div>
              <h2 style="font-size:1.3rem;">Peringkat Pelajar BelajarKuy</h2>
              <p class="bk-text-muted" style="font-size:0.82rem;">Pelajar teraktif berdasarkan total XP dan konsistensi belajar.</p>
            </div>
            <span class="bk-badge bk-badge--amber font-mono-tabular">XP Kamu: ${Number(user.xp || 0)}</span>
          </div>

          ${loading ? '<div class="bk-text-muted">Memuat peringkat...</div>' : publicEntries.length === 0 ? '<div class="bk-text-muted">Belum ada data peringkat.</div>' : `
            <div class="bk-stack" style="gap:0.55rem;">
              ${publicEntries.slice(0, 30).map((entry, idx) => {
                const isMe = entry.uid === user.uid;
                return `
                  <div class="bk-card-elevated bk-between" style="border-color:${isMe ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${isMe ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                    <div class="bk-row" style="gap:0.75rem;">
                      <strong class="font-mono-tabular" style="width:28px;text-align:center;color:${idx < 3 ? '#fbbf24' : 'var(--text-muted)'};">#${idx + 1}</strong>
                      ${renderThemedAvatar({
                        displayName: entry.displayName,
                        avatarUrl: entry.avatarUrl,
                        profileThemeId: entry.activeProfileTheme,
                        size: 36,
                      })}
                      <div>
                        <strong style="font-size:0.9rem;">${escapeHtml(entry.displayName)}${isMe ? ' (Kamu)' : ''}</strong>
                        <div class="bk-text-muted" style="font-size:0.74rem;">${escapeHtml(entry.level || 'Beginner')} &bull; Streak ${Number(entry.streakDays || 1)}h &bull; ${escapeHtml(entry.city || 'Indonesia')}</div>
                      </div>
                    </div>
                    <strong class="font-mono-tabular bk-text-cyan">${Number(entry.xp || 0)} XP</strong>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        ${isAdmin && adminEntries.length > 0 ? `
          <div class="bk-card bk-stack" style="border-color:rgba(245,158,11,0.35);">
            <strong class="bk-text-amber">Papan Peringkat Internal Admin (${adminEntries.length})</strong>
            <div class="bk-stack" style="gap:0.45rem;">
              ${adminEntries.map((a, i) => `
                <div class="bk-card-elevated bk-between">
                  <span>#${i + 1} ${escapeHtml(a.displayName)} (@${escapeHtml(a.username)})</span>
                  <span class="font-mono-tabular">${Number(a.xp || 0)} XP</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Tingkatan Level Resmi</h3>
            <div class="bk-stack" style="gap:0.45rem;">
              ${LEVELS.map((l) => `
                <div class="bk-card-elevated bk-between" style="padding:0.65rem 0.9rem;border-color:${user.level === l.name ? 'var(--accent-secondary)' : 'var(--border-hairline)'};">
                  <strong>${escapeHtml(l.name)}</strong>
                  <span class="font-mono-tabular bk-text-muted" style="font-size:0.78rem;">${l.minXp}+ XP</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Katalog Lencana Prestasi</h3>
            <div class="bk-stack" style="gap:0.45rem;">
              ${BADGE_CATALOG.map((b) => {
                const has = earned.has(b.id);
                return `
                  <div class="bk-card-elevated bk-between" style="opacity:${has ? '1' : '0.6'};">
                    <div>
                      <strong style="font-size:0.86rem;">${escapeHtml(b.title)}</strong>
                      <div class="bk-text-muted" style="font-size:0.74rem;">${escapeHtml(b.criteria)}</div>
                    </div>
                    <span class="bk-badge ${has ? 'bk-badge--emerald' : ''}">${has ? 'Diraih' : 'Terkunci'}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  };

  api.get('/api/community/leaderboard')
    .then((res) => {
      publicEntries = res.publicEntries || [];
      adminEntries = res.adminEntries || [];
    })
    .finally(() => {
      loading = false;
      render();
    });
}
