/* Login Page Controller (login.html) */
import {
  fetchSession,
  initGoogleAuthWidget,
  loginWithPassword,
  requestForgotPassword,
  submitResetPassword,
  verifyEmailToken,
} from '/js/auth.js';
import { initThemeFromStorage } from '/js/session.js';
import { escapeHtml } from '/js/format-text.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { showToast } from '/js/components/toast.js';
import { icon } from '/js/icons.js';

function showAlert(message, type = 'error') {
  const box = document.getElementById('login-alert');
  if (!box) return;
  box.className = type === 'success' ? 'auth-success-box' : 'auth-error-box';
  box.textContent = message;
}

function clearAlert() {
  const box = document.getElementById('login-alert');
  if (box) box.className = 'hidden';
}

function openForgotPasswordModal() {
  openModal({
    title: 'Lupa Kata Sandi',
    contentHtml: `
      <form id="forgot-pw-form" class="bk-stack">
        <p class="bk-text-secondary" style="font-size:0.84rem;">
          Masukkan alamat email akun BelajarKuy yang terdaftar untuk membuat tautan reset kata sandi.
        </p>
        <div>
          <label class="bk-label" for="forgot-email">Alamat Email</label>
          <input id="forgot-email" type="email" class="bk-input" placeholder="nama@email.com" required />
        </div>
        <div id="forgot-result" class="hidden"></div>
        <button type="submit" class="bk-btn bk-btn--primary" id="forgot-submit-btn">Kirim Instruksi Reset</button>
      </form>
    `,
    onMount: (root) => {
      root.querySelector('#forgot-pw-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = root.querySelector('#forgot-email').value.trim();
        const btn = root.querySelector('#forgot-submit-btn');
        const resBox = root.querySelector('#forgot-result');
        btn.disabled = true;
        btn.textContent = 'Memproses...';
        try {
          const res = await requestForgotPassword(email);
          resBox.className = 'auth-success-box';
          resBox.innerHTML = `${escapeHtml(res.message)}${
            res.devResetToken
              ? `<div style="margin-top:0.5rem;"><a href="/login.html?reset=${encodeURIComponent(res.devResetToken)}" class="bk-text-cyan" style="font-weight:700;text-decoration:underline;">Buka Reset Token Lokal Sekarang</a></div>`
              : ''
          }`;
        } catch (err) {
          resBox.className = 'auth-error-box';
          resBox.textContent = err instanceof Error ? err.message : 'Gagal memproses permintaan.';
        } finally {
          btn.disabled = false;
          btn.textContent = 'Kirim Instruksi Reset';
        }
      });
    },
  });
}

function openResetPasswordModal(resetToken) {
  openModal({
    title: 'Atur Ulang Kata Sandi Baru',
    contentHtml: `
      <form id="reset-pw-form" class="bk-stack">
        <div>
          <label class="bk-label" for="reset-new-pw">Kata Sandi Baru (min. 6 karakter)</label>
          <input id="reset-new-pw" type="password" class="bk-input" minlength="6" required />
        </div>
        <button type="submit" class="bk-btn bk-btn--primary" id="reset-submit-btn">Simpan Kata Sandi Baru</button>
      </form>
    `,
    onMount: (root) => {
      root.querySelector('#reset-pw-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pw = root.querySelector('#reset-new-pw').value;
        try {
          const res = await submitResetPassword(resetToken, pw);
          closeModal();
          showAlert(res.message || 'Kata sandi berhasil diperbarui. Silakan masuk.', 'success');
          showToast('Kata sandi diperbarui!', 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Token reset tidak valid.', 'error');
        }
      });
    },
  });
}

async function initLoginPage() {
  initThemeFromStorage();

  const sess = await fetchSession();
  if (sess.authenticated) {
    window.location.href = '/app.html';
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const verifyTok = params.get('verify');
  const resetTok = params.get('reset');

  if (verifyTok) {
    try {
      await verifyEmailToken(verifyTok);
      showAlert('Email berhasil diverifikasi! Silakan masuk dengan akunmu.', 'success');
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Verifikasi email gagal.', 'error');
    }
  }

  if (resetTok) {
    openResetPasswordModal(resetTok);
  }

  // Toggle Password Visibility
  const pwInput = document.getElementById('login-password');
  const toggleBtn = document.getElementById('toggle-password-btn');
  let pwVisible = false;
  if (toggleBtn) {
    toggleBtn.innerHTML = icon('eye', 16);
    toggleBtn.addEventListener('click', () => {
      pwVisible = !pwVisible;
      pwInput.type = pwVisible ? 'text' : 'password';
      toggleBtn.innerHTML = icon(pwVisible ? 'eyeOff' : 'eye', 16);
    });
  }

  document.getElementById('open-forgot-btn')?.addEventListener('click', openForgotPasswordModal);

  // Google Sign-In
  initGoogleAuthWidget({
    buttonEl: document.getElementById('google-login-btn'),
    gisContainerEl: document.getElementById('gis-button-container'),
    onSuccess: () => {
      showToast('Berhasil masuk dengan Google!', 'success');
      window.location.href = '/app.html';
    },
    onError: (msg) => showAlert(msg, 'error'),
  });

  // Standard Email/Username Login
  const form = document.getElementById('login-form');
  const submitBtn = document.getElementById('login-submit-btn');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();
    const identifier = document.getElementById('login-identifier').value.trim();
    const password = document.getElementById('login-password').value;
    const rememberMe = document.getElementById('login-remember').checked;

    if (!identifier || !password) {
      showAlert('Email atau username dan kata sandi wajib diisi.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Memeriksa akun...';
    try {
      await loginWithPassword({ identifier, password, rememberMe });
      window.location.href = '/app.html';
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Masuk ke BelajarKuy';
    }
  });
}

initLoginPage();
