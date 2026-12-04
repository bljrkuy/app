/* Ulasan & Saran — Public Community Reviews + Secret Letter to Admin */
import { api } from '/js/api-client.js';
import { isAdminUser } from '/js/auth.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { showToast } from '/js/components/toast.js';

export function renderReviewHtml() {
  return `<div id="review-module-root"></div>`;
}

export function mountReview(containerEl) {
  const root = containerEl.querySelector('#review-module-root');
  let reviews = [];
  let rating = 5;

  const load = async () => {
    try {
      const res = await api.get('/api/community/reviews');
      reviews = res.reviews || [];
    } catch {
      reviews = [];
    }
    render();
  };

  const render = () => {
    const uid = state.user?.uid;
    const isAdmin = isAdminUser(state.user);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-card bk-between">
          <div>
            <h2 style="font-size:1.3rem;">Ulasan &amp; Saran Komunitas</h2>
            <p class="bk-text-muted" style="font-size:0.82rem;">Bagikan pengalaman belajarmu di BelajarKuy atau kirim pesan pribadi langsung ke Admin.</p>
          </div>
          <button type="button" class="bk-btn bk-btn--secondary" id="rev-letter-btn">
            ${icon('mail', 16)}<span>Surat Rahasia ke Admin</span>
          </button>
        </div>

        <div class="bk-grid-2">
          <form id="rev-submit-form" class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Tulis Ulasan Publik</h3>
            <div class="bk-row" style="gap:0.35rem;">
              ${[1, 2, 3, 4, 5].map((s) => `
                <button type="button" data-rev-star="${s}" class="bk-btn bk-btn--sm ${rating >= s ? 'bk-btn--primary' : 'bk-btn--secondary'}">
                  ${icon('star', 14)}<span>${s}</span>
                </button>
              `).join('')}
            </div>
            <div>
              <label class="bk-label" for="rev-cat">Kategori</label>
              <select id="rev-cat" class="bk-select">
                <option value="pengalaman">Pengalaman Belajar</option>
                <option value="saran">Saran Fitur Baru</option>
                <option value="kritik">Kritik Membangun</option>
                <option value="bug">Laporan Kendala</option>
              </select>
            </div>
            <div>
              <label class="bk-label" for="rev-content">Isi Ulasan</label>
              <textarea id="rev-content" class="bk-textarea" rows="4" placeholder="Ceritakan fitur favoritmu atau masukan untuk BelajarKuy..." required></textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Kirim Ulasan</button>
          </form>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Semua Ulasan (${reviews.length})</h3>
            <div class="bk-stack" style="gap:0.65rem;max-height:460px;overflow-y:auto;">
              ${reviews.length === 0 ? '<div class="bk-text-muted" style="font-size:0.84rem;">Belum ada ulasan komunitas.</div>' : reviews.map((r) => `
                <div class="bk-card-elevated bk-stack" style="gap:0.4rem;">
                  <div class="bk-between">
                    <strong>${escapeHtml(r.authorName)} <span class="bk-badge" style="margin-left:0.3rem;">${escapeHtml(r.category)}</span></strong>
                    <div class="bk-row" style="gap:0.35rem;">
                      <span style="color:#fbbf24;font-weight:700;font-size:0.8rem;">★ ${Number(r.rating || 5)}/5</span>
                      ${(r.uid === uid || isAdmin) ? `<button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-rev="${escapeHtml(r.id)}">${icon('trash', 12)}</button>` : ''}
                    </div>
                  </div>
                  <p class="bk-text-secondary" style="font-size:0.84rem;line-height:1.55;">${escapeHtml(r.content)}</p>
                  ${r.adminResponse ? `
                    <div class="bk-surface" style="padding:0.55rem 0.75rem;border-radius:0.65rem;font-size:0.78rem;border-left:3px solid var(--accent-secondary);">
                      <strong>Balasan Admin:</strong> ${escapeHtml(r.adminResponse)}
                    </div>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-rev-star]').forEach((b) => {
      b.addEventListener('click', () => { rating = Number(b.getAttribute('data-rev-star')); render(); });
    });

    root.querySelector('#rev-submit-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/api/community/reviews', {
          rating,
          category: root.querySelector('#rev-cat').value,
          content: root.querySelector('#rev-content').value.trim(),
        });
        showToast('Terima kasih! Ulasan kamu telah dipublikasikan.', 'success');
        await load();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengirim ulasan.', 'error');
      }
    });

    root.querySelectorAll('[data-del-rev]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.delete(`/api/community/reviews/${encodeURIComponent(b.getAttribute('data-del-rev'))}`).catch(() => {});
        await load();
      });
    });

    root.querySelector('#rev-letter-btn')?.addEventListener('click', () => {
      openModal({
        title: 'Kirim Surat Rahasia ke Admin / CEO BKUY!',
        contentHtml: `
          <form id="ltr-form" class="bk-stack">
            <p class="bk-text-muted" style="font-size:0.82rem;">Pesan ini hanya dapat dibaca oleh Admin internal BelajarKuy.</p>
            <div>
              <label class="bk-label" for="ltr-subj">Subjek Pesan</label>
              <input id="ltr-subj" class="bk-input" placeholder="Perihal saran / apresiasi / laporan..." required />
            </div>
            <div>
              <label class="bk-label" for="ltr-msg">Isi Surat</label>
              <textarea id="ltr-msg" class="bk-textarea" rows="5" placeholder="Tulis pesan rahasia kamu di sini..." required></textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Kirim Surat ke Admin</button>
          </form>
        `,
        onMount: (body) => {
          body.querySelector('#ltr-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              await api.post('/api/community/admin-letters', {
                subject: body.querySelector('#ltr-subj').value.trim(),
                message: body.querySelector('#ltr-msg').value.trim(),
              });
              closeModal();
              showToast('Surat rahasia berhasil dikirim ke kotak masuk Admin!', 'success');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal mengirim surat.', 'error');
            }
          });
        },
      });
    });
  };

  load();
}
