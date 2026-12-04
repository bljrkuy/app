/* Diagnostic 4-Step Onboarding Gate */
import { APP_CONFIG } from '/config/app-config.js';
import { awardLearningXp, updateProfile } from '/js/database.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { renderLogoHtml } from '/js/components/logo.js';
import { showToast } from '/js/components/toast.js';

const GOALS = [
  'Mengejar ketertinggalan materi sekolah/kampus',
  'Persiapan UTBK / SNBT / Ujian Masuk',
  'Menguasai Matematika & IPA dari dasar',
  'Membangun kebiasaan belajar rutin 30 hari',
  'Eksplorasi topik baru dengan AI Tutor',
];

const SUBJECTS = [
  'Matematika', 'IPA (Biologi/Fisika/Kimia)', 'B. Indonesia',
  'B. Inggris', 'IPS (Sejarah/Ekonomi/Geografi)', 'Informatika',
  'PPKn', 'Pengetahuan Umum & Riset',
];

export function renderOnboardingGateHtml() {
  const user = state.user || {};
  return `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:1.5rem;">
      <div class="bk-card" style="width:100%;max-width:680px;padding:1.75rem;">
        <div class="bk-between" style="margin-bottom:1.25rem;">
          ${renderLogoHtml('md')}
          <span class="bk-badge" id="ob-step-badge">Langkah 1 dari 4</span>
        </div>

        <div class="bk-progress-track" style="margin-bottom:1.5rem;">
          <div class="bk-progress-fill" id="ob-progress-fill" style="width:25%;"></div>
        </div>

        <div id="ob-step-body"></div>

        <div class="bk-between" style="margin-top:1.75rem;padding-top:1rem;border-top:1px solid var(--border-hairline);">
          <button type="button" class="bk-btn bk-btn--secondary" id="ob-prev-btn" style="visibility:hidden;">
            ${icon('chevronLeft', 16)}
            <span>Kembali</span>
          </button>
          <button type="button" class="bk-btn bk-btn--primary" id="ob-next-btn">
            <span>Lanjutkan</span>
            ${icon('chevronRight', 16)}
          </button>
        </div>
        <p class="bk-text-muted" style="font-size:0.74rem;margin-top:0.85rem;text-align:center;">
          Halo ${escapeHtml(user.displayName || 'Pelajar')}, profil diagnostik membantu AI Tutor menyesuaikan bahasa &amp; soal.
        </p>
      </div>
    </div>
  `;
}

