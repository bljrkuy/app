/* Analisis Belajar — Unified Subjects Accordion, Interactive SubjectEvaluationCanvas, Quiz Chart & AI Report */
import { api } from '/js/api-client.js';
import { escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { resolveUnifiedSubject } from '/js/subject-grouping.js';
import { showToast } from '/js/components/toast.js';
import { mountSubjectEvalCanvas, renderSubjectEvalContainerHtml } from '/js/features/subject-eval-canvas.js';

const EVAL_PREFS_KEY = 'bkuy_subject_eval_prefs_v1';

function autoRatingFromScore(avg) {
  if (avg === null) return 'Cukup Baik';
  if (avg >= 85) return 'Sangat Baik';
  if (avg >= 72) return 'Baik';
  if (avg >= 55) return 'Cukup Baik';
  return 'Kurang';
}

export function renderAnalyticsHtml() {
  return `<div id="analytics-module-root"></div>`;
}

export function mountAnalytics(containerEl) {
  const root = containerEl.querySelector('#analytics-module-root');
  const openSubjects = new Set();
  let evalPrefs = {};
  let aiReport = null;
  let reportBusy = false;

  try {
    evalPrefs = JSON.parse(window.localStorage.getItem(EVAL_PREFS_KEY) || '{}');
  } catch {
    evalPrefs = {};
  }

  const savePrefs = () => {
    try { window.localStorage.setItem(EVAL_PREFS_KEY, JSON.stringify(evalPrefs)); } catch {}
  };

  const render = () => {
    const user = state.user || {};
    const docs = state.documents || [];
    const quizzes = state.quizzes || [];
    const completedQuizzes = quizzes.filter((q) => q.status === 'completed');
    const avgScore = completedQuizzes.length > 0
      ? Math.round(completedQuizzes.reduce((s, q) => s + Number(q.score || 0), 0) / completedQuizzes.length)
      : 0;

    // Group materials & quizzes strictly under unified parentSubject
    const groupsMap = new Map();
    const ensureGroup = (resolved) => {
      if (!groupsMap.has(resolved.key)) {
        groupsMap.set(resolved.key, {
          key: resolved.key,
          parentSubject: resolved.parentSubject,
          subTopics: new Set(),
          docs: [],
          quizzes: [],
        });
      }
      const g = groupsMap.get(resolved.key);
      if (resolved.subTopic) g.subTopics.add(resolved.subTopic);
      return g;
    };

    docs.forEach((d) => {
      const r = resolveUnifiedSubject(d.subject, d.title);
      ensureGroup(r).docs.push({ doc: d, subTopic: r.subTopic });
    });
    quizzes.forEach((q) => {
      const r = resolveUnifiedSubject(q.subject, q.title);
      ensureGroup(r).quizzes.push({ quiz: q, subTopic: r.subTopic });
    });

    const groups = Array.from(groupsMap.values());
    if (openSubjects.size === 0 && groups.length > 0) openSubjects.add(groups[0].key);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- KPI Summary -->
        <div class="bk-grid-4">
          <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Rata-rata Skor Kuis</div><div class="font-mono-tabular bk-text-cyan" style="font-size:1.65rem;font-weight:800;margin-top:0.35rem;">${avgScore}%</div></div>
          <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Total Materi</div><div class="font-mono-tabular" style="font-size:1.65rem;font-weight:800;margin-top:0.35rem;">${docs.length}</div></div>
          <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Kuis Selesai</div><div class="font-mono-tabular" style="font-size:1.65rem;font-weight:800;margin-top:0.35rem;">${completedQuizzes.length}</div></div>
          <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Waktu Belajar</div><div class="font-mono-tabular bk-text-emerald" style="font-size:1.65rem;font-weight:800;margin-top:0.35rem;">${Number(user.totalStudyMinutes || 0)} mnt</div></div>
        </div>

        <!-- Quiz Score Trend Bar Chart -->
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Grafik Perkembangan Skor Kuis</h3>
          ${completedQuizzes.length === 0 ? '<div class="bk-text-muted" style="font-size:0.84rem;">Selesaikan minimal 1 kuis untuk melihat tren skor.</div>' : `
            <div style="display:flex;align-items:flex-end;gap:0.65rem;height:150px;padding-top:1.25rem;overflow-x:auto;">
              ${completedQuizzes.slice(0, 10).reverse().map((q) => {
                const sc = Math.max(8, Number(q.score || 0));
                return `
                  <div style="flex:1;min-width:56px;display:flex;flex-direction:column;align-items:center;gap:0.3rem;height:100%;justify-content:flex-end;">
                    <span class="font-mono-tabular" style="font-size:0.72rem;font-weight:700;">${Number(q.score || 0)}%</span>
                    <div style="width:100%;max-width:44px;height:${sc}%;border-radius:0.5rem 0.5rem 0 0;background:${sc >= 75 ? 'linear-gradient(180deg,#34d399,#059669)' : 'linear-gradient(180deg,#38bdf8,#2563eb)'};"></div>
                    <span class="truncate" style="max-width:74px;font-size:0.68rem;color:var(--text-muted);" title="${escapeHtml(q.title)}">${escapeHtml(q.subject)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- Unified Subject Accordion + SubjectEvaluationCanvas -->
        <div class="bk-card bk-stack">
          <div>
            <h3 style="font-size:1.1rem;">Kelompok Mata Pelajaran &amp; Form Penilaian</h3>
            <p class="bk-text-muted" style="font-size:0.8rem;">Klik mata pelajaran induk (misal IPA atau Matematika) untuk membuka sub-materi &amp; mengisi form penilaian.</p>
          </div>
          ${groups.length === 0 ? '<div class="bk-text-muted" style="font-size:0.84rem;">Belum ada mata pelajaran tercatat.</div>' : `
            <div class="bk-stack" style="gap:0.75rem;">
              ${groups.map((g) => {
                const isOpen = openSubjects.has(g.key);
                const gCompleted = g.quizzes.filter((x) => x.quiz.status === 'completed');
                const gAvg = gCompleted.length > 0
                  ? Math.round(gCompleted.reduce((s, x) => s + Number(x.quiz.score || 0), 0) / gCompleted.length)
                  : null;
                const pref = evalPrefs[g.key] || {};
                const activeRating = pref.rating || autoRatingFromScore(gAvg);
                const canvasId = `eval-cv-${g.key}`;

                return `
                  <div class="bk-card-elevated bk-stack" style="gap:0.85rem;">
                    <button type="button" data-acc-subj="${escapeHtml(g.key)}" class="bk-between" style="background:transparent;border:0;color:var(--text-primary);cursor:pointer;text-align:left;width:100%;padding:0;">
                      <div>
                        <strong style="font-size:1.02rem;">[${escapeHtml(g.parentSubject.toUpperCase())}]</strong>
                        <div class="bk-text-muted" style="font-size:0.76rem;">
                          ${g.docs.length} materi &bull; ${g.quizzes.length} kuis ${gAvg !== null ? `&bull; Rata-rata ${gAvg}%` : ''}
                        </div>
                      </div>
                      <div class="bk-row" style="gap:0.5rem;">
                        <span class="bk-badge bk-badge--emerald">${escapeHtml(activeRating)}</span>
                        ${icon(isOpen ? 'chevronUp' : 'chevronDown', 16)}
                      </div>
                    </button>

                    ${isOpen ? `
                      <div class="bk-stack" style="gap:0.85rem;padding-top:0.65rem;border-top:1px solid var(--border-hairline);">
                        <div class="bk-row" style="gap:0.4rem;">
                          ${Array.from(g.subTopics).map((st) => `<span class="bk-badge">&gt; ${escapeHtml(st)}</span>`).join('')}
                        </div>
                        ${renderSubjectEvalContainerHtml({ canvasId, isAutoRating: !pref.rating })}
                        <div>
                          <label class="bk-label" for="eval-note-${escapeHtml(g.key)}">Catatan Evaluasi Pribadi (${escapeHtml(g.parentSubject)})</label>
                          <div class="bk-row" style="gap:0.45rem;">
                            <input id="eval-note-${escapeHtml(g.key)}" class="bk-input" style="flex:1;" value="${escapeHtml(pref.note || '')}" placeholder="Tulis refleksi pemahaman atau target perbaikan..." />
                            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-save-note="${escapeHtml(g.key)}">Simpan Catatan</button>
                          </div>
                        </div>
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <!-- AI Diagnostic Report -->
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <div>
              <h3 style="font-size:1.08rem;">Laporan Diagnostik AI Personal</h3>
              <p class="bk-text-muted" style="font-size:0.8rem;">Evaluasi menyeluruh kekuatan, titik lemah, dan rencana aksi 7 hari ke depan.</p>
            </div>
            <button type="button" class="bk-btn bk-btn--primary" id="an-gen-report" ${reportBusy ? 'disabled' : ''}>
              ${icon('sparkles', 16)}<span>${reportBusy ? 'Menyusun Laporan...' : 'Buat Laporan AI'}</span>
            </button>
          </div>
          ${aiReport ? `
            <div class="bk-card-elevated bk-stack" style="gap:0.75rem;">
              <p style="font-size:0.9rem;line-height:1.65;">${formatInlineRichHtml(aiReport.summary || '')}</p>
              <div class="bk-grid-2">
                <div>
                  <strong class="bk-text-emerald" style="font-size:0.84rem;">Kekuatan Utama</strong>
                  <ul style="padding-left:1.1rem;font-size:0.82rem;margin-top:0.35rem;">${(aiReport.strengths || []).map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>
                </div>
                <div>
                  <strong class="bk-text-amber" style="font-size:0.84rem;">Area Perlu Latihan</strong>
                  <ul style="padding-left:1.1rem;font-size:0.82rem;margin-top:0.35rem;">${(aiReport.weaknesses || []).map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
                </div>
              </div>
              <div>
                <strong class="bk-text-cyan" style="font-size:0.84rem;">Rencana Aksi Konkret</strong>
                <ul style="padding-left:1.1rem;font-size:0.82rem;margin-top:0.35rem;">${(aiReport.nextActions || []).map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    // Mount interactive canvas for open subject accordions
    groups.forEach((g) => {
      if (!openSubjects.has(g.key)) return;
      const gCompleted = g.quizzes.filter((x) => x.quiz.status === 'completed');
      const gAvg = gCompleted.length > 0
        ? Math.round(gCompleted.reduce((s, x) => s + Number(x.quiz.score || 0), 0) / gCompleted.length)
        : null;
      const pref = evalPrefs[g.key] || {};
      const activeRating = pref.rating || autoRatingFromScore(gAvg);
      const canvasEl = root.querySelector(`#eval-cv-${CSS.escape(g.key)}`);
      mountSubjectEvalCanvas(canvasEl, {
        subject: g.parentSubject,
        studentName: user.displayName || 'Pelajar',
        rating: activeRating,
        isAutoRating: !pref.rating,
        metrics: { docsCount: g.docs.length, quizzesCount: g.quizzes.length, avgScore: gAvg },
        onSelectRating: (nextRating) => {
          evalPrefs[g.key] = { ...evalPrefs[g.key], rating: nextRating };
          savePrefs();
          render();
        },
      });
    });

    root.querySelectorAll('[data-acc-subj]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-acc-subj');
        if (openSubjects.has(k)) openSubjects.delete(k); else openSubjects.add(k);
        render();
      });
    });

    root.querySelectorAll('[data-eval-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-eval-reset').replace('eval-cv-', '');
        if (evalPrefs[key]) delete evalPrefs[key].rating;
        savePrefs();
        render();
      });
    });

    root.querySelectorAll('[data-eval-png]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-eval-png');
        const c = root.querySelector(`#${CSS.escape(cid)}`);
        if (!c) return;
        const a = document.createElement('a');
        a.download = `${cid}.png`;
        a.href = c.toDataURL('image/png');
        a.click();
      });
    });

    root.querySelectorAll('[data-save-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-save-note');
        const val = root.querySelector(`#eval-note-${CSS.escape(key)}`)?.value || '';
        evalPrefs[key] = { ...evalPrefs[key], note: val };
        savePrefs();
        showToast('Catatan evaluasi mata pelajaran disimpan!', 'success');
      });
    });

    root.querySelector('#an-gen-report')?.addEventListener('click', async () => {
      reportBusy = true;
      render();
      try {
        aiReport = await api.post('/api/ai/learning-report', {
          displayName: user.displayName,
          educationLevel: user.educationLevel,
          xp: user.xp,
          streakDays: user.streakDays,
          documentsCount: docs.length,
          quizzes: completedQuizzes.map((q) => ({ title: q.title, subject: q.subject, score: q.score })),
          memories: (state.memories || []).map((m) => ({ subject: m.subject, topic: m.topic, needsPractice: m.needsPractice })),
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyusun laporan belajar.', 'error');
      } finally {
        reportBusy = false;
        render();
      }
    });
  };

  render();
}
