/* Profil & Kartu Pelajar + 17-Theme Profile Shop + Pengaturan (Themes, Sound, Privacy, Password, Export, Delete) */
import { APP_CONFIG } from '/config/app-config.js';
import { changePassword, deleteOwnAccount, isAdminUser } from '/js/auth.js';
import {
  equipOrBuyProfileTheme,
  exportAllPersonalData,
  updatePrivateInfo,
  updateProfile,
} from '/js/database.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { BADGE_CATALOG } from '/js/levels.js';
import { PROFILE_THEMES } from '/js/profile-themes.js';
import { applyTheme, state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { downloadStudentCardPng, renderStudentCardHtml, STUDENT_CARD_PRESETS } from '/js/components/student-card.js';
import { showToast } from '/js/components/toast.js';
import { hydrateThemeCanvases } from '/js/features/theme-canvas.js';

export function renderProfileHtml() {
  return `<div id="profile-module-root"></div>`;
}

export function mountProfile(containerEl) {
  const root = containerEl.querySelector('#profile-module-root');
  let cardPreset = 'navy';

  const render = () => {
    const user = state.user || {};
    const priv = state.privateInfo || {};
    const owned = new Set(user.ownedProfileThemes || ['default']);
    const isAdmin = isAdminUser(user);
    const earned = new Set(user.badges || []);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Digital Student Card + Edit Profile -->
        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <div class="bk-between">
              <h2 style="font-size:1.2rem;">Kartu Pelajar Digital Resmi</h2>
              <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" id="prof-dl-card">
                ${icon('download', 14)}<span>Unduh PNG</span>
              </button>
            </div>
            ${renderStudentCardHtml(user, cardPreset, priv)}
            <div class="bk-row" style="gap:0.4rem;">
              ${STUDENT_CARD_PRESETS.map((p) => `
                <button type="button" data-card-preset="${p.id}" class="bk-btn bk-btn--sm ${cardPreset === p.id ? 'bk-btn--primary' : 'bk-btn--secondary'}">
                  ${escapeHtml(p.label)}
                </button>
              `).join('')}
            </div>
          </div>

          <form id="prof-edit-form" class="bk-card bk-stack" style="gap:0.75rem;">
            <h3 style="font-size:1.1rem;">Edit Identitas Pelajar</h3>
            <div class="bk-grid-2">
              <div>
                <label class="bk-label" for="pe-name">Nama Tampilan</label>
                <input id="pe-name" class="bk-input" value="${escapeHtml(user.displayName || '')}" required />
              </div>
              <div>
                <label class="bk-label" for="pe-uname">Username</label>
                <input id="pe-uname" class="bk-input" value="${escapeHtml(user.username || '')}" required />
              </div>
            </div>
            <div class="bk-grid-2">
              <div>
                <label class="bk-label" for="pe-edu">Jenjang</label>
                <select id="pe-edu" class="bk-select">
                  ${APP_CONFIG.educationLevels.map((l) => `<option value="${escapeHtml(l)}" ${user.educationLevel === l ? 'selected' : ''}>${escapeHtml(l)}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="bk-label" for="pe-grade">Kelas / Semester</label>
                <input id="pe-grade" class="bk-input" value="${escapeHtml(user.gradeOrSemester || '')}" />
              </div>
            </div>
            <div class="bk-grid-2">
              <div>
                <label class="bk-label" for="pe-city">Kota / Domisili</label>
                <input id="pe-city" class="bk-input" value="${escapeHtml(user.city || '')}" />
              </div>
              <div>
                <label class="bk-label" for="pe-avatar">URL Foto Profil (Opsional)</label>
                <input id="pe-avatar" class="bk-input" value="${escapeHtml(user.avatarUrl || '')}" placeholder="https://..." />
              </div>
            </div>
            <div>
              <label class="bk-label" for="pe-bio">Bio Singkat</label>
              <textarea id="pe-bio" class="bk-textarea" rows="2">${escapeHtml(user.bio || '')}</textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Simpan Perubahan Profil</button>
          </form>
        </div>

        <!-- 17-Theme Profile Artwork Shop -->
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <div>
              <h3 style="font-size:1.15rem;">Toko Tema Profil BKUY! (17 Karya Seni Kanvas)</h3>
              <p class="bk-text-muted" style="font-size:0.8rem;">
                ${isAdmin ? 'Akses Admin: Semua tema gratis terbuka langsung.' : `XP Kamu: ${Number(user.xp || 0)} XP — Gunakan XP untuk membuka bingkai & karya seni eksklusif.`}
              </p>
            </div>
          </div>

          <div class="bk-grid-3">
            ${PROFILE_THEMES.map((t) => {
              const isOwned = isAdmin || owned.has(t.id);
              const isActive = (user.activeProfileTheme || 'default') === t.id;
              return `
                <div class="bk-card-elevated bk-stack" style="gap:0.55rem;padding:0.75rem;border-color:${isActive ? 'var(--accent-secondary)' : 'var(--border-hairline)'};">
                  <canvas data-theme-canvas="${escapeHtml(t.id)}" data-theme-mode="card" style="width:100%;height:90px;border-radius:0.75rem;display:block;"></canvas>
                  <div class="bk-between">
                    <div>
                      <strong style="font-size:0.86rem;display:block;">${escapeHtml(t.name)}</strong>
                      <span class="bk-text-muted" style="font-size:0.71rem;">${escapeHtml(t.subtitle)}</span>
                    </div>
                    <span class="bk-badge font-mono-tabular">${isOwned ? 'Dimiliki' : `${t.priceXp} XP`}</span>
                  </div>
                  <button type="button" data-buy-theme="${escapeHtml(t.id)}" class="bk-btn bk-btn--sm ${isActive ? 'bk-btn--primary' : 'bk-btn--secondary'}" ${isActive ? 'disabled' : ''}>
                    ${isActive ? 'Sedang Dipakai' : isOwned ? 'Pasang Tema' : `Buka (${t.priceXp} XP)`}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Badges -->
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Lencana Pencapaian (${earned.size}/${BADGE_CATALOG.length})</h3>
          <div class="bk-grid-3">
            ${BADGE_CATALOG.map((b) => {
              const has = earned.has(b.id);
              return `
                <div class="bk-card-elevated" style="opacity:${has ? '1' : '0.55'};">
                  <div class="bk-between" style="margin-bottom:0.35rem;">
                    <strong style="font-size:0.86rem;">${escapeHtml(b.title)}</strong>
                    <span class="bk-badge ${has ? 'bk-badge--emerald' : ''}">${has ? '✓' : '🔒'}</span>
                  </div>
                  <p class="bk-text-muted" style="font-size:0.76rem;">${escapeHtml(b.description)}</p>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;

    hydrateThemeCanvases(root);

    root.querySelectorAll('[data-card-preset]').forEach((b) => {
      b.addEventListener('click', () => { cardPreset = b.getAttribute('data-card-preset'); render(); });
    });

    root.querySelector('#prof-dl-card')?.addEventListener('click', () => downloadStudentCardPng(user, cardPreset));

    root.querySelector('#prof-edit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await updateProfile({
          displayName: root.querySelector('#pe-name').value.trim(),
          username: root.querySelector('#pe-uname').value.trim(),
          educationLevel: root.querySelector('#pe-edu').value,
          gradeOrSemester: root.querySelector('#pe-grade').value.trim(),
          city: root.querySelector('#pe-city').value.trim(),
          avatarUrl: root.querySelector('#pe-avatar').value.trim(),
          bio: root.querySelector('#pe-bio').value.trim(),
        });
        showToast('Profil pelajar diperbarui!', 'success');
        render();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui profil.', 'error');
      }
    });

    root.querySelectorAll('[data-buy-theme]').forEach((b) => {
      b.addEventListener('click', async () => {
        try {
          await equipOrBuyProfileTheme(b.getAttribute('data-buy-theme'));
          showToast('Tema profil berhasil diterapkan!', 'success');
          render();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'XP belum cukup untuk membuka tema ini.', 'error');
        }
      });
    });
  };

  render();
}

export function renderSettingsHtml() {
  return `<div id="settings-module-root"></div>`;
}

export function mountSettings(containerEl) {
  const root = containerEl.querySelector('#settings-module-root');

  const render = () => {
    const user = state.user || {};
    const priv = state.privateInfo || {};

    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-card bk-stack">
          <h2 style="font-size:1.25rem;">Tema Warna Aplikasi</h2>
          <div class="bk-grid-4">
            ${APP_CONFIG.themes.map((t) => `
              <button type="button" data-set-theme="${t.id}" class="bk-card-elevated" style="cursor:pointer;text-align:left;border-color:${state.theme === t.id ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${state.theme === t.id ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                <span style="display:inline-block;width:16px;height:16px;border-radius:999px;background:${t.swatch};margin-bottom:0.4rem;"></span>
                <strong style="display:block;font-size:0.88rem;">${escapeHtml(t.label)}</strong>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Preferensi Audio &amp; Privasi</h3>
            <label class="bk-card-elevated bk-between" style="cursor:pointer;">
              <div>
                <strong style="font-size:0.88rem;">Efek Suara Belajar Halus</strong>
                <div class="bk-text-muted" style="font-size:0.75rem;">Bunyi lembut saat klaim XP, naik level, &amp; notifikasi</div>
              </div>
              <input type="checkbox" id="set-sound" ${user.soundEnabled !== false ? 'checked' : ''} style="width:18px;height:18px;" />
            </label>
            <label class="bk-card-elevated bk-between" style="cursor:pointer;">
              <div>
                <strong style="font-size:0.88rem;">Sembunyikan Identitas di Leaderboard</strong>
                <div class="bk-text-muted" style="font-size:0.75rem;">Menampilkan nama inisial pada papan peringkat publik</div>
              </div>
              <input type="checkbox" id="set-privacy" ${user.hidePublicIdentity ? 'checked' : ''} style="width:18px;height:18px;" />
            </label>
          </div>

          <form id="set-priv-form" class="bk-card bk-stack" style="gap:0.65rem;">
            <h3 style="font-size:1.05rem;">Informasi Sekolah &amp; Email</h3>
            <div>
              <label class="bk-label" for="sp-inst">Asal Sekolah / Universitas</label>
              <input id="sp-inst" class="bk-input" value="${escapeHtml(priv.institution || '')}" placeholder="Contoh: SMAN 1 Bandung" />
            </div>
            <div>
              <label class="bk-label" for="sp-bday">Tanggal &amp; Bulan Lahir</label>
              <input id="sp-bday" class="bk-input" value="${escapeHtml(priv.birthDayMonth || '')}" placeholder="Contoh: 17 Agustus" />
            </div>
            <label class="bk-row" style="font-size:0.82rem;cursor:pointer;">
              <input type="checkbox" id="sp-email-notif" ${priv.emailNotifications !== false ? 'checked' : ''} />
              <span>Terima pembaruan resmi via Email</span>
            </label>
            <button type="submit" class="bk-btn bk-btn--primary">Simpan Data Pribadi</button>
          </form>
        </div>

        <!-- Security, Export & Delete -->
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Keamanan &amp; Portabilitas Data</h3>
          <div class="bk-row" style="gap:0.75rem;">
            <button type="button" class="bk-btn bk-btn--secondary" id="set-chg-pw">${icon('lock', 15)}<span>Ubah Password</span></button>
            <button type="button" class="bk-btn bk-btn--secondary" id="set-export-btn">${icon('download', 15)}<span>Ekspor Semua Data (JSON)</span></button>
            <button type="button" class="bk-btn bk-btn--danger" id="set-del-acc">${icon('trash', 15)}<span>Hapus Akun Permanen</span></button>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-set-theme]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tid = b.getAttribute('data-set-theme');
        applyTheme(tid);
        await updateProfile({ theme: tid }).catch(() => {});
        render();
      });
    });

    root.querySelector('#set-sound')?.addEventListener('change', async (e) => {
      await updateProfile({ soundEnabled: e.target.checked }).catch(() => {});
      showToast(`Suara ${e.target.checked ? 'diaktifkan' : 'dinonaktifkan'}.`, 'info');
    });

    root.querySelector('#set-privacy')?.addEventListener('change', async (e) => {
      await updateProfile({ hidePublicIdentity: e.target.checked }).catch(() => {});
      showToast('Preferensi privasi diperbarui.', 'info');
    });

    root.querySelector('#set-priv-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await updatePrivateInfo({
          institution: root.querySelector('#sp-inst').value.trim(),
          birthDayMonth: root.querySelector('#sp-bday').value.trim(),
          emailNotifications: root.querySelector('#sp-email-notif').checked,
        });
        showToast('Informasi pribadi tersimpan!', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyimpan data.', 'error');
      }
    });

    root.querySelector('#set-chg-pw')?.addEventListener('click', () => {
      openModal({
        title: 'Ubah Password Akun',
        contentHtml: `
          <form id="chg-pw-form" class="bk-stack">
            <div>
              <label class="bk-label" for="cp-pw">Password Baru (Minimal 6 karakter)</label>
              <input id="cp-pw" type="password" class="bk-input" minlength="6" required />
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Simpan Password Baru</button>
          </form>
        `,
        onMount: (body) => {
          body.querySelector('#chg-pw-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              await changePassword(body.querySelector('#cp-pw').value);
              closeModal();
              showToast('Password berhasil diubah!', 'success');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal mengubah password.', 'error');
            }
          });
        },
      });
    });

    root.querySelector('#set-export-btn')?.addEventListener('click', async () => {
      try {
        const dump = await exportAllPersonalData();
        const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `belajarkuy-export-${user.username || 'user'}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Arsip data pribadi berhasil diunduh.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengekspor data.', 'error');
      }
    });

    root.querySelector('#set-del-acc')?.addEventListener('click', () => {
      openModal({
        title: 'Konfirmasi Hapus Akun Permanen',
        contentHtml: `
          <form id="del-acc-form" class="bk-stack">
            <p class="bk-text-secondary" style="font-size:0.86rem;">
              Tindakan ini permanen dan menghapus seluruh dokumen, catatan, kuis, dan XP akunmu. Ketik <strong>HAPUS</strong> untuk melanjutkan.
            </p>
            <input id="del-confirm-inp" class="bk-input" placeholder="Ketik HAPUS" required />
            <button type="submit" class="bk-btn bk-btn--danger-solid">Hapus Akun Saya Sekarang</button>
          </form>
        `,
        onMount: (body) => {
          body.querySelector('#del-acc-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            if (body.querySelector('#del-confirm-inp').value.trim() !== 'HAPUS') {
              showToast('Ketik tepat kata HAPUS untuk konfirmasi.', 'error');
              return;
            }
            try {
              await deleteOwnAccount();
              window.location.href = '/index.html';
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal menghapus akun.', 'error');
            }
          });
        },
      });
    });
  };

  render();
}
