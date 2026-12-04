/* Top-Left Wavy Floating Notifications: CEO Daily Greeting (4x/day, 3s) & Instagram Follow Prompt (5s, hidden for Admin) */
import { APP_CONFIG } from '../../config/app-config.js';
import { escapeHtml } from '../format-text.js';
import { icon } from '../icons.js';
import { playLearningSound } from '../sound.js';
import { isAdminUser } from '../auth.js';
import { state } from '../session.js';

const CEO_GREETING_STORAGE_KEY = 'bkuy_ceo_greeting_v1';
const FOLLOW_DISMISS_SESSION_KEY = 'bkuy_ig_prompt_dismissed';

let followInitialTimer = null;
let followIntervalTimer = null;
let ceoActiveTimer = null;
let igActiveTimer = null;
let ceoInitializedForUid = null;

function getTimeSlotInfo(date = new Date()) {
  const hr = date.getHours();
  if (hr >= 4 && hr <= 10) return { slot: 'pagi', label: 'Selamat pagi' };
  if (hr >= 11 && hr <= 14) return { slot: 'siang', label: 'Selamat siang' };
  if (hr >= 15 && hr <= 18) return { slot: 'sore', label: 'Selamat sore' };
  return { slot: 'malam', label: 'Selamat malam' };
}

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function renderFloatingNotif(html) {
  const root = document.getElementById('floating-notif-root');
  if (root) root.innerHTML = html;
}

function clearFloatingNotif() {
  const root = document.getElementById('floating-notif-root');
  if (root) root.innerHTML = '';
}

export function triggerCeoGreetingIfDue() {
  const user = state.user;
  if (!user || ceoInitializedForUid === user.uid) return;
  ceoInitializedForUid = user.uid;

  const { slot, label } = getTimeSlotInfo();
  const todayKey = getLocalDateKey();

  try {
    const raw = window.localStorage.getItem(CEO_GREETING_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const shownSlots = parsed && parsed.date === todayKey && Array.isArray(parsed.slots) ? parsed.slots : [];
    if (shownSlots.includes(slot)) return;

    const updatedSlots = [...shownSlots.slice(0, 3), slot];
    window.localStorage.setItem(CEO_GREETING_STORAGE_KEY, JSON.stringify({ date: todayKey, slots: updatedSlots }));
  } catch {
    // Allow showing once if localStorage blocked
  }

  const handle = user.username || (user.displayName || 'pelajar').toLowerCase().replace(/\s+/g, '');
  playLearningSound('soft_notif', user.soundEnabled !== false);

  renderFloatingNotif(`
    <div class="bk-top-notif" id="ceo-greeting-card" role="status" style="border-color:rgba(56,189,248,0.4);">
      <div style="padding:0.9rem 1rem;">
        <div class="bk-row" style="align-items:flex-start;gap:0.75rem;flex-wrap:nowrap;">
          <div style="width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${icon(slot === 'malam' ? 'moon' : 'sun', 20)}
          </div>
          <div style="flex:1;min-width:0;">
            <div class="bk-between" style="gap:0.4rem;">
              <span class="bk-text-cyan" style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">Sapaan CEO BKUY!</span>
              <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="close-floating-notif" style="padding:0.15rem;" aria-label="Tutup sapaan">
                ${icon('x', 14)}
              </button>
            </div>
            <p style="font-size:0.86rem;font-weight:700;margin-top:0.2rem;">${escapeHtml(label)}, @${escapeHtml(handle)}!</p>
            <p class="bk-text-secondary" style="font-size:0.8rem;margin-top:0.1rem;">Semangat belajar!</p>
            <p class="bk-text-muted" style="font-size:0.74rem;margin-top:0.35rem;font-style:italic;">&mdash; salam hangat, ${escapeHtml(APP_CONFIG.ceoGreetingName)}</p>
          </div>
        </div>
      </div>
      <div class="bk-top-notif-bar-track">
        <div class="bk-top-notif-bar-fill bk-top-notif-bar-fill--ceo" style="--countdown-sec:3s;"></div>
      </div>
    </div>
  `);

  document.getElementById('close-floating-notif')?.addEventListener('click', () => {
    window.clearTimeout(ceoActiveTimer);
    clearFloatingNotif();
  });

  ceoActiveTimer = window.setTimeout(() => {
    clearFloatingNotif();
  }, 3000);
}

function showInstagramPrompt() {
  const user = state.user;
  if (!user || isAdminUser(user)) return;
  try {
    if (window.sessionStorage.getItem(FOLLOW_DISMISS_SESSION_KEY) === '1') return;
  } catch {
    // Ignore storage block
  }

  playLearningSound('soft_notif', user.soundEnabled !== false);

  renderFloatingNotif(`
    <div class="bk-top-notif" id="ig-follow-card" role="complementary" style="border-color:rgba(236,72,153,0.4);">
      <div style="padding:0.9rem 1rem;">
        <div class="bk-row" style="align-items:flex-start;gap:0.75rem;flex-wrap:nowrap;">
          <div style="width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#f59e0b,#ec4899,#6366f1);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;">
            ${icon('instagram', 20)}
          </div>
          <div style="flex:1;min-width:0;">
            <div class="bk-between" style="gap:0.4rem;">
              <strong style="font-size:0.82rem;">Follow Resmi BKUY!</strong>
              <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="dismiss-ig-notif" style="padding:0.15rem;" aria-label="Tutup promo follow">
                ${icon('x', 14)}
              </button>
            </div>
            <p class="bk-text-secondary" style="font-size:0.78rem;margin-top:0.2rem;line-height:1.4;">
              Dapatkan info update fitur, tips belajar, dan pengumuman lomba terbaru:
            </p>
            <div class="bk-row" style="margin-top:0.5rem;gap:0.4rem;">
              ${APP_CONFIG.instagramHandles.map((ig) => `
                <a href="${escapeHtml(ig.url)}" target="_blank" rel="noopener noreferrer" class="bk-btn bk-btn--secondary bk-btn--sm" style="font-size:0.72rem;border-color:rgba(236,72,153,0.35);">
                  ${icon('instagram', 12)}
                  <span>${escapeHtml(ig.handle)}</span>
                </a>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
      <div class="bk-top-notif-bar-track">
        <div class="bk-top-notif-bar-fill" style="--countdown-sec:5s;"></div>
      </div>
    </div>
  `);

  document.getElementById('dismiss-ig-notif')?.addEventListener('click', () => {
    window.clearTimeout(igActiveTimer);
    try {
      window.sessionStorage.setItem(FOLLOW_DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore
    }
    clearFloatingNotif();
  });

  igActiveTimer = window.setTimeout(() => {
    clearFloatingNotif();
  }, 5000);
}

export function startFloatingNotifications() {
  stopFloatingNotifications();
  const user = state.user;
  if (!user) return;

  triggerCeoGreetingIfDue();

  if (!isAdminUser(user)) {
    followInitialTimer = window.setTimeout(() => {
      showInstagramPrompt();
      followIntervalTimer = window.setInterval(showInstagramPrompt, 240_000); // 4 menit sekali
    }, 15_000);
  }
}

export function stopFloatingNotifications() {
  window.clearTimeout(followInitialTimer);
  window.clearInterval(followIntervalTimer);
  window.clearTimeout(ceoActiveTimer);
  window.clearTimeout(igActiveTimer);
}
