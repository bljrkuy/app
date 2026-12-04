/* App Sidebar & Mobile Drawer */
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { isAdminUser, logoutAccount } from '/js/auth.js';
import { navigateTo, ROUTES } from '/js/router.js';
import { setState, state } from '/js/session.js';
import { renderLogoHtml } from '/js/components/logo.js';
import { renderThemedAvatar } from '/js/components/themed-avatar.js';

function renderNavList(collapsed = false) {
  const isAdmin = isAdminUser(state.user);
  return ROUTES.filter((r) => !r.adminOnly || isAdmin)
    .map((item) => {
      const isActive = state.route === item.id;
      const cls = [
        'sidebar-link',
        isActive ? 'is-active' : '',
        item.adminOnly && !isActive ? 'sidebar-link--admin' : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `
        <button type="button" class="${cls}" data-route="${item.id}" title="${escapeHtml(item.label)}">
          ${icon(item.icon, 18)}
          ${collapsed ? '' : `<span>${escapeHtml(item.label)}</span>`}
        </button>
      `;
    })
    .join('');
}

export function renderSidebarHtml() {
  const collapsed = state.sidebarCollapsed;
  const user = state.user;
  const unreadNotifs = (state.notifications || []).filter((n) => !n.read).length;

  return `
    <aside class="app-sidebar ${collapsed ? 'is-collapsed' : ''}" id="desktop-sidebar">
      <div class="sidebar-header">
        ${collapsed ? '' : `<div class="bk-row" style="gap:0.5rem;">${renderLogoHtml('md')}</div>`}
        <button type="button" class="bk-btn bk-btn--ghost bk-btn--icon" id="toggle-collapse-btn" title="${collapsed ? 'Perluas Sidebar' : 'Kecilkan Sidebar'}">
          ${icon(collapsed ? 'chevronRight' : 'chevronLeft', 18)}
        </button>
      </div>

      ${!collapsed && user ? `
        <div style="padding:0.85rem 0.9rem;border-bottom:1px solid var(--border-hairline);">
          <div class="bk-row" style="gap:0.65rem;flex-wrap:nowrap;">
            ${renderThemedAvatar({
              displayName: user.displayName,
              avatarUrl: user.avatarUrl,
              profileThemeId: user.activeProfileTheme,
              size: 38,
            })}
            <div style="min-width:0;flex:1;">
              <div class="truncate" style="font-weight:700;font-size:0.86rem;">${escapeHtml(user.displayName)}</div>
              <div class="bk-text-muted truncate" style="font-size:0.72rem;">@${escapeHtml(user.username)} &bull; ${Number(user.xp || 0)} XP</div>
            </div>
          </div>
          ${unreadNotifs > 0 ? `<div class="bk-badge bk-badge--amber" style="margin-top:0.55rem;">${unreadNotifs} Notifikasi Baru</div>` : ''}
        </div>
      ` : ''}

      <nav class="sidebar-nav" aria-label="Menu Ruang Belajar">
        ${renderNavList(collapsed)}
      </nav>

      <div class="sidebar-footer">
        <button type="button" class="sidebar-link sidebar-link--danger" id="sidebar-logout-btn">
          ${icon('logOut', 18)}
          ${collapsed ? '' : '<span>Keluar Akun</span>'}
        </button>
      </div>
    </aside>

    ${state.mobileMenuOpen ? `
      <div class="mobile-drawer-backdrop" id="mobile-drawer-backdrop">
        <div class="mobile-drawer-panel">
          <div class="sidebar-header">
            ${renderLogoHtml('md')}
            <button type="button" class="bk-btn bk-btn--ghost bk-btn--icon" id="close-mobile-drawer-btn" aria-label="Tutup menu">
              ${icon('x', 18)}
            </button>
          </div>
          <nav class="sidebar-nav">${renderNavList(false)}</nav>
          <div class="sidebar-footer">
            <button type="button" class="sidebar-link sidebar-link--danger" id="mobile-logout-btn">
              ${icon('logOut', 18)}
              <span>Keluar Akun</span>
            </button>
          </div>
        </div>
      </div>
    ` : ''}
  `;
}

export function bindSidebarEvents(rootEl) {
  rootEl.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigateTo(btn.getAttribute('data-route'));
    });
  });

  rootEl.querySelector('#toggle-collapse-btn')?.addEventListener('click', () => {
    setState({ sidebarCollapsed: !state.sidebarCollapsed });
  });

  rootEl.querySelector('#close-mobile-drawer-btn')?.addEventListener('click', () => {
    setState({ mobileMenuOpen: false });
  });
  rootEl.querySelector('#mobile-drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'mobile-drawer-backdrop') {
      setState({ mobileMenuOpen: false });
    }
  });

  rootEl.querySelector('#sidebar-logout-btn')?.addEventListener('click', () => logoutAccount());
  rootEl.querySelector('#mobile-logout-btn')?.addEventListener('click', () => logoutAccount());
}
