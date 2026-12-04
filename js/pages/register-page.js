/* Register Page Controller (register.html) */
import {
  fetchSession,
  initGoogleAuthWidget,
  registerAccount,
} from '/js/auth.js';
import { initThemeFromStorage } from '/js/session.js';
import { showToast } from '/js/components/toast.js';
import { icon } from '/js/icons.js';

function showAlert(message, type = 'error') {
  const box = document.getElementById('register-alert');
  if (!box) return;
  box.className = type === 'success' ? 'auth-success-box' : 'auth-error-box';
  box.textContent = message;
}

function clearAlert() {
  const box = document.getElementById('register-alert');
  if (box) box.className = 'hidden';
}

async function initRegisterPage() {
  initThemeFromStorage();

  const sess = await fetchSession();
  if (sess.authenticated) {
    window.location.href = '/app.html';
    return;
  }

  const usernameInput = document.getElementById('reg-username');
  usernameInput?.addEventListener('input', () => {
    usernameInput.value = usernameInput.value.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32);
  });

  const pwInput = document.getElementById('reg-password');
  const toggleBtn = document.getElementById('toggle-reg-pw');
  let pwVisible = false;
  if (toggleBtn) {
    toggleBtn.innerHTML = icon('eye', 16);
    toggleBtn.addEventListener('click', () => {
      pwVisible = !pwVisible;
      pwInput.type = pwVisible ? 'text' : 'password';
      toggleBtn.innerHTML = icon(pwVisible ? 'eyeOff' : 'eye', 16);
    });
  }

  initGoogleAuthWidget({
    buttonEl: document.getElementById('google-register-btn'),
    gisContainerEl: document.getElementById('gis-reg-container'),
    onSuccess: () => {
      showToast('Akun Google berhasil terdaftar!', 'success');
      window.location.href = '/app.html';
    },
    onError: (msg) => showAlert(msg, 'error'),
  });

  const form = document.getElementById('register-form');
  const submitBtn = document.getElementById('register-submit-btn');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearAlert();

    const displayName = document.getElementById('reg-name').value.trim();
    const username = document.getElementById('reg-username').value.trim().toLowerCase();
    const email = document.getElementById('reg-email').value.trim().toLowerCase();
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm').value;

    if (displayName.length < 2) {
      showAlert('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      showAlert('Username wajib 3–32 karakter (huruf kecil, angka, titik, garis bawah, strip).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showAlert('Alamat email tidak valid.');
      return;
    }
    if (password.length < 6) {
      showAlert('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      showAlert('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Mendaftarkan akun...';
    try {
      await registerAccount({ displayName, username, email, password, confirmPassword });
      showToast('Pendaftaran berhasil! Selamat datang di BelajarKuy.', 'success');
      window.location.href = '/app.html';
    } catch (err) {
      showAlert(err instanceof Error ? err.message : 'Gagal mendaftarkan akun.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Buat Akun Sekarang';
    }
  });
}

initRegisterPage();