export function mountOnboardingGate(rootEl, onComplete) {
  let step = 1;
  const user = state.user || {};
  const form = {
    educationLevel: user.educationLevel || 'SMA / SMK',
    gradeOrSemester: user.gradeOrSemester || 'Kelas 11',
    city: user.city && user.city !== 'Indonesia' ? user.city : '',
    province: user.province || '',
    learningGoals: new Set(user.diagnostic?.learningGoals || [GOALS[0]]),
    favoriteSubjects: new Set(user.diagnostic?.favoriteSubjects || ['Matematika', 'IPA (Biologi/Fisika/Kimia)']),
    studyMinutesPerDay: user.diagnostic?.studyMinutesPerDay || '30 menit/hari',
  };

  const stepBody = rootEl.querySelector('#ob-step-body');
  const badgeEl = rootEl.querySelector('#ob-step-badge');
  const fillEl = rootEl.querySelector('#ob-progress-fill');
  const prevBtn = rootEl.querySelector('#ob-prev-btn');
  const nextBtn = rootEl.querySelector('#ob-next-btn');

  const renderStep = () => {
    badgeEl.textContent = `Langkah ${step} dari 4`;
    fillEl.style.width = `${step * 25}%`;
    prevBtn.style.visibility = step > 1 ? 'visible' : 'hidden';
    nextBtn.innerHTML = step === 4
      ? `${icon('sparkles', 16)}<span>Mulai Belajar (+100 XP)</span>`
      : `<span>Lanjutkan</span>${icon('chevronRight', 16)}`;

    if (step === 1) {
      stepBody.innerHTML = `
        <div class="bk-stack">
          <div>
            <h2 style="font-size:1.35rem;">Jenjang Pendidikan Kamu</h2>
            <p class="bk-text-secondary" style="font-size:0.86rem;margin-top:0.25rem;">
              AI Tutor akan otomatis mengatur tingkat kesulitan penjelasan sesuai jenjangmu.
            </p>
          </div>
          <div class="bk-grid-2">
            ${APP_CONFIG.educationLevels.map((lvl) => `
              <button type="button" data-ob-edu="${escapeHtml(lvl)}" class="bk-card-elevated" style="text-align:left;cursor:pointer;border-color:${form.educationLevel === lvl ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${form.educationLevel === lvl ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                <strong style="font-size:0.9rem;">${escapeHtml(lvl)}</strong>
              </button>
            `).join('')}
          </div>
          <div>
            <label class="bk-label" for="ob-grade">Kelas / Semester Saat Ini</label>
            <input id="ob-grade" class="bk-input" value="${escapeHtml(form.gradeOrSemester)}" placeholder="Contoh: Kelas 9, Kelas 12 IPA, Semester 3" />
          </div>
        </div>
      `;
      stepBody.querySelectorAll('[data-ob-edu]').forEach((btn) => {
        btn.addEventListener('click', () => {
          form.educationLevel = btn.getAttribute('data-ob-edu');
          renderStep();
        });
      });
      stepBody.querySelector('#ob-grade')?.addEventListener('input', (e) => {
        form.gradeOrSemester = e.target.value;
      });
    } else if (step === 2) {
      stepBody.innerHTML = `
        <div class="bk-stack">
          <div>
            <h2 style="font-size:1.35rem;">Asal Daerah &amp; Kartu Pelajar</h2>
            <p class="bk-text-secondary" style="font-size:0.86rem;margin-top:0.25rem;">
              Ditampilkan pada Kartu Pelajar Digital BelajarKuy kamu.
            </p>
          </div>
          <div>
            <label class="bk-label" for="ob-city">Kota / Kabupaten</label>
            <input id="ob-city" class="bk-input" value="${escapeHtml(form.city)}" placeholder="Contoh: Bandung, Surabaya, Makassar" />
          </div>
          <div>
            <label class="bk-label" for="ob-prov">Provinsi</label>
            <input id="ob-prov" class="bk-input" value="${escapeHtml(form.province)}" placeholder="Contoh: Jawa Barat, DKI Jakarta" />
          </div>
        </div>
      `;
      stepBody.querySelector('#ob-city')?.addEventListener('input', (e) => { form.city = e.target.value; });
      stepBody.querySelector('#ob-prov')?.addEventListener('input', (e) => { form.province = e.target.value; });
    } else if (step === 3) {
      stepBody.innerHTML = `
        <div class="bk-stack">
          <div>
            <h2 style="font-size:1.35rem;">Target &amp; Tujuan Belajarmu</h2>
            <p class="bk-text-secondary" style="font-size:0.86rem;margin-top:0.25rem;">
              Pilih satu atau lebih target utama kamu di BelajarKuy.
            </p>
          </div>
          <div class="bk-stack" style="gap:0.55rem;">
            ${GOALS.map((g) => {
              const active = form.learningGoals.has(g);
              return `
                <button type="button" data-ob-goal="${escapeHtml(g)}" class="bk-card-elevated bk-between" style="cursor:pointer;text-align:left;border-color:${active ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${active ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                  <span style="font-size:0.86rem;font-weight:600;">${escapeHtml(g)}</span>
                  ${active ? `<span class="bk-text-cyan">${icon('check', 16)}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
      stepBody.querySelectorAll('[data-ob-goal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-ob-goal');
          if (form.learningGoals.has(val)) form.learningGoals.delete(val);
          else form.learningGoals.add(val);
          renderStep();
        });
      });
    } else {
      stepBody.innerHTML = `
        <div class="bk-stack">
          <div>
            <h2 style="font-size:1.35rem;">Mata Pelajaran &amp; Ritme Harian</h2>
            <p class="bk-text-secondary" style="font-size:0.86rem;margin-top:0.25rem;">
              Pilih topik yang paling sering ingin kamu kuasai.
            </p>
          </div>
          <div class="bk-row" style="gap:0.5rem;">
            ${SUBJECTS.map((subj) => {
              const active = form.favoriteSubjects.has(subj);
              return `
                <button type="button" data-ob-subj="${escapeHtml(subj)}" class="bk-btn bk-btn--sm ${active ? 'bk-btn--primary' : 'bk-btn--secondary'}">
                  ${escapeHtml(subj)}
                </button>
              `;
            }).join('')}
          </div>
          <div>
            <label class="bk-label" for="ob-minutes">Target Durasi Belajar Harian</label>
            <select id="ob-minutes" class="bk-select">
              ${['15 menit/hari', '30 menit/hari', '45 menit/hari', '60+ menit/hari'].map((m) => `
                <option value="${escapeHtml(m)}" ${form.studyMinutesPerDay === m ? 'selected' : ''}>${escapeHtml(m)}</option>
              `).join('')}
            </select>
          </div>
        </div>
      `;
      stepBody.querySelectorAll('[data-ob-subj]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-ob-subj');
          if (form.favoriteSubjects.has(val)) form.favoriteSubjects.delete(val);
          else form.favoriteSubjects.add(val);
          renderStep();
        });
      });
      stepBody.querySelector('#ob-minutes')?.addEventListener('change', (e) => {
        form.studyMinutesPerDay = e.target.value;
      });
    }
  };

  prevBtn.addEventListener('click', () => {
    if (step > 1) {
      step -= 1;
      renderStep();
    }
  });

  nextBtn.addEventListener('click', async () => {
    if (step < 4) {
      step += 1;
      renderStep();
      return;
    }

    nextBtn.disabled = true;
    try {
      await updateProfile({
        educationLevel: form.educationLevel,
        gradeOrSemester: form.gradeOrSemester.trim() || '-',
        city: form.city.trim() || 'Indonesia',
        province: form.province.trim(),
        onboardingCompleted: true,
        diagnostic: {
          learningGoals: Array.from(form.learningGoals),
          favoriteSubjects: Array.from(form.favoriteSubjects),
          studyMinutesPerDay: form.studyMinutesPerDay,
        },
      });
      await awardLearningXp({
        xpDelta: 100,
        badgeId: 'first_step',
        soundKind: 'achievement',
      });
      showToast('Profil belajar selesai diatur! Kamu mendapat +100 XP & lencana First Step!', 'success');
      if (typeof onComplete === 'function') onComplete();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan diagnostik awal.', 'error');
      nextBtn.disabled = false;
    }
  });

  renderStep();
}
