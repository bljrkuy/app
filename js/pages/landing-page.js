/* Landing & Onboarding Page Controller (index.html) */
import { api } from '../api-client.js';
import { fetchSession } from '../auth.js';
import { initThemeFromStorage } from '../session.js';
import { escapeHtml } from '../format-text.js';
import { openModal } from '../components/modal.js';
import { icon } from '../icons.js';

const DEFAULT_FAQS = [
  {
    q: 'Apakah BelajarKuy benar-benar gratis untuk pelajar?',
    a: 'Ya! Seluruh fitur inti seperti unggah materi, AI Tutor Bu Elina & Kak Handi, Kuis Adaptif, Knowledge Vault, hingga Sertifikat Konsistensi 30 Hari gratis untuk pelajar SD, SMP, SMA, hingga Perguruan Tinggi.',
  },
  {
    q: 'Format dokumen apa saja yang bisa diunggah ke Pusat Belajar?',
    a: 'Kamu bisa mengunggah PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), TXT, CSV, Markdown, foto catatan/papan tulis (PNG/JPG/WEBP), atau langsung mengetik topik apa pun.',
  },
  {
    q: 'Bagaimana agar soal kuis tidak mengulang pertanyaan yang sama terus?',
    a: 'Kuis Adaptif BelajarKuy mencatat riwayat soalmu sebelumnya dan memiliki mode Perluas Wawasan untuk menghasilkan variasi konteks, aplikasi nyata, dan sudut pandang baru.',
  },
  {
    q: 'Bagaimana cara mendapatkan Sertifikat Resmi BelajarKuy?',
    a: 'Kumpulkan streak belajar 30 hari berturut-turut, atau capai 1.500 XP dengan minimal 5 aktivitas belajar bermakna, lalu terbitkan sertifikat bertanda verifikasi QR unik.',
  },
];

async function verifyCertificateFromQuery() {
  const params = new URLSearchParams(window.location.search);
  const certId = params.get('verifyCert');
  if (!certId) return;

  const banner = document.getElementById('verify-cert-banner');
  const card = document.getElementById('verify-cert-card');
  if (!banner || !card) return;
  banner.classList.remove('hidden');
  card.innerHTML = `<div class="bk-text-muted">Memverifikasi sertifikat <strong>${escapeHtml(certId)}</strong>...</div>`;

  try {
    const res = await api.get(`/api/certificates/verify/${encodeURIComponent(certId)}`);
    const c = res.certificate;
    card.innerHTML = `
      <div class="bk-between" style="align-items:flex-start;">
        <div class="bk-stack" style="gap:0.35rem;">
          <span class="bk-badge bk-badge--emerald" style="width:fit-content;">Sertifikat Asli Terverifikasi</span>
          <h3 style="font-size:1.25rem;">${escapeHtml(c.recipientName)}</h3>
          <p class="bk-text-secondary" style="font-size:0.86rem;">
            ${escapeHtml(c.achievementTitle)} &bull; ${escapeHtml(c.periodLabel)}
          </p>
          <p class="bk-text-muted font-mono-tabular" style="font-size:0.78rem;">
            No. Sertifikat: ${escapeHtml(c.certId)} &bull; ID Pelajar: ${escapeHtml(c.studentId)}
          </p>
        </div>
        <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="dismiss-verify-banner">${icon('x', 16)}</button>
      </div>
    `;
  } catch (err) {
    card.innerHTML = `
      <div class="bk-between">
        <div class="bk-text-rose" style="font-size:0.9rem;">
          <strong>Verifikasi Gagal:</strong> ${escapeHtml(err instanceof Error ? err.message : 'Sertifikat tidak ditemukan.')}
        </div>
        <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="dismiss-verify-banner">${icon('x', 16)}</button>
      </div>
    `;
  }

  document.getElementById('dismiss-verify-banner')?.addEventListener('click', () => {
    banner.classList.add('hidden');
  });
}

