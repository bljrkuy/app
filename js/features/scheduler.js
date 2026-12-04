/* Jadwal & Kalender Spaced Repetition + Daily Reminder Preferences */
import { createSchedule, deleteSchedule, toggleSchedule, updatePrivateInfo } from '/js/database.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';

function addDaysIso(days) {
  const d = new Date(Date.now() + days * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function renderSchedulerHtml() {
  return `<div id="scheduler-module-root"></div>`;
}

export function mountScheduler(containerEl) {
  const root = containerEl.querySelector('#scheduler-module-root');
  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();

  const render = () => {
    const schedules = state.schedules || [];
    const docs = state.documents || [];
    const reminderTime = state.privateInfo?.studyReminderTime || '19:00';

    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    const byDate = {};
    schedules.forEach((s) => {
      if (String(s.scheduledDate || '').startsWith(monthPrefix)) {
        const dayNum = Number(String(s.scheduledDate).slice(8, 10));
        byDate[dayNum] = (byDate[dayNum] || 0) + 1;
      }
    });

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Reminder & Spaced Repetition Quick Schedule -->
        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h2 style="font-size:1.25rem;">Tambah Jadwal &amp; Spaced Repetition</h2>
            <form id="sch-add-form" class="bk-stack" style="gap:0.65rem;">
              <div>
                <label class="bk-label" for="sch-title">Judul Sesi Belajar</label>
                <input id="sch-title" class="bk-input" placeholder="Contoh: Ulangi Teorema Pythagoras" required />
              </div>
              <div class="bk-grid-2">
                <div>
                  <label class="bk-label" for="sch-date">Tanggal</label>
                  <input id="sch-date" type="date" class="bk-input" value="${addDaysIso(1)}" required />
                </div>
                <div>
                  <label class="bk-label" for="sch-time">Jam &amp; Durasi (menit)</label>
                  <div class="bk-row" style="gap:0.4rem;">
                    <input id="sch-time" type="time" class="bk-input" value="${escapeHtml(reminderTime)}" style="flex:1;" />
                    <input id="sch-dur" type="number" class="bk-input" value="30" min="10" max="180" style="width:76px;" />
                  </div>
                </div>
              </div>
              <div>
                <label class="bk-label" for="sch-doc">Tautkan Materi (Opsional)</label>
                <select id="sch-doc" class="bk-select">
                  <option value="">Umum / Tanpa Dokumen</option>
                  ${docs.map((d) => `<option value="${escapeHtml(d.id)}" data-subj="${escapeHtml(d.subject)}">${escapeHtml(d.title)}</option>`).join('')}
                </select>
              </div>
              <div class="bk-row" style="gap:0.45rem;">
                <button type="submit" class="bk-btn bk-btn--primary">${icon('plus', 15)}<span>Tambah Jadwal</span></button>
                <button type="button" class="bk-btn bk-btn--secondary" id="sch-sr-pack">Buat Paket SR (+1, +3, +7 hari)</button>
              </div>
            </form>
          </div>

          <div class="bk-card bk-stack">
            <div class="bk-between">
              <h3 style="font-size:1.05rem;text-transform:capitalize;">Kalender ${escapeHtml(monthLabel)}</h3>
              <div class="bk-row" style="gap:0.35rem;">
                <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="cal-prev">${icon('chevronLeft', 15)}</button>
                <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="cal-next">${icon('chevronRight', 15)}</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:0.35rem;text-align:center;font-size:0.74rem;">
              ${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => `<strong class="bk-text-muted">${d}</strong>`).join('')}
              ${Array.from({ length: firstDay }, () => '<div></div>').join('')}
              ${Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const count = byDate[day] || 0;
                return `
                  <div style="padding:0.45rem 0.2rem;border-radius:0.55rem;border:1px solid ${count ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${count ? 'var(--accent-soft)' : 'transparent'};">
                    <span class="font-mono-tabular">${day}</span>
                    ${count ? `<span style="display:block;font-size:0.65rem;color:var(--accent-secondary);font-weight:700;">${count} sesi</span>` : ''}
                  </div>
                `;
              }).join('')}
            </div>

            <div class="bk-between" style="padding-top:0.65rem;border-top:1px solid var(--border-hairline);">
              <span class="bk-text-muted" style="font-size:0.8rem;">Pengingat Harian Default:</span>
              <div class="bk-row" style="gap:0.4rem;">
                <input id="sch-pref-time" type="time" class="bk-input" value="${escapeHtml(reminderTime)}" style="width:120px;padding:0.4rem 0.6rem;" />
                <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="sch-save-pref">Simpan</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Schedule List -->
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Daftar Jadwal Belajarmu (${schedules.length})</h3>
          ${schedules.length === 0 ? '<div class="bk-text-muted" style="font-size:0.86rem;">Belum ada jadwal belajar tercatat.</div>' : `
            <div class="bk-stack" style="gap:0.55rem;">
              ${schedules.map((s) => `
                <div class="bk-card-elevated bk-between" style="opacity:${s.completed ? '0.68' : '1'};">
                  <div class="bk-row" style="gap:0.75rem;">
                    <input type="checkbox" data-toggle-sch="${escapeHtml(s.id)}" ${s.completed ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer;" />
                    <div>
                      <strong style="font-size:0.9rem;${s.completed ? 'text-decoration:line-through;' : ''}">${escapeHtml(s.title)}</strong>
                      <div class="bk-text-muted font-mono-tabular" style="font-size:0.75rem;">${escapeHtml(s.scheduledDate)} &bull; ${escapeHtml(s.scheduledTime || '19:00')} &bull; ${Number(s.durationMinutes || 30)} menit (${escapeHtml(s.subject)})</div>
                    </div>
                  </div>
                  <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-sch="${escapeHtml(s.id)}">${icon('trash', 13)}</button>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    root.querySelector('#cal-prev')?.addEventListener('click', () => {
      if (viewMonth === 0) { viewMonth = 11; viewYear -= 1; } else viewMonth -= 1;
      render();
    });
    root.querySelector('#cal-next')?.addEventListener('click', () => {
      if (viewMonth === 11) { viewMonth = 0; viewYear += 1; } else viewMonth += 1;
      render();
    });

    root.querySelector('#sch-save-pref')?.addEventListener('click', async () => {
      const t = root.querySelector('#sch-pref-time')?.value || '19:00';
      await updatePrivateInfo({ studyReminderTime: t });
      showToast(`Jam pengingat harian disetel ke ${t}.`, 'success');
    });

    root.querySelector('#sch-add-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const docSel = root.querySelector('#sch-doc');
      const docOpt = docSel?.selectedOptions?.[0];
      try {
        await createSchedule({
          title: root.querySelector('#sch-title').value.trim(),
          subject: docOpt?.getAttribute('data-subj') || 'Umum',
          documentId: docSel?.value || undefined,
          scheduledDate: root.querySelector('#sch-date').value,
          scheduledTime: root.querySelector('#sch-time').value,
          durationMinutes: Number(root.querySelector('#sch-dur').value || 30),
        });
        showToast('Jadwal belajar ditambahkan!', 'success');
        render();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah jadwal.', 'error');
      }
    });

    root.querySelector('#sch-sr-pack')?.addEventListener('click', async () => {
      const titleInput = root.querySelector('#sch-title').value.trim();
      const docSel = root.querySelector('#sch-doc');
      const docOpt = docSel?.selectedOptions?.[0];
      const baseTitle = titleInput || docOpt?.textContent || 'Ulasan Materi Belajar';
      const subj = docOpt?.getAttribute('data-subj') || 'Umum';
      for (const days of [1, 3, 7]) {
        await createSchedule({
          title: `${baseTitle} (SR +${days}H)`,
          subject: subj,
          documentId: docSel?.value || undefined,
          scheduledDate: addDaysIso(days),
          scheduledTime: root.querySelector('#sch-time').value || '19:00',
          durationMinutes: 25,
          repetitionIntervalDays: days,
        });
      }
      showToast('Paket Spaced Repetition (+1, +3, +7 hari) dibuat!', 'success');
      render();
    });

    root.querySelectorAll('[data-toggle-sch]').forEach((cb) => {
      cb.addEventListener('change', async () => {
        await toggleSchedule(cb.getAttribute('data-toggle-sch'), cb.checked).catch(() => {});
        render();
      });
    });

    root.querySelectorAll('[data-del-sch]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteSchedule(btn.getAttribute('data-del-sch')).catch(() => {});
        render();
      });
    });
  };

  render();
}
