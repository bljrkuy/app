/* Main Application Entry Orchestrator (app.html) */
import { fetchSession, isAdminUser, logoutAccount, resendVerificationEmail, verifyEmailToken } from './auth.js';
import { bootstrapWorkspace } from './database.js';
import { escapeHtml } from './format-text.js';
import { icon } from './icons.js';
import { syncRouteFromHash } from './router.js';
import { initThemeFromStorage, setState, state, subscribe } from './session.js';
import { renderLogoHtml } from './components/logo.js';
import { bindNavbarEvents, renderNavbarHtml } from './components/navbar.js';
import { startFloatingNotifications, stopFloatingNotifications } from './components/notifications.js';
import { bindSidebarEvents, renderSidebarHtml } from './components/sidebar.js';
import { showToast } from './components/toast.js';

import { mountAdmin, renderAdminHtml } from './features/admin.js';
import { mountAiTutor, renderAiTutorHtml } from './features/ai-tutor.js';
import { mountAnalytics, renderAnalyticsHtml } from './features/analytics.js';
import { mountCertificates, renderCertificatesHtml } from './features/certificates.js';
import { mountCommunity, renderCommunityHtml } from './features/community.js';
import { mountDashboard, renderDashboardHtml } from './features/dashboard.js';
import { mountDebate, renderDebateHtml } from './features/debate.js';
import { mountLeaderboard, renderLeaderboardHtml } from './features/leaderboard.js';
import { mountLearning, renderLearningHtml } from './features/learning.js';
import { mountOnboardingGate, renderOnboardingGateHtml } from './features/onboarding.js';
import { mountProfile, mountSettings, renderProfileHtml, renderSettingsHtml } from './features/profile.js';
import { mountQuiz, renderQuizHtml } from './features/quiz.js';
import { mountReview, renderReviewHtml } from './features/review.js';
import { mountScheduler, renderSchedulerHtml } from './features/scheduler.js';
import { mountVault, renderVaultHtml } from './features/vault.js';

const appRoot = document.getElementById('app-root');
let currentRoute = null;
let currentCleanup = null;
let shellMounted = false;
let lastSidebarKey = '';
let lastHeaderKey = '';

const ROUTE_HANDLERS = {
  beranda: { render: renderDashboardHtml, mount: mountDashboard },
  belajar: { render: renderLearningHtml, mount: mountLearning },
  'ai-tutor': { render: renderAiTutorHtml, mount: mountAiTutor },
  'knowledge-vault': { render: renderVaultHtml, mount: mountVault },
  kuis: { render: renderQuizHtml, mount: mountQuiz },
  jadwal: { render: renderSchedulerHtml, mount: mountScheduler },
  debate: { render: renderDebateHtml, mount: mountDebate },
  analisis: { render: renderAnalyticsHtml, mount: mountAnalytics },
  komunitas: { render: renderCommunityHtml, mount: mountCommunity },
  leaderboard: { render: renderLeaderboardHtml, mount: mountLeaderboard },
  sertifikat: { render: renderCertificatesHtml, mount: mountCertificates },
  review: { render: renderReviewHtml, mount: mountReview },
  profil: { render: renderProfileHtml, mount: mountProfile },
  pengaturan: { render: renderSettingsHtml, mount: mountSettings },
  admin: { render: renderAdminHtml, mount: mountAdmin },
};

