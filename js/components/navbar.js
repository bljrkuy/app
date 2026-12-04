/* Top App Navbar with Theme Switcher & Notification Center Popover */
import { APP_CONFIG } from '/config/app-config.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { getRouteMeta, navigateTo } from '/js/router.js';
import { applyTheme, setState, state } from '/js/session.js';
import { markNotificationRead, updateProfile } from '/js/database.js';
import { renderThemedAvatar } from '/js/components/themed-avatar.js';

let activePopover = null; // 'notifications' | 'theme' | null

export function renderNavbarHtml() {
  const meta = getRouteMeta(state.route);
  const user = state.user || {};
  const notifs = state.notifications || [];
  const unreadCount = notifs.filter((n) => !n.read).length;

  return `
    <header class="app-header">
      <div class="app-header-left">
        <button type="button" class="bk-btn bk-btn--ghost bk-btn--icon mobile-menu-btn" id="open-mobile-menu-btn" aria-label="Buka menu">
          ${icon('menu', 20)}
        </button>
        <div style="min-width:0;">
          <h1 class="truncate" style="font-size:1.15rem;font-weight:700;">${escapeHtml(meta.label)}</h1>
          <div class="bk-text-muted truncate" style="font-size:0.74rem;">
            ${escapeHtml(user.level || 'Beginner')} &bull; <span class="font-mono-tabular">${Number(user.xp || 0)} XP</span> &bull; Streak ${Number(user.streakDays || 1)} hari
          </div>
        </div>
      </div>

      <div class="app-header-right">
        <button type="button" class="bk-btn bk-btn--secondary bk-btn--icon" id="navbar-theme-btn" title="Ganti Tema Warna" aria-label="Ganti Tema">
          ${icon('palette', 18)}
        </button>

        <button type="button" class="bk-btn bk-btn--secondary bk-btn--icon" id="navbar-notif-btn" title="Notifikasi" aria-label="Notifikasi" style="position:relative;">
          ${icon('bell', 18)}
          ${unreadCount > 0 ? `<span style="position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;border-radius:999px;background:#ef4444;color:#fff;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;padding:0 4px;">${unreadCount > 9 ? '9+' : unreadCount}</span>` : ''}
        </button>

        <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="navbar-profile-btn" style="padding:0.25rem 0.5rem;">
          ${renderThemedAvatar({
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            profileThemeId: user.activeProfileTheme,
            size: 32,
          })}
          <span class="truncate" style="max-width:110px;font-size:0.82rem;">${escapeHtml(user.displayName || 'Pelajar')}</span>
        </button>

        ${activePopover === 'theme' ? `
          <div class="bk-popover bk-surface" style="width:220px;" id="theme-popover">
            <div class="bk-text-muted" style="font-size:0.72rem;font-weight:700;padding:0.35rem 0.5rem;">Pilih Tema Tampilan</div>
            <div class="bk-stack" style="gap:0.25rem;margin-top:0.25rem;">
              ${APP_CONFIG.themes.map((t) => `
                <button type="button" class="bk-btn ${state.theme === t.id ? 'bk-btn--primary' : 'bk-btn--ghost'} bk-btn--sm" data-pick-theme="${t.id}" style="justify-content:space-between;width:100%;">
                  <span>${escapeHtml(t.label)}</span>
                  ${state.theme === t.id ? icon('check', 14) : ''}
                </button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${activePopover === 'notifications' ? `
          <div class="bk-popover bk-surface" style="width:min(340px, 90vw);max-height:400px;overflow-y:auto;" id="notif-popover">
            <div class="bk-between" style="padding:0.35rem 0.5rem 0.6rem;border-bottom:1px solid var(--border-hairline);">
              <strong style="font-size:0.86rem;">Notifikasi (${unreadCount} baru)</strong>
              <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="close-popover-btn">${icon('x', 14)}</button>
            </div>
            <div class="bk-stack" style="gap:0.45rem;margin-top:0.5rem;">
              ${notifs.length === 0
                ? `<div class="bk-text-muted" style="padding:1rem;text-align:center;font-size:0.82rem;">Belum ada notifikasi.</div>`
                : notifs.slice(0, 15).map((n) => `
                  <button type="button" class="bk-card-elevated" data-read-notif="${escapeHtml(n.id)}" style="text-align:left;cursor:pointer;border-color:${n.read ? 'var(--border-hairline)' : 'rgba(56,189,248,0.4)'};padding:0.7rem;">
                    <div class="bk-between" style="gap:0.4rem;">
                      <strong style="font-size:0.8rem;">${escapeHtml(n.title)}</strong>
                      ${!n.read ? '<span style="width:8px;height:8px;border-radius:999px;background:#38bdf8;flex-shrink:0;"></span>' : ''}
                    </div>
                    <p class="bk-text-secondary" style="font-size:0.76rem;margin-top:0.25rem;line-height:1.45;">${escapeHtml(n.body)}</p>
                  </button>
                `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </header>
  `;
}

export function bindNavbarEvents(rootEl, rerenderShell) {
  rootEl.querySelector('#open-mobile-menu-btn')?.addEventListener('click', () => {
    setState({ mobileMenuOpen: true });
  });

  rootEl.querySelector('#navbar-profile-btn')?.addEventListener('click', () => {
    activePopover = null;
    navigateTo('profil');
  });

  rootEl.querySelector('#navbar-theme-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    activePopover = activePopover === 'theme' ? null : 'theme';
    rerenderShell();
  });

  rootEl.querySelector('#navbar-notif-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    activePopover = activePopover === 'notifications' ? null : 'notifications';
    rerenderShell();
  });

  rootEl.querySelector('#close-popover-btn')?.addEventListener('click', () => {
    activePopover = null;
    rerenderShell();
  });

  rootEl.querySelectorAll('[data-pick-theme]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const themeId = btn.getAttribute('data-pick-theme');
      activePopover = null;
      applyTheme(themeId);
      try {
        await updateProfile({ theme: themeId });
      } catch {
        // Keep local theme even if offline
      }
      rerenderShell();
    });
  });

  rootEl.querySelectorAll('[data-read-notif]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-read-notif');
      await markNotificationRead(id).catch(() => {});
      rerenderShell();
    });
  });
}
