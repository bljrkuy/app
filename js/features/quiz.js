/* Adaptive Quiz Module — Anti-Repeat Question Diversity + Expand Knowledge + Diagnostic Evaluation + Question Visuals */
import { api } from '/js/api-client.js';
import { awardLearningXp, completeQuizRecord, createQuizRecord } from '/js/database.js';
import { cleanReadableText, escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { collectPreviousQuestionsForTopic, splitExplanationAndInsight } from '/js/quiz-diversity.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';
import { inferVisualSceneFromTopic, mountVisualConceptCanvas, renderVisualCanvasShellHtml } from '/js/features/visual-canvas.js';

export function renderQuizHtml() {
  return `<div id="quiz-module-root"></div>`;
}

export function mountQuiz(containerEl) {
  const root = containerEl.querySelector('#quiz-module-root');
  let mode = 'setup'; // 'setup' | 'running' | 'result'
  let activeQuiz = null;
  let answers = {};
  let activeVisualCleanup = null;
  let visibleVisualQId = null;
  let isBusy = false;

  const setupState = {
    sourceType: state.routeParams?.documentId ? 'doc' : 'topic',
    documentId: state.routeParams?.documentId || (state.documents[0]?.id || ''),
    topic: state.routeParams?.topic || '',
    subject: 'Otomatis sesuai topik',
    quizType: 'multiple_choice',
    difficulty: 'Sedang',
    questionCount: 5,
    expandKnowledge: true,
  };

  const cleanupVisual = () => {
    if (typeof activeVisualCleanup === 'function') {
      try { activeVisualCleanup(); } catch {}
      activeVisualCleanup = null;
    }
  };

  const render = () => {
    cleanupVisual();

    if (mode === 'running' && activeQuiz) {
      const qs = activeQuiz.questions || [];
      const answeredCount = qs.filter((q) => String(answers[q.id] || '').trim().length > 0).length;
      root.innerHTML = `
        <div class="bk-stack-lg">
          <div class="bk-card bk-between">
            <div>
              <span class="bk-badge">${escapeHtml(activeQuiz.subject)} &bull; ${escapeHtml(activeQuiz.difficulty)}</span>
              <h2 style="font-size:1.3rem;margin-top:0.35rem;">${escapeHtml(activeQuiz.title)}</h2>
            </div>
            <div class="bk-row" style="gap:0.6rem;">
              <span class="bk-badge bk-badge--amber font-mono-tabular">${answeredCount}/${qs.length} Dijawab</span>
              <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="quiz-cancel-btn">Batal</button>
            </div>
          </div>

          <div class="bk-stack" style="gap:1rem;">
            ${qs.map((q, idx) => `
              <div class="bk-card bk-stack" style="gap:0.75rem;">
                <div class="bk-between">
                  <span class="bk-badge">Soal ${idx + 1} (${escapeHtml(q.type || 'multiple_choice')})</span>
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-toggle-q-vis="${escapeHtml(q.id)}">
                    ${icon('sparkles', 13)}<span>${visibleVisualQId === q.id ? 'Tutup Visual' : 'Visualkan Soal'}</span>
                  </button>
                </div>
                <p style="font-size:1rem;font-weight:600;line-height:1.55;">${escapeHtml(cleanReadableText(q.prompt))}</p>

                ${visibleVisualQId === q.id ? `<div id="q-vis-slot-${escapeHtml(q.id)}"></div>` : ''}

                ${Array.isArray(q.options) && q.options.length > 0 ? `
                  <div class="bk-stack" style="gap:0.45rem;">
                    ${q.options.map((opt) => {
                      const picked = answers[q.id] === opt;
                      return `
                        <button type="button" data-pick-opt="${escapeHtml(q.id)}" data-opt-val="${escapeHtml(opt)}" class="bk-card-elevated bk-between" style="text-align:left;cursor:pointer;border-color:${picked ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${picked ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                          <span style="font-size:0.88rem;">${escapeHtml(cleanReadableText(opt))}</span>
                          ${picked ? `<span class="bk-text-cyan">${icon('check', 16)}</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  </div>
                ` : `
                  <textarea class="bk-textarea" rows="3" data-text-ans="${escapeHtml(q.id)}" placeholder="Ketik jawabanmu dengan jelas di sini...">${escapeHtml(answers[q.id] || '')}</textarea>
                `}
              </div>
            `).join('')}
          </div>

          <button type="button" class="bk-btn bk-btn--primary bk-btn--lg" id="quiz-submit-btn" ${isBusy ? 'disabled' : ''}>
            ${icon('check', 18)}
            <span>${isBusy ? 'AI Mengevaluasi Jawaban...' : 'Kumpulkan & Evaluasi Diagnosis'}</span>
          </button>
        </div>
      `;

      if (visibleVisualQId) {
        const targetQ = qs.find((item) => item.id === visibleVisualQId);
        const slot = root.querySelector(`#q-vis-slot-${CSS.escape(visibleVisualQId)}`);
        if (targetQ && slot) {
          const scene = inferVisualSceneFromTopic(targetQ.prompt, activeQuiz.subject, targetQ.explanation || '');
          slot.innerHTML = renderVisualCanvasShellHtml({ id: `q-vis-${targetQ.id}`, title: activeQuiz.title, scene, height: 240 });
          activeVisualCleanup = mountVisualConceptCanvas(slot.querySelector(`#q-vis-${targetQ.id}`), scene, {
            topic: targetQ.prompt,
            subject: activeQuiz.subject,
          });
        }
      }

      root.querySelector('#quiz-cancel-btn')?.addEventListener('click', () => {
        mode = 'setup';
        activeQuiz = null;
        render();
      });

      root.querySelectorAll('[data-toggle-q-vis]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qid = btn.getAttribute('data-toggle-q-vis');
          visibleVisualQId = visibleVisualQId === qid ? null : qid;
          render();
        });
      });

      root.querySelectorAll('[data-pick-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          answers[btn.getAttribute('data-pick-opt')] = btn.getAttribute('data-opt-val');
          render();
        });
      });

      root.querySelectorAll('[data-text-ans]').forEach((ta) => {
        ta.addEventListener('input', () => {
          answers[ta.getAttribute('data-text-ans')] = ta.value;
        });
      });

      root.querySelector('#quiz-submit-btn')?.addEventListener('click', async () => {
        if (isBusy) return;
        isBusy = true;
        render();
        try {
          const evalRes = await api.post('/api/ai/evaluate-quiz', {
            subject: activeQuiz.subject,
            title: activeQuiz.title,
            questions: activeQuiz.questions,
            answers,
          });
          const saved = await completeQuizRecord(activeQuiz.id, {
            answers,
            score: evalRes.score,
            correctCount: evalRes.correctCount,
            totalQuestions: activeQuiz.questions.length,
            diagnosticFeedback: evalRes.diagnosticFeedback,
            weakConcepts: evalRes.weakConcepts || [],
            questionEvaluations: evalRes.questionEvaluations || {},
          });
          const xpEarned = Math.max(15, Math.round((evalRes.score || 50) * 0.6));
          await awardLearningXp({
            xpDelta: xpEarned,
            studyMinutesDelta: 8,
            quizzesDelta: 1,
            badgeId: evalRes.score >= 85 ? 'quiz_champion' : undefined,
            soundKind: 'quiz_complete',
          });
          activeQuiz = saved;
          mode = 'result';
          showToast(`Kuis selesai! Skor kamu ${evalRes.score}% (+${xpEarned} XP)`, 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal mengevaluasi kuis.', 'error');
        } finally {
          isBusy = false;
          render();
        }
      });
      return;
    }

    if (mode === 'result' && activeQuiz) {
      const evalMap = activeQuiz.questionEvaluations || {};
      const score = Number(activeQuiz.score ?? 0);
      root.innerHTML = `
        <div class="bk-stack-lg">
          <div class="bk-card" style="background:linear-gradient(135deg, rgba(16,185,129,0.12), rgba(14,165,233,0.1));">
            <div class="bk-between">
              <div>
                <span class="bk-badge ${score >= 75 ? 'bk-badge--emerald' : 'bk-badge--amber'}">Hasil Evaluasi Kuis</span>
                <h2 style="font-size:1.45rem;margin-top:0.4rem;">${escapeHtml(activeQuiz.title)}</h2>
                <p class="bk-text-secondary" style="font-size:0.88rem;margin-top:0.35rem;line-height:1.55;">
                  ${formatInlineRichHtml(activeQuiz.diagnosticFeedback || '')}
                </p>
              </div>
              <div style="text-align:right;">
                <div class="font-mono-tabular" style="font-size:2.4rem;font-weight:800;color:${score >= 75 ? '#34d399' : '#fbbf24'};">${score}%</div>
                <div class="bk-text-muted" style="font-size:0.78rem;">${Number(activeQuiz.correctCount || 0)} dari ${(activeQuiz.questions || []).length} benar</div>
              </div>
            </div>
            ${Array.isArray(activeQuiz.weakConcepts) && activeQuiz.weakConcepts.length > 0 ? `
              <div class="bk-row" style="margin-top:0.85rem;gap:0.4rem;">
                <span class="bk-text-muted" style="font-size:0.78rem;">Perlu diperdalam:</span>
                ${activeQuiz.weakConcepts.map((wc) => `<span class="bk-badge bk-badge--amber">${escapeHtml(wc)}</span>`).join('')}
              </div>
            ` : ''}
          </div>

          <div class="bk-stack" style="gap:0.85rem;">
            ${(activeQuiz.questions || []).map((q, idx) => {
              const qe = evalMap[q.id];
              const isCorrect = qe ? qe.isCorrect : false;
              const isReasonable = qe?.verdict === 'reasonable_argument';
              const { mainExplanation, extraInsight } = splitExplanationAndInsight(q.explanation);
              return `
                <div class="bk-card bk-stack" style="gap:0.65rem;border-color:${isCorrect ? 'rgba(16,185,129,0.35)' : isReasonable ? 'rgba(56,189,248,0.4)' : 'rgba(244,63,94,0.35)'};">
                  <div class="bk-between">
                    <span class="bk-badge ${isCorrect ? 'bk-badge--emerald' : isReasonable ? '' : 'bk-badge--rose'}">
                      Soal ${idx + 1} &bull; ${isCorrect ? 'Benar' : isReasonable ? 'Penalaran Baik' : 'Perlu Revisi'}
                    </span>
                  </div>
                  <strong style="font-size:0.95rem;">${escapeHtml(cleanReadableText(q.prompt))}</strong>
                  <div class="bk-grid-2" style="font-size:0.84rem;">
                    <div class="bk-card-elevated">
                      <div class="bk-text-muted" style="font-size:0.72rem;">Jawabanmu</div>
                      <div style="margin-top:0.2rem;">${escapeHtml(activeQuiz.answers?.[q.id] || '(Tidak dijawab)')}</div>
                    </div>
                    <div class="bk-card-elevated">
                      <div class="bk-text-muted" style="font-size:0.72rem;">Kunci / Konsep Ideal</div>
                      <div style="margin-top:0.2rem;color:#34d399;font-weight:600;">${escapeHtml(cleanReadableText(q.correctAnswer || ''))}</div>
                    </div>
                  </div>
                  <div class="bk-text-secondary" style="font-size:0.85rem;line-height:1.6;">
                    ${qe?.feedback ? `<p style="margin-bottom:0.35rem;color:var(--text-primary);">${formatInlineRichHtml(qe.feedback)}</p>` : ''}
                    ${formatInlineRichHtml(mainExplanation)}
                  </div>
                  ${extraInsight ? `
                    <div class="bk-card-elevated" style="border-color:rgba(56,189,248,0.35);background:var(--accent-soft);font-size:0.82rem;line-height:1.55;">
                      <strong class="bk-text-cyan">Wawasan Tambahan:</strong> ${formatInlineRichHtml(extraInsight)}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>

          <div class="bk-row" style="gap:0.75rem;">
            <button type="button" class="bk-btn bk-btn--primary" id="quiz-new-btn">${icon('sparkles', 16)}<span>Buat Kuis Baru (Soal Berbeda)</span></button>
          </div>
        </div>
      `;

      root.querySelector('#quiz-new-btn')?.addEventListener('click', () => {
        mode = 'setup';
        activeQuiz = null;
        render();
      });
      return;
    }

    // Setup View
    const targetDoc = state.documents.find((d) => d.id === setupState.documentId);
    const topicName = setupState.sourceType === 'doc' ? (targetDoc?.title || '') : setupState.topic;
    const { previousQuestions, matchedQuizCount } = collectPreviousQuestionsForTopic(state.quizzes || [], {
      documentId: setupState.sourceType === 'doc' ? setupState.documentId : undefined,
      topic: topicName,
      subject: setupState.subject,
    });

    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-card bk-stack">
          <div>
            <h2 style="font-size:1.3rem;">Generator Kuis Adaptif &amp; Anti-Soal Sama</h2>
            <p class="bk-text-secondary" style="font-size:0.85rem;margin-top:0.2rem;">
              Setiap kuis baru otomatis menghindari ${previousQuestions.length} soal terdahulu &amp; memperluas wawasan antar konteks.
            </p>
          </div>

          <form id="quiz-setup-form" class="bk-stack">
            <div class="bk-tabs">
              <button type="button" class="bk-tab ${setupState.sourceType === 'topic' ? 'is-active' : ''}" data-q-src="topic">Topik Bebas</button>
              <button type="button" class="bk-tab ${setupState.sourceType === 'doc' ? 'is-active' : ''}" data-q-src="doc">Dari Materi Tersimpan (${state.documents.length})</button>
            </div>

            ${setupState.sourceType === 'doc' ? `
              <div>
                <label class="bk-label" for="qs-doc">Pilih Materi Pembelajaran</label>
                <select id="qs-doc" class="bk-select">
                  ${state.documents.length === 0
                    ? '<option value="">Belum ada materi — gunakan tab Topik Bebas</option>'
                    : state.documents.map((d) => `<option value="${escapeHtml(d.id)}" ${d.id === setupState.documentId ? 'selected' : ''}>${escapeHtml(d.title)} (${escapeHtml(d.subject)})</option>`).join('')}
                </select>
              </div>
            ` : `
              <div>
                <label class="bk-label" for="qs-topic">Topik Kuis</label>
                <input id="qs-topic" class="bk-input" value="${escapeHtml(setupState.topic)}" placeholder="Contoh: Teorema Pythagoras, Biologi Sel, PLSV..." required />
              </div>
            `}

            <div class="bk-grid-3">
              <div>
                <label class="bk-label" for="qs-subject">Mata Pelajaran</label>
                <select id="qs-subject" class="bk-select">
                  ${['Otomatis sesuai topik', 'Matematika', 'IPA', 'B. Indonesia', 'B. Inggris', 'IPS', 'Informatika', 'PPKn'].map((s) => `
                    <option value="${escapeHtml(s)}" ${setupState.subject === s ? 'selected' : ''}>${escapeHtml(s)}</option>
                  `).join('')}
                </select>
              </div>
              <div>
                <label class="bk-label" for="qs-type">Tipe Soal</label>
                <select id="qs-type" class="bk-select">
                  <option value="multiple_choice" ${setupState.quizType === 'multiple_choice' ? 'selected' : ''}>Pilihan Ganda</option>
                  <option value="true_false" ${setupState.quizType === 'true_false' ? 'selected' : ''}>Benar / Salah</option>
                  <option value="short_answer" ${setupState.quizType === 'short_answer' ? 'selected' : ''}>Isian Singkat</option>
                  <option value="essay" ${setupState.quizType === 'essay' ? 'selected' : ''}>Esai Analisis</option>
                  <option value="mixed" ${setupState.quizType === 'mixed' ? 'selected' : ''}>Campuran Variatif</option>
                </select>
              </div>
              <div>
                <label class="bk-label" for="qs-diff">Tingkat Kesulitan &amp; Jumlah</label>
                <div class="bk-row" style="gap:0.4rem;">
                  <select id="qs-diff" class="bk-select" style="flex:1;">
                    ${['Mudah', 'Sedang', 'Sulit', 'HOTS'].map((d) => `<option value="${d}" ${setupState.difficulty === d ? 'selected' : ''}>${d}</option>`).join('')}
                  </select>
                  <select id="qs-count" class="bk-select" style="width:90px;">
                    ${[3, 5, 8, 10].map((c) => `<option value="${c}" ${setupState.questionCount === c ? 'selected' : ''}>${c} Soal</option>`).join('')}
                  </select>
                </div>
              </div>
            </div>

            <label class="bk-card-elevated bk-row" style="cursor:pointer;gap:0.65rem;">
              <input type="checkbox" id="qs-expand" ${setupState.expandKnowledge ? 'checked' : ''} />
              <div style="font-size:0.84rem;">
                <strong>Perluas Wawasan &amp; Hindari Soal Repetitif</strong>
                <span class="bk-text-muted" style="display:block;font-size:0.76rem;">
                  ${matchedQuizCount > 0
                    ? `Terdeteksi ${matchedQuizCount} kuis serupa (${previousQuestions.length} soal akan dihindari agar kamu tidak menghafal pola yang sama).`
                    : 'Menghadirkan konteks lintas aplikasi nyata beserta Wawasan Tambahan pada setiap pembahasan.'}
                </span>
              </div>
            </label>

            <button type="submit" class="bk-btn bk-btn--primary bk-btn--lg" ${isBusy ? 'disabled' : ''}>
              ${icon('sparkles', 18)}
              <span>${isBusy ? 'Menyusun Soal Kuis Baru...' : 'Mulai Kuis Sekarang'}</span>
            </button>
          </form>
        </div>

        <!-- Quiz History -->
        <div class="bk-stack">
          <h3 style="font-size:1.05rem;">Riwayat Kuis (${(state.quizzes || []).length})</h3>
          <div class="bk-grid-2">
            ${(state.quizzes || []).slice(0, 8).map((q) => `
              <button type="button" class="bk-card-elevated bk-between" data-open-quiz="${escapeHtml(q.id)}" style="text-align:left;cursor:pointer;">
                <div style="min-width:0;flex:1;">
                  <strong class="truncate" style="display:block;font-size:0.9rem;">${escapeHtml(q.title)}</strong>
                  <span class="bk-text-muted" style="font-size:0.75rem;">${escapeHtml(q.subject)} &bull; ${(q.questions || []).length} soal</span>
                </div>
                <span class="bk-badge ${Number(q.score || 0) >= 75 ? 'bk-badge--emerald' : 'bk-badge--amber'} font-mono-tabular">
                  ${q.status === 'completed' ? `${Number(q.score || 0)}%` : 'Lanjutkan'}
                </span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-q-src]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setupState.sourceType = btn.getAttribute('data-q-src');
        render();
      });
    });

    root.querySelector('#qs-doc')?.addEventListener('change', (e) => { setupState.documentId = e.target.value; render(); });
    root.querySelector('#qs-topic')?.addEventListener('input', (e) => { setupState.topic = e.target.value; });
    root.querySelector('#qs-subject')?.addEventListener('change', (e) => { setupState.subject = e.target.value; render(); });
    root.querySelector('#qs-type')?.addEventListener('change', (e) => { setupState.quizType = e.target.value; });
    root.querySelector('#qs-diff')?.addEventListener('change', (e) => { setupState.difficulty = e.target.value; });
    root.querySelector('#qs-count')?.addEventListener('change', (e) => { setupState.questionCount = Number(e.target.value); });
    root.querySelector('#qs-expand')?.addEventListener('change', (e) => { setupState.expandKnowledge = e.target.checked; });

    root.querySelectorAll('[data-open-quiz]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.quizzes.find((q) => q.id === btn.getAttribute('data-open-quiz'));
        if (found) {
          activeQuiz = found;
          answers = { ...(found.answers || {}) };
          mode = found.status === 'completed' ? 'result' : 'running';
          render();
        }
      });
    });

    root.querySelector('#quiz-setup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isBusy) return;
      const doc = setupState.sourceType === 'doc' ? state.documents.find((d) => d.id === setupState.documentId) : null;
      const topic = setupState.sourceType === 'doc' ? (doc?.title || '') : setupState.topic.trim();
      if (!topic) {
        showToast('Pilih materi atau ketik topik kuis terlebih dahulu.', 'error');
        return;
      }

      const subject = setupState.subject === 'Otomatis sesuai topik' ? (doc?.subject || 'Umum') : setupState.subject;
      const { previousQuestions: prevQs } = collectPreviousQuestionsForTopic(state.quizzes || [], {
        documentId: doc?.id,
        topic,
        subject,
      });

      isBusy = true;
      render();
      try {
        const gen = await api.post('/api/ai/generate-quiz', {
          subject,
          topic,
          quizType: setupState.quizType,
          difficulty: setupState.difficulty,
          questionCount: setupState.questionCount,
          educationLevel: state.user?.educationLevel || 'Umum',
          documentContext: doc ? `${doc.summary}\n${doc.deepExplanation}` : undefined,
          previousQuestions: prevQs,
          expandKnowledge: setupState.expandKnowledge,
        });
        const created = await createQuizRecord({
          title: `Kuis: ${topic}`,
          subject,
          quizType: setupState.quizType,
          difficulty: setupState.difficulty,
          documentId: doc?.id,
          questions: gen.questions || [],
        });
        activeQuiz = created;
        answers = {};
        visibleVisualQId = null;
        mode = 'running';
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membuat kuis.', 'error');
      } finally {
        isBusy = false;
        render();
      }
    });
  };

  render();
  return cleanupVisual;
}
