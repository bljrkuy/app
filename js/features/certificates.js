/* Sertifikat Resmi — Eligibility Tracker, Claim Official Certificate, High-Res Canvas Preview, PNG/PDF/Print & Public Verifier */
import { APP_CONFIG } from '../../config/app-config.js';
import { api } from '../api-client.js';
import { isAdminUser } from '../auth.js';
import { escapeHtml } from '../format-text.js';
import { icon } from '../icons.js';
import { setState, state } from '../session.js';
import { showToast } from '../components/toast.js';
import {
  downloadCertificatePdf,
  downloadCertificatePng,
  printCertificateCanvas,
  renderCertificateCanvas,
} from './certificate-canvas.js';

export function renderCertificatesHtml() {
  return `<div id="certificates-module-root"></div>`;
}

export function mountCertificates(containerEl) {
  const root = containerEl.querySelector('#certificates-module-root');
  let certs = state.certificates || [];
  let selectedCert = certs[0] || null;
  let verifyResult = null;
  let claiming = false;

  const paintPreview = async (cert) => {
    const canvas = root.querySelector('#cert-preview-canvas');
    if (!canvas || !cert) return;
    let qrDataUrl = '';
    try {
      const verifyUrl = new URL(`./index.html?verifyCert=${encodeURIComponent(cert.certId)}`, window.location.href).href;
      const qrRes = await api.post('/api/certificates/qr', { url: verifyUrl });
      qrDataUrl = qrRes.dataUrl || '';
    } catch {}
    await renderCertificateCanvas(canvas, cert, { qrDataUrl });
  };

  const render = () => {
    const user = state.user || {};
    const totalActivities = (state.documents?.length || 0) + (state.quizzes?.length || 0);
    const { minStreakDays, minXp, minActivities } = APP_CONFIG.certificateEligibility;
    const isAdmin = isAdminUser(user);
    const eligible = isAdmin || Number(user.streakDays || 0) >= minStreakDays || (Number(user.xp || 0) >= minXp && totalActivities >= minActivities);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Eligibility & Claim -->
        <div class="bk-card bk-between">
          <div>
            <span class="bk-badge bk-badge--amber">${icon('award', 13)}<span>Sertifikat Pencapaian Resmi</span></span>
            <h2 style="font-size:1.3rem;margin-top:0.45rem;">Klaim &amp; Unduh Sertifikatmu</h2>
            <p class="bk-text-secondary" style="font-size:0.84rem;margin-top:0.25rem;">
              Syarat otomatis: Streak &ge; ${minStreakDays} hari <strong>atau</strong> &ge; ${minXp} XP dengan ${minActivities} aktivitas belajar (Progresmu: ${Number(user.xp || 0)} XP &bull; ${totalActivities} aktivitas).
            </p>
          </div>
          <button type="button" class="bk-btn bk-btn--primary" id="cert-claim-btn" ${(!eligible || claiming) ? 'disabled' : ''}>
            ${icon('award', 16)}<span>${claiming ? 'Menerbitkan...' : eligible ? 'Terbitkan Sertifikat Sekarang' : 'Syarat Belum Terpenuhi'}</span>
          </button>
        </div>

        ${certs.length > 0 ? `
          <div class="bk-card bk-stack">
            <div class="bk-between">
              <div class="bk-row" style="gap:0.45rem;">
                ${certs.map((c) => `
                  <button type="button" data-pick-cert="${escapeHtml(c.certId)}" class="bk-btn bk-btn--sm ${selectedCert?.certId === c.certId ? 'bk-btn--primary' : 'bk-btn--secondary'} font-mono-tabular">
                    ${escapeHtml(c.certId)}
                  </button>
                `).join('')}
              </div>
              ${selectedCert ? `
                <div class="bk-row" style="gap:0.4rem;">
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="cert-dl-png">${icon('download', 14)}<span>PNG</span></button>
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="cert-dl-pdf">${icon('fileText', 14)}<span>PDF</span></button>
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="cert-print">Cetak</button>
                </div>
              ` : ''}
            </div>
            <div style="width:100%;overflow:hidden;border-radius:1rem;">
              <canvas id="cert-preview-canvas" style="width:100%;height:auto;display:block;border-radius:1rem;"></canvas>
            </div>
          </div>
        ` : `
          <div class="bk-card bk-text-muted" style="text-align:center;padding:2rem;">Belum ada sertifikat diterbitkan di akunmu.</div>
        `}

        <!-- Verifier Lookup -->
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Verifikasi Keaslian Sertifikat</h3>
          <form id="cert-verify-form" class="bk-row" style="gap:0.5rem;">
            <input id="cert-verify-input" class="bk-input" style="flex:1;" placeholder="Masukkan ID Sertifikat (contoh: BKUY-CERT-XXXXXX)" required />
            <button type="submit" class="bk-btn bk-btn--secondary">${icon('search', 15)}<span>Verifikasi</span></button>
          </form>
          ${verifyResult ? `
            <div class="bk-card-elevated" style="border-color:${verifyResult.valid ? 'rgba(16,185,129,0.4)' : 'rgba(244,63,94,0.4)'};">
              ${verifyResult.valid
                ? `<strong class="bk-text-emerald">✓ Terverifikasi Asli</strong> &mdash; ${escapeHtml(verifyResult.certificate.recipientName)} (${escapeHtml(verifyResult.certificate.achievementTitle)})`
                : `<strong style="color:#fda4af;">Sertifikat tidak ditemukan.</strong>`}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    if (selectedCert) paintPreview(selectedCert);

    root.querySelector('#cert-claim-btn')?.addEventListener('click', async () => {
      claiming = true;
      render();
      try {
        const res = await api.post('/api/certificates/issue', {});
        if (res.certificate) {
          certs = [res.certificate, ...certs];
          selectedCert = res.certificate;
          setState({ certificates: certs });
          showToast(`Sertifikat resmi ${res.certificate.certId} berhasil diterbitkan!`, 'success');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menerbitkan sertifikat.', 'error');
      } finally {
        claiming = false;
        render();
      }
    });

    root.querySelectorAll('[data-pick-cert]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedCert = certs.find((c) => c.certId === b.getAttribute('data-pick-cert')) || certs[0];
        render();
      });
    });

    const getCanvas = () => root.querySelector('#cert-preview-canvas');
    root.querySelector('#cert-dl-png')?.addEventListener('click', () => selectedCert && downloadCertificatePng(getCanvas(), selectedCert));
    root.querySelector('#cert-dl-pdf')?.addEventListener('click', () => selectedCert && downloadCertificatePdf(getCanvas(), selectedCert));
    root.querySelector('#cert-print')?.addEventListener('click', () => selectedCert && printCertificateCanvas(getCanvas(), selectedCert));

    root.querySelector('#cert-verify-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = root.querySelector('#cert-verify-input').value.trim();
      try {
        verifyResult = await api.get(`/api/certificates/verify/${encodeURIComponent(id)}`);
      } catch {
        verifyResult = { valid: false };
      }
      render();
    });
  };

  api.get('/api/certificates/mine')
    .then((res) => {
      certs = res.certificates || [];
      if (certs.length > 0 && !selectedCert) selectedCert = certs[0];
      setState({ certificates: certs });
    })
    .finally(render);
}
