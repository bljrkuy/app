/* AI Tutor — 4 Personas, 7 Modes, Session History, Document Context, AI Memory, Live Voice, Visual Canvas */
import { api } from '/js/api-client.js';
import { awardLearningXp, createMemory, deleteMemory } from '/js/database.js';
import { escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { setState, state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';
import { mountVisualConceptCanvas, renderVisualCanvasShellHtml } from '/js/features/visual-canvas.js';

const PERSONAS = [
  { id: 'bu_elina', name: 'Bu Elina', role: 'Guru Sabar & Terstruktur', desc: 'Menjelaskan pelan langkah demi langkah dengan contoh hangat.' },
  { id: 'kak_handi', name: 'Kak Handi', role: 'Mentor Santai & Praktis', desc: 'Analogi kehidupan sehari-hari, lugas, dan memotivasi.' },
  { id: 'prof_raka', name: 'Prof. Raka', role: 'Dosen & Peneliti Mendalam', desc: 'Pembuktian matematis, riset, dan ketelitian ilmiah.' },
  { id: 'coach_sinta', name: 'Coach Sinta', role: 'Pelatih Ujian & Strategi', desc: 'Trik cepat UTBK/ujian, jebakan soal, dan manajemen waktu.' },
];

const MODES = [
  { id: 'step_by_step', label: 'Step-by-step' },
  { id: 'socratic', label: 'Socratic' },
  { id: 'analogy', label: 'Analogi' },
  { id: 'practice', label: 'Latihan Soal' },
  { id: 'exam_sim', label: 'Simulasi Ujian' },
  { id: 'quick_summary', label: 'Ringkas Cepat' },
  { id: 'brainstorm', label: 'Brainstorm' },
];

export function renderAiTutorHtml() {
  return `<div id="ai-tutor-root"></div>`;
}

export function mountAiTutor(containerEl) {
  const root = containerEl.querySelector('#ai-tutor-root');
  let persona = 'bu_elina';
  let mode = 'step_by_step';
  let selectedDocId = '';
  let includeVisual = true;
  let studyBuddy = false;
  let voiceAutoSpeak = false;
  let activeSessionId = (state.sessions || []).find((s) => s.roomFeature !== 'debate')?.id || '';
  let messages = [];
  let sending = false;
  let listening = false;
  let recognition = null;
  let visualCleanups = [];

  const clearVisuals = () => {
    visualCleanups.forEach((fn) => { try { fn(); } catch {} });
    visualCleanups = [];
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  };

  const loadSessionMessages = async (sid) => {
    if (!sid) { messages = []; render(); return; }
    try {
      const res = await api.get(`/api/user/tutor-sessions/${encodeURIComponent(sid)}/messages`);
      messages = res.messages || [];
    } catch {
      messages = [];
    }
    render();
  };

  const speakText = (txt) => {
    if (!('speechSynthesis' in window) || !voiceAutoSpeak) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(txt || '').slice(0, 600));
    utter.lang = 'id-ID';
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  const render = () => {
    clearVisuals();
    const tutorSessions = (state.sessions || []).filter((s) => s.roomFeature !== 'debate');
    const docs = state.documents || [];
    const memories = state.memories || [];

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Top Persona & Mode Controls -->
        <div class="bk-card bk-stack" style="gap:0.85rem;">
          <div class="bk-between">
            <div>
              <h2 style="font-size:1.25rem;">AI Tutor BelajarKuy</h2>
              <p class="bk-text-muted" style="font-size:0.8rem;">Pilih mentor &amp; pendekatan pedagogi yang paling nyaman untukmu.</p>
            </div>
            <div class="bk-row" style="gap:0.45rem;">
              <button type="button" class="bk-btn bk-btn--sm ${studyBuddy ? 'bk-btn--primary' : 'bk-btn--secondary'}" id="tutor-buddy-btn">
                ${icon('sparkles', 14)}<span>Study Buddy: ${studyBuddy ? 'ON' : 'OFF'}</span>
              </button>
              <button type="button" class="bk-btn bk-btn--sm ${voiceAutoSpeak ? 'bk-btn--primary' : 'bk-btn--secondary'}" id="tutor-tts-btn">
                ${icon('volume2', 14)}<span>Suara AI: ${voiceAutoSpeak ? 'ON' : 'OFF'}</span>
              </button>
              <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="tutor-new-sess">
                ${icon('plus', 14)}<span>Sesi Baru</span>
              </button>
            </div>
          </div>

          <!-- 4 Personas -->
          <div class="bk-grid-4">
            ${PERSONAS.map((p) => `
              <button type="button" data-t-persona="${p.id}" class="bk-card-elevated" style="text-align:left;cursor:pointer;padding:0.75rem;border-color:${persona === p.id ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${persona === p.id ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                <strong style="font-size:0.86rem;display:block;">${escapeHtml(p.name)}</strong>
                <span class="bk-text-cyan" style="font-size:0.71rem;display:block;">${escapeHtml(p.role)}</span>
                <span class="bk-text-muted" style="font-size:0.71rem;display:block;margin-top:0.2rem;">${escapeHtml(p.desc)}</span>
              </button>
            `).join('')}
          </div>

          <!-- 7 Modes + Document Context -->
          <div class="bk-between" style="gap:0.6rem;">
            <div class="bk-row" style="gap:0.35rem;">
              ${MODES.map((m) => `
                <button type="button" data-t-mode="${m.id}" class="bk-btn bk-btn--sm ${mode === m.id ? 'bk-btn--primary' : 'bk-btn--ghost'}">
                  ${escapeHtml(m.label)}
                </button>
              `).join('')}
            </div>
            <div class="bk-row" style="gap:0.5rem;">
              <select id="tutor-doc-ctx" class="bk-select" style="max-width:240px;padding:0.42rem 0.7rem;font-size:0.78rem;">
                <option value="">Konteks Umum (Tanpa Dokumen)</option>
                ${docs.map((d) => `<option value="${escapeHtml(d.id)}" ${selectedDocId === d.id ? 'selected' : ''}>Materi: ${escapeHtml(d.title)}</option>`).join('')}
              </select>
              <label class="bk-row" style="font-size:0.78rem;gap:0.3rem;cursor:pointer;">
                <input type="checkbox" id="tutor-vis-chk" ${includeVisual ? 'checked' : ''} />
                <span>Sertakan Visual</span>
              </label>
            </div>
          </div>
        </div>

        <!-- Chat + Sidebar History/Memories -->
        <div style="display:grid;grid-template-columns:1fr;gap:1rem;" class="tutor-grid-wrap">
          <div class="bk-card" style="display:flex;flex-direction:column;height:560px;padding:0;overflow:hidden;">
            <div id="tutor-chat-scroll" style="flex:1;overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:0.85rem;">
              ${messages.length === 0 ? `
                <div style="margin:auto;text-align:center;max-width:440px;padding:1.5rem;">
                  <div class="bk-text-cyan" style="margin-bottom:0.5rem;">${icon('bot', 34)}</div>
                  <strong style="font-size:1.05rem;">Mulai Percakapan dengan ${escapeHtml(PERSONAS.find((p) => p.id === persona)?.name || 'AI Tutor')}</strong>
                  <p class="bk-text-muted" style="font-size:0.84rem;margin-top:0.35rem;">
                    Tanyakan soal matematika yang macet, minta penjelasan langkah demi langkah, atau gunakan tombol Mikrofon untuk bicara langsung.
                  </p>
                </div>
              ` : messages.map((msg, idx) => `
                <div style="display:flex;flex-direction:column;align-items:${msg.sender === 'user' ? 'flex-end' : 'flex-start'};gap:0.4rem;">
                  <div class="bk-card-elevated" style="max-width:86%;background:${msg.sender === 'user' ? 'var(--accent)' : 'var(--bg-surface-elevated)'};color:${msg.sender === 'user' ? 'var(--accent-contrast)' : 'var(--text-primary)'};padding:0.8rem 1rem;">
                    <div style="font-size:0.7rem;opacity:0.8;margin-bottom:0.25rem;font-weight:700;">
                      ${msg.sender === 'user' ? 'Kamu' : escapeHtml(PERSONAS.find((p) => p.id === (msg.persona || persona))?.name || 'AI Tutor')}
                    </div>
                    <div style="font-size:0.88rem;line-height:1.6;">${formatInlineRichHtml(msg.content)}</div>
                  </div>
                  ${msg.sender === 'ai' && msg.visualScene ? `
                    <div style="width:100%;max-width:560px;">
                      ${renderVisualCanvasShellHtml({ id: `tutor-vis-${idx}`, title: msg.visualScene.title || 'Visual Konsep', scene: msg.visualScene, height: 240 })}
                    </div>
                  ` : ''}
                </div>
              `).join('')}
            </div>

            <form id="tutor-chat-form" style="padding:0.85rem;border-top:1px solid var(--border-hairline);display:flex;gap:0.5rem;align-items:center;">
              <button type="button" class="bk-btn ${listening ? 'bk-btn--danger-solid' : 'bk-btn--secondary'} bk-btn--icon" id="tutor-mic-btn" title="Bicara ke AI Tutor">
                ${icon('mic', 17)}
              </button>
              <input id="tutor-msg-input" class="bk-input" style="flex:1;" placeholder="Tanya apa saja, misal: Jelaskan teorema Pythagoras dari nol..." required ${sending ? 'disabled' : ''} />
              <button type="submit" class="bk-btn bk-btn--primary" id="tutor-send-btn" ${sending ? 'disabled' : ''}>
                ${icon('send', 16)}<span>${sending ? 'Mengetik...' : 'Kirim'}</span>
              </button>
            </form>
          </div>

          <!-- Sessions & AI Memories Bar -->
          <div class="bk-grid-2">
            <div class="bk-card bk-stack" style="gap:0.55rem;">
              <strong style="font-size:0.9rem;">Riwayat Sesi (${tutorSessions.length})</strong>
              <div class="bk-stack" style="gap:0.4rem;max-height:170px;overflow-y:auto;">
                ${tutorSessions.length === 0
                  ? '<span class="bk-text-muted" style="font-size:0.8rem;">Belum ada riwayat sesi.</span>'
                  : tutorSessions.slice(0, 10).map((s) => `
                    <button type="button" data-pick-sess="${escapeHtml(s.id)}" class="bk-btn bk-btn--sm ${activeSessionId === s.id ? 'bk-btn--primary' : 'bk-btn--secondary'}" style="justify-content:space-between;width:100%;">
                      <span class="truncate">${escapeHtml(s.title)}</span>
                      <span style="font-size:0.7rem;opacity:0.8;">${escapeHtml(s.persona)}</span>
                    </button>
                  `).join('')}
              </div>
            </div>

            <div class="bk-card bk-stack" style="gap:0.55rem;">
              <div class="bk-between">
                <strong style="font-size:0.9rem;">Memori AI Pribadi (${memories.length})</strong>
                <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="tutor-add-mem">${icon('plus', 13)}<span>Catat Memori</span></button>
              </div>
              <div class="bk-stack" style="gap:0.4rem;max-height:170px;overflow-y:auto;">
                ${memories.length === 0
                  ? '<span class="bk-text-muted" style="font-size:0.8rem;">Simpan catatan progres agar AI selalu mengingat kekuatan &amp; kelemahanmu.</span>'
                  : memories.map((m) => `
                    <div class="bk-card-elevated bk-between" style="padding:0.55rem 0.7rem;">
                      <div style="min-width:0;">
                        <strong style="font-size:0.8rem;">${escapeHtml(m.topic)} (${escapeHtml(m.subject)})</strong>
                        <div class="bk-text-muted truncate" style="font-size:0.72rem;">Paham: ${escapeHtml(m.understoodConcepts || '-')} | Latih: ${escapeHtml(m.needsPractice || '-')}</div>
                      </div>
                      <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-mem="${escapeHtml(m.id)}">${icon('trash', 12)}</button>
                    </div>
                  `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Mount any inline visual canvases
    messages.forEach((msg, idx) => {
      if (msg.sender === 'ai' && msg.visualScene) {
        const c = root.querySelector(`#tutor-vis-${idx}`);
        if (c) visualCleanups.push(mountVisualConceptCanvas(c, msg.visualScene, { topic: msg.content.slice(0, 60) }));
      }
    });

    const scrollBox = root.querySelector('#tutor-chat-scroll');
    if (scrollBox) scrollBox.scrollTop = scrollBox.scrollHeight;

    root.querySelectorAll('[data-t-persona]').forEach((btn) => {
      btn.addEventListener('click', () => { persona = btn.getAttribute('data-t-persona'); render(); });
    });
    root.querySelectorAll('[data-t-mode]').forEach((btn) => {
      btn.addEventListener('click', () => { mode = btn.getAttribute('data-t-mode'); render(); });
    });
    root.querySelector('#tutor-doc-ctx')?.addEventListener('change', (e) => { selectedDocId = e.target.value; });
    root.querySelector('#tutor-vis-chk')?.addEventListener('change', (e) => { includeVisual = e.target.checked; });
    root.querySelector('#tutor-buddy-btn')?.addEventListener('click', () => { studyBuddy = !studyBuddy; render(); });
    root.querySelector('#tutor-tts-btn')?.addEventListener('click', () => { voiceAutoSpeak = !voiceAutoSpeak; render(); });

    root.querySelector('#tutor-new-sess')?.addEventListener('click', async () => {
      const res = await api.post('/api/user/tutor-sessions', { persona, mode, roomFeature: 'tutor', title: `Sesi ${new Date().toLocaleTimeString('id-ID')}` });
      setState({ sessions: [res.session, ...(state.sessions || [])] });
      activeSessionId = res.session.id;
      messages = [];
      render();
    });

    root.querySelectorAll('[data-pick-sess]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSessionId = btn.getAttribute('data-pick-sess');
        loadSessionMessages(activeSessionId);
      });
    });

    root.querySelector('#tutor-add-mem')?.addEventListener('click', async () => {
      const lastUserMsg = [...messages].reverse().find((m) => m.sender === 'user')?.content || 'Topik Belajar';
      try {
        await createMemory({
          subject: docs.find((d) => d.id === selectedDocId)?.subject || 'Umum',
          topic: lastUserMsg.slice(0, 60),
          understoodConcepts: 'Sudah berdiskusi bersama AI Tutor',
          needsPractice: 'Latihan soal lanjutan',
        });
        showToast('Memori belajar ditambahkan!', 'success');
        render();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah memori.', 'error');
      }
    });

    root.querySelectorAll('[data-del-mem]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await deleteMemory(btn.getAttribute('data-del-mem')).catch(() => {});
        render();
      });
    });

    root.querySelector('#tutor-mic-btn')?.addEventListener('click', () => {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showToast('Browser ini belum mendukung Speech-to-Text.', 'error');
        return;
      }
      if (listening && recognition) {
        recognition.stop();
        listening = false;
        render();
        return;
      }
      recognition = new SpeechRec();
      recognition.lang = 'id-ID';
      recognition.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const inp = root.querySelector('#tutor-msg-input');
        if (inp) inp.value = transcript;
        listening = false;
        render();
      };
      recognition.onerror = () => { listening = false; render(); };
      recognition.onend = () => { listening = false; };
      listening = true;
      recognition.start();
      render();
    });

    root.querySelector('#tutor-chat-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      const inp = root.querySelector('#tutor-msg-input');
      const text = inp?.value.trim() || '';
      if (!text) return;

      sending = true;
      try {
        if (!activeSessionId) {
          const created = await api.post('/api/user/tutor-sessions', {
            persona,
            mode,
            roomFeature: 'tutor',
            title: text.slice(0, 60),
          });
          setState({ sessions: [created.session, ...(state.sessions || [])] });
          activeSessionId = created.session.id;
        }

        const userMsg = { id: `tmp_u_${Date.now()}`, sender: 'user', content: text };
        messages.push(userMsg);
        render();

        await api.post(`/api/user/tutor-sessions/${encodeURIComponent(activeSessionId)}/messages`, {
          sender: 'user',
          content: text,
          sessionTitle: messages.length <= 1 ? text.slice(0, 60) : undefined,
        }).catch(() => {});

        const doc = docs.find((d) => d.id === selectedDocId);
        const memSummary = memories.slice(0, 5).map((m) => `${m.topic}: ${m.understoodConcepts} / ${m.needsPractice}`).join('\n');

        const aiRes = await api.post('/api/ai/tutor-chat', {
          persona,
          mode,
          roomFeature: studyBuddy ? 'study_buddy' : 'tutor',
          message: text,
          history: messages.slice(-10).map((m) => ({ sender: m.sender, content: m.content })),
          documentContext: doc ? `${doc.title}\n${doc.summary}\n${doc.deepExplanation}` : undefined,
          memoryContext: memSummary || undefined,
          educationLevel: state.user?.educationLevel || 'Umum',
          includeVisual,
          brainstormMode: mode === 'brainstorm',
        });

        const aiMsg = {
          id: `tmp_a_${Date.now()}`,
          sender: 'ai',
          persona,
          content: aiRes.reply,
          visualScene: aiRes.visualScene,
        };
        messages.push(aiMsg);

        await api.post(`/api/user/tutor-sessions/${encodeURIComponent(activeSessionId)}/messages`, {
          sender: 'ai',
          persona,
          content: aiRes.reply,
          visualScene: aiRes.visualScene,
        }).catch(() => {});

        await awardLearningXp({ xpDelta: 10, studyMinutesDelta: 3, badgeId: 'critical_thinker' }).catch(() => {});
        speakText(aiRes.reply);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghubungi AI Tutor.', 'error');
      } finally {
        sending = false;
        render();
      }
    });
  };

  if (activeSessionId) {
    loadSessionMessages(activeSessionId);
  } else {
    render();
  }
  return clearVisuals;
}
