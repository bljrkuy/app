/* Authentication & Google OAuth Client Controller */
import { api, clearStoredToken, getStoredToken, setStoredToken } from '/js/api-client.js';
import { applyTheme, setState, state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { escapeHtml } from '/js/format-text.js';

export async function fetchSession() {
  try {
    const res = await api.get('/api/auth/session');
    if (res.authenticated && res.user) {
      if (res.token && !getStoredToken()) {
        setStoredToken(res.token, true);
      }
      setState({
        user: res.user,
        privateInfo: res.privateInfo || null,
        needsEmailVerification: Boolean(res.needsEmailVerification),
      });
      if (res.user.theme) applyTheme(res.user.theme);
      return res;
    }
  } catch {
    // Session missing or expired
  }
  setState({ user: null, privateInfo: null, needsEmailVerification: false });
  return { authenticated: false, user: null };
}

export async function loginWithPassword({ identifier, password, rememberMe = true }) {
  const res = await api.post('/api/auth/login', { identifier, password, rememberMe });
  if (res.token) setStoredToken(res.token, rememberMe);
  setState({
    user: res.user,
    privateInfo: res.privateInfo || null,
    needsEmailVerification: Boolean(res.needsEmailVerification),
  });
  if (res.user?.theme) applyTheme(res.user.theme);
  return res;
}

export async function registerAccount({ displayName, username, email, password, confirmPassword }) {
  const res = await api.post('/api/auth/register', {
    displayName,
    username,
    email,
    password,
    confirmPassword,
  });
  if (res.token) setStoredToken(res.token, true);
  setState({
    user: res.user,
    privateInfo: res.privateInfo || null,
    needsEmailVerification: Boolean(res.needsEmailVerification),
  });
  return res;
}

export async function loginWithGoogleToken(credential) {
  const res = await api.post('/api/auth/google/token', { credential });
  if (res.token) setStoredToken(res.token, true);
  setState({
    user: res.user,
    privateInfo: res.privateInfo || null,
    needsEmailVerification: false,
  });
  return res;
}

export async function loginWithGoogleLocalDev(email, displayName) {
  const res = await api.post('/api/auth/google/local-dev', { email, displayName });
  if (res.token) setStoredToken(res.token, true);
  setState({
    user: res.user,
    privateInfo: res.privateInfo || null,
    needsEmailVerification: false,
  });
  return res;
}

export async function logoutAccount(redirectTo = '/login.html') {
  try {
    await api.post('/api/auth/logout', {});
  } catch {
    // Continue client cleanup
  }
  clearStoredToken();
  setState({ user: null, privateInfo: null, bootstrapped: false });
  window.location.href = redirectTo;
}

export async function verifyEmailToken(token) {
  return api.post('/api/auth/verify-email', { token });
}

export async function resendVerificationEmail() {
  return api.post('/api/auth/resend-verification', {});
}

export async function requestForgotPassword(email) {
  return api.post('/api/auth/forgot-password', { email });
}

export async function submitResetPassword(token, newPassword) {
  return api.post('/api/auth/reset-password', { token, newPassword });
}

export async function changePassword(newPassword) {
  return api.post('/api/auth/change-password', { newPassword });
}

export async function deleteOwnAccount() {
  const res = await api.delete('/api/auth/account');
  clearStoredToken();
  setState({ user: null, privateInfo: null, bootstrapped: false });
  return res;
}

export function isAdminUser(user = state.user) {
  if (!user) return false;
  return user.role === 'admin' || user.role === 'super_admin';
}

function loadGoogleIdentityScript() {
  return new Promise((resolve) => {
    if (window.google?.accounts?.id) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-gis-sdk="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.accounts?.id)));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.gisSdk = 'true';
    script.onload = () => resolve(Boolean(window.google?.accounts?.id));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export async function initGoogleAuthWidget({
  buttonEl,
  gisContainerEl,
  onSuccess,
  onError,
}) {
  let cfg = { enabled: false, clientId: '', localSimulationAvailable: true };
  try {
    cfg = await api.get('/api/auth/google/config');
  } catch {
    // Fallback to local dev mode if backend reachable
  }

  if (cfg.enabled && cfg.clientId) {
    const loaded = await loadGoogleIdentityScript();
    if (loaded && window.google?.accounts?.id) {
      window.google.accounts.id.initialize({
        client_id: cfg.clientId,
        callback: async (response) => {
          try {
            const res = await loginWithGoogleToken(response.credential);
            onSuccess(res);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Login Google gagal.');
          }
        },
      });
      if (gisContainerEl) {
        gisContainerEl.classList.remove('hidden');
        window.google.accounts.id.renderButton(gisContainerEl, {
          theme: 'outline',
          size: 'large',
          width: 380,
          text: 'continue_with',
          locale: 'id',
        });
        buttonEl?.classList.add('hidden');
        return;
      }
    }
  }

  // Fallback or Local Development Google Account Picker when GOOGLE_CLIENT_ID is not yet configured
  buttonEl?.addEventListener('click', () => {
    if (!cfg.localSimulationAvailable) {
      onError('GOOGLE_CLIENT_ID belum dikonfigurasi di server.');
      return;
    }
    openModal({
      title: 'Pilih Akun Google (Mode Lokal)',
      contentHtml: `
        <div class="bk-stack">
          <p class="bk-text-secondary" style="font-size:0.84rem;">
            <code>GOOGLE_CLIENT_ID</code> belum disetel pada <code>.env</code> server. Gunakan akun Google simulasi lokal di bawah atau masukkan email Google untuk pengujian penuh.
          </p>
          <button type="button" class="bk-btn bk-btn--secondary" data-quick-google="pelajar.demo@gmail.com|Pelajar Demo" style="justify-content:flex-start;">
            <span class="bk-badge">G</span>
            <span><strong>Pelajar Demo</strong> &bull; pelajar.demo@gmail.com</span>
          </button>
          <button type="button" class="bk-btn bk-btn--secondary" data-quick-google="tbs.takut.bgt.loh@gmail.com|Handi (CEO Admin)" style="justify-content:flex-start;">
            <span class="bk-badge bk-badge--amber">Admin</span>
            <span><strong>Handi (CEO Admin)</strong> &bull; tbs.takut.bgt.loh@gmail.com</span>
          </button>
          <form id="local-google-form" class="bk-stack" style="margin-top:0.4rem;">
            <div>
              <label class="bk-label" for="lg-email">Atau Masukkan Email Google Lain</label>
              <input id="lg-email" type="email" class="bk-input" placeholder="nama@gmail.com" required />
            </div>
            <div>
              <label class="bk-label" for="lg-name">Nama Tampilan</label>
              <input id="lg-name" type="text" class="bk-input" placeholder="Nama lengkapmu" />
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Lanjutkan dengan Google</button>
          </form>
        </div>
      `,
      onMount: (root) => {
        const submitGoogle = async (email, displayName) => {
          try {
            const res = await loginWithGoogleLocalDev(email, displayName);
            closeModal();
            onSuccess(res);
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
          }
        };

        root.querySelectorAll('[data-quick-google]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const [email, name] = btn.getAttribute('data-quick-google').split('|');
            submitGoogle(email, name);
          });
        });

        root.querySelector('#local-google-form')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const email = root.querySelector('#lg-email').value.trim();
          const name = root.querySelector('#lg-name').value.trim() || email.split('@')[0];
          if (!email) return;
          submitGoogle(email, escapeHtml(name));
        });
      },
    });
  });
}