function renderEmailVerificationGate() {
  const email = state.privateInfo?.email || '';
  appRoot.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:1.5rem;">
      <div class="bk-card bk-stack" style="max-width:480px;width:100%;padding:1.75rem;text-align:center;">
        <div style="margin:0 auto;">${renderLogoHtml('md')}</div>
        <h2 style="font-size:1.35rem;">Verifikasi Email Kamu</h2>
        <p class="bk-text-secondary" style="font-size:0.86rem;line-height:1.6;">
          Sebelum masuk ke ruang belajar, verifikasi email <strong>${escapeHtml(email || 'akunmu')}</strong> terlebih dahulu.
        </p>
        <form id="ev-form" class="bk-stack" style="text-align:left;">
          <div>
            <label class="bk-label" for="ev-token">Token Verifikasi Email</label>
            <input id="ev-token" class="bk-input" placeholder="Tempel token verifikasi dari email / log server..." required />
          </div>
          <button type="submit" class="bk-btn bk-btn--primary">Verifikasi Email</button>
        </form>
        <div class="bk-between" style="padding-top:0.5rem;">
          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="ev-resend">Kirim Ulang Token</button>
          <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="ev-logout">Keluar</button>
        </div>
        <div id="ev-dev-hint" class="bk-text-muted" style="font-size:0.75rem;"></div>
      </div>
    </div>
  `;

  appRoot.querySelector('#ev-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await verifyEmailToken(appRoot.querySelector('#ev-token').value.trim());
      setState({ needsEmailVerification: false });
      showToast('Email berhasil diverifikasi!', 'success');
      await enterMainWorkspace();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Token verifikasi tidak valid.', 'error');
    }
  });

  appRoot.querySelector('#ev-resend')?.addEventListener('click', async () => {
    try {
      const res = await resendVerificationEmail();
      if (res.devVerifyToken) {
        const inp = appRoot.querySelector('#ev-token');
        if (inp) inp.value = res.devVerifyToken;
        appRoot.querySelector('#ev-dev-hint').textContent = `Mode lokal: token verifikasi otomatis diisi (${res.devVerifyToken}).`;
      }
      showToast('Tautan / token verifikasi baru dikirim.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengirim ulang verifikasi.', 'error');
    }
  });

  appRoot.querySelector('#ev-logout')?.addEventListener('click', () => logoutAccount());
}

function updateShellAndRoute() {
  if (!shellMounted) {
    appRoot.innerHTML = `
      <div class="app-shell">
        <div id="shell-sidebar-slot"></div>
        <div class="app-main-col">
          <div id="shell-navbar-slot"></div>
          <main class="app-content" id="workspace-view"></main>
        </div>
      </div>
    `;
    shellMounted = true;
    currentRoute = null;
    lastSidebarKey = '';
    lastHeaderKey = '';
  }

  const user = state.user || {};
  const unread = (state.notifications || []).filter((n) => !n.read).length;
  const sidebarKey = `${state.route}|${state.sidebarCollapsed}|${state.mobileMenuOpen}|${user.uid}|${user.xp}|${user.displayName}|${user.activeProfileTheme}|${user.role}|${unread}`;
  const headerKey = `${state.route}|${state.theme}|${user.xp}|${user.streakDays}|${user.displayName}|${user.activeProfileTheme}|${unread}`;

  const sidebarSlot = appRoot.querySelector('#shell-sidebar-slot');
  if (sidebarSlot && sidebarKey !== lastSidebarKey) {
    lastSidebarKey = sidebarKey;
    sidebarSlot.innerHTML = renderSidebarHtml();
    bindSidebarEvents(sidebarSlot);
  }

  const rerenderNavbar = () => {
    const navSlot = appRoot.querySelector('#shell-navbar-slot');
    if (!navSlot) return;
    navSlot.innerHTML = renderNavbarHtml();
    bindNavbarEvents(navSlot, rerenderNavbar);
  };

  if (headerKey !== lastHeaderKey) {
    lastHeaderKey = headerKey;
    rerenderNavbar();
  }

  let routeId = state.route || 'beranda';
  if (routeId === 'admin' && !isAdminUser(state.user)) routeId = 'beranda';

  if (currentRoute !== routeId) {
    if (typeof currentCleanup === 'function') {
      try { currentCleanup(); } catch {}
      currentCleanup = null;
    }
    currentRoute = routeId;
    const viewEl = appRoot.querySelector('#workspace-view');
    const handler = ROUTE_HANDLERS[routeId] || ROUTE_HANDLERS.beranda;
    if (viewEl && handler) {
      viewEl.innerHTML = handler.render();
      const maybeCleanup = handler.mount(viewEl);
      if (typeof maybeCleanup === 'function') currentCleanup = maybeCleanup;
    }
  }
}

async function enterMainWorkspace() {
  await bootstrapWorkspace();

  if (!state.user?.onboardingCompleted) {
    shellMounted = false;
    appRoot.innerHTML = renderOnboardingGateHtml();
    mountOnboardingGate(appRoot, () => {
      updateShellAndRoute();
      startFloatingNotifications();
    });
    return;
  }

  const initialRoute = syncRouteFromHash();
  setState({ route: initialRoute });
  updateShellAndRoute();
  startFloatingNotifications();
}

async function initApp() {
  initThemeFromStorage();
  const sess = await fetchSession();
  if (!sess.authenticated || !sess.user) {
    window.location.href = './login.html';
    return;
  }

  if (sess.needsEmailVerification) {
    renderEmailVerificationGate();
    return;
  }

  await enterMainWorkspace();

  subscribe(() => {
    if (shellMounted && state.user?.onboardingCompleted) {
      updateShellAndRoute();
    }
  });

  window.addEventListener('hashchange', () => {
    const nextRoute = syncRouteFromHash();
    if (nextRoute !== state.route) {
      setState({ route: nextRoute, mobileMenuOpen: false });
    }
  });

  window.addEventListener('beforeunload', () => {
    stopFloatingNotifications();
    if (typeof currentCleanup === 'function') {
      try { currentCleanup(); } catch {}
    }
  });
}

initApp().catch((err) => {
  appRoot.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;">
      <div class="bk-card bk-stack" style="max-width:440px;text-align:center;">
        <div class="bk-text-cyan">${icon('sparkles', 28)}</div>
        <h2>Gagal Memuat Aplikasi</h2>
        <p class="bk-text-secondary" style="font-size:0.86rem;">${escapeHtml(err instanceof Error ? err.message : 'Terjadi kendala saat menghubungkan ke server lokal.')}</p>
        <a href="./login.html" class="bk-btn bk-btn--primary">Kembali ke Halaman Masuk</a>
      </div>
    </div>
  `;
});