async function loadPublicReviews() {
  const grid = document.getElementById('public-reviews-grid');
  if (!grid) return;

  try {
    const res = await api.get('/api/community/reviews');
    const reviews = Array.isArray(res.reviews) ? res.reviews.slice(0, 6) : [];
    if (reviews.length === 0) {
      grid.innerHTML = `
        <div class="bk-card bk-stack">
          <div class="bk-text-amber">${'★'.repeat(5)}</div>
          <p class="bk-text-secondary" style="font-size:0.88rem;">"Penjelasan konsep dari PDF kuliah langsung kebayang karena ada diagram visual dan flashcard otomatis!"</p>
          <div class="bk-text-muted" style="font-size:0.78rem;">Nadia &bull; Scholar BelajarKuy</div>
        </div>
        <div class="bk-card bk-stack">
          <div class="bk-text-amber">${'★'.repeat(5)}</div>
          <p class="bk-text-secondary" style="font-size:0.88rem;">"Kuis adaptifnya selalu beda soal setiap kali latihan, beneran melatih paham konsep bukan cuma hapalan."</p>
          <div class="bk-text-muted" style="font-size:0.78rem;">Bagas &bull; Achiever BelajarKuy</div>
        </div>
        <div class="bk-card bk-stack">
          <div class="bk-text-amber">${'★'.repeat(5)}</div>
          <p class="bk-text-secondary" style="font-size:0.88rem;">"Papan tulis di ruang komunitas dan pusat belajar bikin belajar rumus fisika dan matematika jadi asyik."</p>
          <div class="bk-text-muted" style="font-size:0.78rem;">Siti &bull; Master BelajarKuy</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = reviews.map((rev) => `
      <div class="bk-card bk-stack">
        <div class="bk-between">
          <span class="bk-text-amber" style="font-size:0.9rem;">${'★'.repeat(Number(rev.rating || 5))}</span>
          <span class="bk-badge">${escapeHtml(rev.category || 'pengalaman')}</span>
        </div>
        <p class="bk-text-secondary" style="font-size:0.88rem;line-height:1.6;">"${escapeHtml(rev.content)}"</p>
        <div class="bk-text-muted" style="font-size:0.78rem;">
          ${escapeHtml(rev.authorName || 'Pelajar')} &bull; ${escapeHtml(rev.authorLevel || 'Pelajar')}
        </div>
      </div>
    `).join('');
  } catch {
    grid.innerHTML = `
      <div class="bk-card bk-stack">
        <div class="bk-text-amber">${'★'.repeat(5)}</div>
        <p class="bk-text-secondary" style="font-size:0.88rem;">"Penjelasan konsep dari PDF kuliah langsung kebayang karena ada diagram visual dan flashcard otomatis!"</p>
        <div class="bk-text-muted" style="font-size:0.78rem;">Nadia &bull; Scholar BelajarKuy</div>
      </div>
      <div class="bk-card bk-stack">
        <div class="bk-text-amber">${'★'.repeat(5)}</div>
        <p class="bk-text-secondary" style="font-size:0.88rem;">"Kuis adaptifnya selalu beda soal setiap kali latihan, beneran melatih paham konsep bukan cuma hapalan."</p>
        <div class="bk-text-muted" style="font-size:0.78rem;">Bagas &bull; Achiever BelajarKuy</div>
      </div>
      <div class="bk-card bk-stack">
        <div class="bk-text-amber">${'★'.repeat(5)}</div>
        <p class="bk-text-secondary" style="font-size:0.88rem;">"Papan tulis di ruang komunitas dan pusat belajar bikin belajar rumus fisika dan matematika jadi asyik."</p>
        <div class="bk-text-muted" style="font-size:0.78rem;">Siti &bull; Master BelajarKuy</div>
      </div>
    `;
  }
}

async function renderFaqSection() {
  const faqRoot = document.getElementById('landing-faq-list');
  if (!faqRoot) return;

  let merged = DEFAULT_FAQS.map((f, idx) => ({ id: `def-${idx}`, q: f.q, a: f.a }));
  try {
    const res = await api.get('/api/community/announcements');
    const adminFaqs = (res.announcements || [])
      .filter((a) => a.kind === 'faq')
      .map((a) => ({ id: a.id, q: a.title, a: a.body }));
    if (adminFaqs.length > 0) {
      merged = [...adminFaqs, ...merged];
    }
  } catch {
    // Keep defaults
  }

  faqRoot.innerHTML = merged.map((item, idx) => `
    <div class="faq-item bk-surface">
      <button type="button" class="faq-trigger" data-faq-idx="${idx}" aria-expanded="${idx === 0 ? 'true' : 'false'}">
        <span>${escapeHtml(item.q)}</span>
        <span>${icon(idx === 0 ? 'chevronUp' : 'chevronDown', 18)}</span>
      </button>
      <div class="faq-answer ${idx === 0 ? '' : 'hidden'}" id="faq-ans-${idx}">
        ${escapeHtml(item.a)}
      </div>
    </div>
  `).join('');

  faqRoot.querySelectorAll('.faq-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = btn.getAttribute('data-faq-idx');
      const ans = document.getElementById(`faq-ans-${idx}`);
      const isOpen = !ans.classList.contains('hidden');
      ans.classList.toggle('hidden', isOpen);
      btn.setAttribute('aria-expanded', String(!isOpen));
    });
  });
}

function bindPolicyModals() {
  document.querySelectorAll('[data-policy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-policy');
      const isPrivacy = kind === 'privacy';
      openModal({
        title: isPrivacy ? 'Kebijakan Privasi BelajarKuy' : 'Syarat & Ketentuan BelajarKuy',
        contentHtml: isPrivacy
          ? `<div class="bk-stack" style="font-size:0.88rem;line-height:1.7;">
               <p>BelajarKuy menjaga kerahasiaan data pribadi pelajar, catatan Knowledge Vault, dan hasil evaluasi belajarmu.</p>
               <p>Data dokumen hanya diproses untuk menghasilkan ringkasan, kuis adaptif, dan visualisasi pribadi akunmu. Kamu dapat mengunduh (Ekspor JSON) atau menghapus seluruh akunmu kapan saja dari menu Pengaturan.</p>
             </div>`
          : `<div class="bk-stack" style="font-size:0.88rem;line-height:1.7;">
               <p>Dengan menggunakan BelajarKuy (belajarkuy.id), kamu setuju untuk menjaga etika diskusi di ruang komunitas, tidak mengirim konten berbahaya, serta menggunakan sertifikat digital secara jujur.</p>
             </div>`,
      });
    });
  });
}

async function initLandingPage() {
  initThemeFromStorage();
  const yr = document.getElementById('footer-year');
  if (yr) yr.textContent = String(new Date().getFullYear());

  // Redirect already authenticated user unless verifying a certificate link
  const params = new URLSearchParams(window.location.search);
  if (!params.get('verifyCert')) {
    const sess = await fetchSession();
    if (sess.authenticated) {
      window.location.href = './app.html';
      return;
    }
  }

  await verifyCertificateFromQuery();
  loadPublicReviews();
  renderFaqSection();
  bindPolicyModals();
}

initLandingPage();
