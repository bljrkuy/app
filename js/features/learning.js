/* Pusat Belajar (Learning Center) — File Upload / Text / Quick Topic -> AI Pipeline -> 7 Interactive Result Tabs + Realistic Whiteboard */
import { api } from '/js/api-client.js';
import {
  awardLearningXp,
  deleteNote,
  saveDocument,
  saveNote,
  updateDocumentVisuals,
} from '/js/database.js';
import { cleanReadableText, escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { navigateTo } from '/js/router.js';
import { state } from '/js/session.js';
import { renderKeyPointsGridHtml } from '/js/components/key-points-grid.js';
import { bindSmartHighlightReader, renderSmartHighlightReaderHtml } from '/js/components/smart-highlight-reader.js';
import { showToast } from '/js/components/toast.js';
import { inferVisualSceneFromTopic, mountVisualConceptCanvas, renderVisualCanvasShellHtml } from '/js/features/visual-canvas.js';
import { openWhiteboardModal } from '/js/features/whiteboard.js';

const RESULT_TABS = [
  { id: 'deep', label: 'Penjelasan Mendalam', icon: 'bookOpen' },
  { id: 'visual', label: 'Visual Konsep', icon: 'sparkles' },
  { id: 'concepts', label: 'Poin & Rumus', icon: 'zap' },
  { id: 'flashcards', label: 'Flashcard', icon: 'rotateCcw' },
  { id: 'mindmap', label: 'Mind Map', icon: 'database' },
  { id: 'highlight', label: 'Sorotan Cerdas', icon: 'fileText' },
  { id: 'qa_notes', label: 'Tanya AI & Catatan', icon: 'messageSquare' },
];

export function renderLearningHtml() {
  return `<div id="learning-module-root"></div>`;
}

export function mountLearning(containerEl) {
  const root = containerEl.querySelector('#learning-module-root');
  let inputTab = 'upload'; // 'upload' | 'text' | 'topic'
  let selectedFile = null;
  let activeDoc = null;
  let activeTab = 'deep';
  let flashcardIdx = 0;
  let flashcardFlipped = false;
  let visualCleanup = null;
  let qaMessages = [];
  let processing = false;

  if (state.routeParams?.docId) {
    const found = state.documents.find((d) => d.id === state.routeParams.docId);
    if (found) activeDoc = found;
  } else if (state.documents.length > 0 && !activeDoc) {
    // Allow viewing most recent or showing input hub cleanly
  }

  const clearVisualCanvas = () => {
    if (typeof visualCleanup === 'function') {
      try { visualCleanup(); } catch {}
      visualCleanup = null;
    }
  };

  const renderResultTabsContent = (doc) => {
    const bodyEl = root.querySelector('#learn-tab-content');
    if (!bodyEl) return;
    clearVisualCanvas();

    if (activeTab === 'deep') {
      bodyEl.innerHTML = `
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <h3 style="font-size:1.1rem;">Penjelasan Mendalam</h3>
            <span class="bk-badge">${escapeHtml(doc.subject || 'Umum')}</span>
          </div>
          <div class="bk-text-secondary" style="line-height:1.78;font-size:0.93rem;">
            ${formatInlineRichHtml(doc.deepExplanation || doc.summary || 'Materi siap dipelajari.')}
          </div>
          ${Array.isArray(doc.learningObjectives) && doc.learningObjectives.length > 0 ? `
            <div class="bk-card-elevated bk-stack" style="gap:0.5rem;margin-top:0.5rem;">
              <strong style="font-size:0.88rem;">Tujuan Pembelajaran Utama:</strong>
              <ul style="padding-left:1.2rem;margin:0;display:flex;flex-direction:column;gap:0.35rem;font-size:0.85rem;color:var(--text-secondary);">
                ${doc.learningObjectives.map((obj) => `<li>${escapeHtml(cleanReadableText(obj))}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
          ${Array.isArray(doc.references) && doc.references.length > 0 ? `
            <div class="bk-card-elevated bk-stack" style="gap:0.45rem;">
              <strong style="font-size:0.86rem;">Sumber &amp; Referensi Bacaan:</strong>
              ${doc.references.map((r) => `
                <div style="font-size:0.82rem;">
                  <strong>${escapeHtml(r.title || 'Referensi')}</strong> &mdash; <span class="bk-text-muted">${escapeHtml(r.note || '')}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    } else if (activeTab === 'visual') {
      const savedScene = doc.mindMap?.visualScenes?.[0];
      const scene = savedScene || inferVisualSceneFromTopic(doc.title, doc.subject, doc.summary, doc.deepExplanation);
      bodyEl.innerHTML = renderVisualCanvasShellHtml({
        id: 'learning-visual-canvas',
        title: doc.title,
        scene,
        height: 350,
      });
      const canvasEl = bodyEl.querySelector('#learning-visual-canvas');
      visualCleanup = mountVisualConceptCanvas(canvasEl, scene, {
        topic: doc.title,
        subject: doc.subject,
        context: doc.summary,
        onRegenerate: (newScene) => {
          updateDocumentVisuals(doc.id, [newScene]).catch(() => {});
        },
      });
    } else if (activeTab === 'concepts') {
      bodyEl.innerHTML = renderKeyPointsGridHtml(doc.concepts || []);
    } else if (activeTab === 'flashcards') {
      const cards = doc.flashcards || [];
      if (cards.length === 0) {
        bodyEl.innerHTML = '<div class="bk-card bk-text-muted">Belum ada flashcard untuk materi ini.</div>';
        return;
      }
      const card = cards[flashcardIdx % cards.length];
      bodyEl.innerHTML = `
        <div class="bk-stack" style="align-items:center;">
          <div class="bk-between" style="width:100%;max-width:640px;">
            <span class="bk-badge">Kartu ${(flashcardIdx % cards.length) + 1} dari ${cards.length}</span>
            <span class="bk-text-muted" style="font-size:0.78rem;">Klik kartu untuk membalik soal &amp; jawaban</span>
          </div>
          <div class="bk-card-elevated flashcard-box" id="fc-box" style="width:100%;max-width:640px;">
            <span class="bk-badge ${flashcardFlipped ? 'bk-badge--emerald' : 'bk-badge--amber'}" style="margin-bottom:0.85rem;">
              ${flashcardFlipped ? 'JAWABAN' : 'PERTANYAAN'}
            </span>
            <p style="font-size:1.08rem;font-weight:600;line-height:1.6;">
              ${escapeHtml(cleanReadableText(flashcardFlipped ? card.answer : card.question))}
            </p>
          </div>
          <div class="bk-row" style="gap:0.75rem;">
            <button type="button" class="bk-btn bk-btn--secondary" id="fc-prev">${icon('chevronLeft', 16)}<span>Sebelumnya</span></button>
            <button type="button" class="bk-btn bk-btn--primary" id="fc-flip">${icon('rotateCcw', 16)}<span>Balik Kartu</span></button>
            <button type="button" class="bk-btn bk-btn--secondary" id="fc-next"><span>Berikutnya</span>${icon('chevronRight', 16)}</button>
          </div>
        </div>
      `;
      const flip = () => {
        flashcardFlipped = !flashcardFlipped;
        renderResultTabsContent(doc);
      };
      bodyEl.querySelector('#fc-box')?.addEventListener('click', flip);
      bodyEl.querySelector('#fc-flip')?.addEventListener('click', flip);
      bodyEl.querySelector('#fc-prev')?.addEventListener('click', () => {
        flashcardIdx = (flashcardIdx - 1 + cards.length) % cards.length;
        flashcardFlipped = false;
        renderResultTabsContent(doc);
      });
      bodyEl.querySelector('#fc-next')?.addEventListener('click', () => {
        flashcardIdx = (flashcardIdx + 1) % cards.length;
        flashcardFlipped = false;
        renderResultTabsContent(doc);
      });
    } else if (activeTab === 'mindmap') {
      const mm = doc.mindMap || { center: doc.title, branches: [] };
      const branches = Array.isArray(mm.branches) ? mm.branches : [];
      bodyEl.innerHTML = `
        <div class="bk-card bk-stack">
          <div style="text-align:center;padding:1rem;background:var(--accent-soft);border:1px solid rgba(56,189,248,0.35);border-radius:1rem;">
            <span class="bk-badge">Pusat Konsep</span>
            <h3 style="font-size:1.2rem;margin-top:0.4rem;">${escapeHtml(cleanReadableText(mm.center || doc.title))}</h3>
          </div>
          <div class="bk-grid-2">
            ${branches.length === 0
              ? '<div class="bk-text-muted">Belum ada cabang mind map.</div>'
              : branches.map((br, i) => `
                <div class="bk-card-elevated bk-stack" style="gap:0.5rem;">
                  <div class="bk-row" style="gap:0.45rem;">
                    <span class="bk-badge">${i + 1}</span>
                    <strong style="font-size:0.95rem;">${escapeHtml(cleanReadableText(br.label || 'Cabang'))}</strong>
                  </div>
                  <ul style="padding-left:1.15rem;margin:0;color:var(--text-secondary);font-size:0.84rem;display:flex;flex-direction:column;gap:0.3rem;">
                    ${(br.children || []).map((ch) => `<li>${escapeHtml(cleanReadableText(ch))}</li>`).join('')}
                  </ul>
                </div>
              `).join('')}
          </div>
        </div>
      `;
    } else if (activeTab === 'highlight') {
      bodyEl.innerHTML = renderSmartHighlightReaderHtml({
        text: doc.sourceExcerpt || doc.deepExplanation || doc.summary,
        title: doc.title,
      });
      bindSmartHighlightReader(bodyEl, doc.id);
    } else if (activeTab === 'qa_notes') {
      const docNotes = (state.notes || []).filter((n) => n.documentId === doc.id);
      bodyEl.innerHTML = `
        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h3 style="font-size:1rem;">Tanya AI Tentang Materi Ini</h3>
            <div id="doc-qa-feed" class="bk-stack" style="max-height:280px;overflow-y:auto;gap:0.5rem;">
              ${qaMessages.length === 0
                ? '<div class="bk-text-muted" style="font-size:0.82rem;">Ajukan pertanyaan spesifik tentang bagian materi yang masih membingungkan.</div>'
                : qaMessages.map((m) => `
                  <div class="bk-card-elevated" style="background:${m.role === 'user' ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};padding:0.7rem;">
                    <strong style="font-size:0.74rem;">${m.role === 'user' ? 'Kamu' : 'Bu Elina (AI Tutor)'}</strong>
                    <div style="font-size:0.84rem;margin-top:0.2rem;line-height:1.5;">${formatInlineRichHtml(m.text)}</div>
                  </div>
                `).join('')}
            </div>
            <form id="doc-qa-form" class="bk-row" style="gap:0.5rem;">
              <input id="doc-qa-input" class="bk-input" style="flex:1;" placeholder="Tanya bagian yang kurang jelas..." required />
              <button type="submit" class="bk-btn bk-btn--primary" id="doc-qa-submit">${icon('send', 15)}</button>
            </form>
          </div>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1rem;">Catatan Pribadi Materi</h3>
            <form id="doc-note-form" class="bk-stack" style="gap:0.5rem;">
              <input id="doc-note-title" class="bk-input" placeholder="Judul catatan..." required />
              <textarea id="doc-note-content" class="bk-textarea" rows="3" placeholder="Tulis rangkuman versimu sendiri..." required></textarea>
              <button type="submit" class="bk-btn bk-btn--secondary">${icon('plus', 15)}<span>Simpan Catatan</span></button>
            </form>
            <div class="bk-stack" style="gap:0.45rem;max-height:220px;overflow-y:auto;">
              ${docNotes.map((n) => `
                <div class="bk-card-elevated bk-between" style="align-items:flex-start;">
                  <div>
                    <strong style="font-size:0.84rem;">${escapeHtml(n.title)}</strong>
                    <p class="bk-text-secondary" style="font-size:0.8rem;margin-top:0.2rem;">${escapeHtml(n.content)}</p>
                  </div>
                  <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-doc-note="${escapeHtml(n.id)}">${icon('trash', 13)}</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;

      bodyEl.querySelector('#doc-qa-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = bodyEl.querySelector('#doc-qa-input');
        const submitBtn = bodyEl.querySelector('#doc-qa-submit');
        const msg = input.value.trim();
        if (!msg) return;
        input.value = '';
        submitBtn.disabled = true;
        qaMessages.push({ role: 'user', text: msg });
        renderResultTabsContent(doc);
        try {
          const res = await api.post('/api/ai/tutor-chat', {
            persona: 'bu_elina',
            mode: 'step_by_step',
            message: msg,
            documentContext: `${doc.title}\n${doc.summary}\n${doc.deepExplanation}`,
            educationLevel: state.user?.educationLevel || 'Umum',
            includeVisual: false,
          });
          qaMessages.push({ role: 'ai', text: res.reply });
        } catch (err) {
          qaMessages.push({ role: 'ai', text: err instanceof Error ? err.message : 'Gagal menghubungi AI.' });
        }
        renderResultTabsContent(doc);
      });

      bodyEl.querySelector('#doc-note-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = bodyEl.querySelector('#doc-note-title').value.trim();
        const content = bodyEl.querySelector('#doc-note-content').value.trim();
        if (!title || !content) return;
        try {
          await saveNote({ documentId: doc.id, title, content });
          showToast('Catatan tersimpan!', 'success');
          renderResultTabsContent(doc);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal menyimpan catatan.', 'error');
        }
      });

      bodyEl.querySelectorAll('[data-del-doc-note]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await deleteNote(btn.getAttribute('data-del-doc-note')).catch(() => {});
          renderResultTabsContent(doc);
        });
      });
    }
  };

  const renderMain = () => {
    clearVisualCanvas();
    if (activeDoc) {
      root.innerHTML = `
        <div class="bk-stack-lg">
          <div class="bk-between">
            <button type="button" class="bk-btn bk-btn--secondary" id="learn-back-hub">
              ${icon('chevronLeft', 16)}<span>Proses Materi Lain</span>
            </button>
            <div class="bk-row" style="gap:0.5rem;">
              <button type="button" class="bk-btn bk-btn--secondary" id="learn-open-whiteboard">
                ${icon('chalkboard', 16)}<span>Buka Papan Tulis Realistis</span>
              </button>
              <button type="button" class="bk-btn bk-btn--primary" id="learn-make-quiz">
                ${icon('helpCircle', 16)}<span>Buat Kuis dari Materi Ini</span>
              </button>
            </div>
          </div>

          <!-- Pembahasan Inti Card -->
          <div class="bk-card" style="background:linear-gradient(135deg, rgba(14,165,233,0.12), rgba(16,185,129,0.06));">
            <div class="bk-between" style="margin-bottom:0.5rem;">
              <span class="bk-badge bk-badge--emerald">Pembahasan Inti</span>
              <span class="bk-badge">${escapeHtml(activeDoc.subject || 'Umum')}</span>
            </div>
            <h2 style="font-size:1.45rem;">${escapeHtml(activeDoc.title)}</h2>
            <p class="bk-text-secondary" style="margin-top:0.5rem;line-height:1.7;font-size:0.94rem;">
              ${formatInlineRichHtml(activeDoc.summary || '')}
            </p>
            <div class="bk-row" style="margin-top:0.85rem;gap:0.4rem;">
              ${(activeDoc.tags || []).map((t) => `<span class="bk-badge">#${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>

          <!-- 7 Interactive Tabs -->
          <div class="bk-tabs" id="learn-tabs">
            ${RESULT_TABS.map((t) => `
              <button type="button" class="bk-tab ${activeTab === t.id ? 'is-active' : ''}" data-ltab="${t.id}">
                ${icon(t.icon, 14)}<span>${escapeHtml(t.label)}</span>
              </button>
            `).join('')}
          </div>

          <div id="learn-tab-content"></div>
        </div>
      `;

      root.querySelector('#learn-back-hub')?.addEventListener('click', () => {
        activeDoc = null;
        qaMessages = [];
        renderMain();
      });

      root.querySelector('#learn-open-whiteboard')?.addEventListener('click', () => {
        openWhiteboardModal({
          title: `Papan Tulis Belajar · ${activeDoc.title}`,
          subtitle: 'Coret rumus, buat diagram, atau catat poin penting saat memahami materi',
          mode: 'learning',
          documentId: activeDoc.id,
          documentTitle: activeDoc.title,
        });
      });

      root.querySelector('#learn-make-quiz')?.addEventListener('click', () => {
        navigateTo('kuis', { documentId: activeDoc.id });
      });

      root.querySelectorAll('[data-ltab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeTab = btn.getAttribute('data-ltab');
          root.querySelectorAll('[data-ltab]').forEach((b) => {
            b.classList.toggle('is-active', b.getAttribute('data-ltab') === activeTab);
          });
          renderResultTabsContent(activeDoc);
        });
      });

      renderResultTabsContent(activeDoc);
      return;
    }

    // Input Hub View
    const docs = state.documents || [];
    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-between">
          <div>
            <h2 style="font-size:1.35rem;">Pusat Belajar Interaktif</h2>
            <p class="bk-text-secondary" style="font-size:0.86rem;">Unggah dokumen, tempel catatan, atau ketik topik pelajaran apa saja untuk dirangkum AI.</p>
          </div>
          <button type="button" class="bk-btn bk-btn--secondary" id="learn-hub-whiteboard">
            ${icon('chalkboard', 16)}<span>Buka Papan Tulis Realistis</span>
          </button>
        </div>

        <div class="bk-card bk-stack">
          <div class="bk-tabs">
            <button type="button" class="bk-tab ${inputTab === 'upload' ? 'is-active' : ''}" data-in-tab="upload">${icon('upload', 14)}<span>Unggah File (PDF/DOCX/Gambar)</span></button>
            <button type="button" class="bk-tab ${inputTab === 'text' ? 'is-active' : ''}" data-in-tab="text">${icon('fileText', 14)}<span>Tempel Teks Materi</span></button>
            <button type="button" class="bk-tab ${inputTab === 'topic' ? 'is-active' : ''}" data-in-tab="topic">${icon('sparkles', 14)}<span>Ketik Topik Pelajaran</span></button>
          </div>

          <form id="learn-process-form" class="bk-stack">
            ${inputTab === 'upload' ? `
              <label class="bk-dropzone" id="learn-dropzone" for="learn-file-input">
                <input id="learn-file-input" type="file" class="hidden" accept=".pdf,.docx,.pptx,.xlsx,.txt,.csv,.md,.png,.jpg,.jpeg,.webp" />
                <div class="bk-text-cyan" style="margin-bottom:0.5rem;">${icon('upload', 28)}</div>
                <strong style="display:block;font-size:0.95rem;">
                  ${selectedFile ? escapeHtml(selectedFile.name) : 'Klik atau seret file materi ke sini'}
                </strong>
                <span class="bk-text-muted" style="font-size:0.78rem;">Mendukung PDF, DOCX, PPTX, XLSX, TXT, atau foto catatan (PNG/JPG/WEBP, maks 20MB).</span>
              </label>
            ` : inputTab === 'text' ? `
              <div>
                <label class="bk-label" for="learn-text-input">Tempel Teks / Rangkuman Pelajaran</label>
                <textarea id="learn-text-input" class="bk-textarea" rows="6" placeholder="Tempel isi buku, artikel, atau catatan kuliahmu di sini..." required></textarea>
              </div>
            ` : `
              <div>
                <label class="bk-label" for="learn-topic-input">Topik atau Judul Bab yang Ingin Dipelajari</label>
                <input id="learn-topic-input" class="bk-input" placeholder="Contoh: Teorema Pythagoras, Hukum Newton II, Fotosintesis, Persamaan Linear Satu Variabel..." required />
              </div>
            `}

            <button type="submit" class="bk-btn bk-btn--primary bk-btn--lg" id="learn-submit-btn" ${processing ? 'disabled' : ''}>
              ${icon('sparkles', 18)}
              <span>${processing ? 'AI Sedang Menganalisis Materi...' : 'Proses Materi & Buat Modul Lengkap'}</span>
            </button>
          </form>
        </div>

        <!-- Existing Documents List -->
        <div class="bk-stack">
          <h3 style="font-size:1.05rem;">Riwayat Materi Dipelajari (${docs.length})</h3>
          ${docs.length === 0 ? `
            <div class="bk-card bk-text-muted" style="text-align:center;padding:2rem;">Belum ada materi tersimpan.</div>
          ` : `
            <div class="bk-grid-2">
              ${docs.map((d) => `
                <button type="button" class="bk-card-elevated bk-stack" data-pick-doc="${escapeHtml(d.id)}" style="text-align:left;cursor:pointer;gap:0.45rem;">
                  <div class="bk-between">
                    <span class="bk-badge">${escapeHtml(d.subject || 'Umum')}</span>
                    <span class="bk-text-muted" style="font-size:0.74rem;">${new Date(d.createdAt).toLocaleDateString('id-ID')}</span>
                  </div>
                  <strong style="font-size:0.98rem;">${escapeHtml(d.title)}</strong>
                  <p class="bk-text-secondary" style="font-size:0.82rem;line-height:1.5;">
                    ${escapeHtml(cleanReadableText(d.summary || '').slice(0, 140))}...
                  </p>
                </button>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    root.querySelector('#learn-hub-whiteboard')?.addEventListener('click', () => {
      openWhiteboardModal({
        title: 'Papan Tulis Belajar Bebas',
        subtitle: 'Buat coretan rumus, diagram, atau sketsa materi',
        mode: 'learning',
      });
    });

    root.querySelectorAll('[data-in-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inputTab = btn.getAttribute('data-in-tab');
        renderMain();
      });
    });

    root.querySelector('#learn-file-input')?.addEventListener('change', (e) => {
      selectedFile = e.target.files?.[0] || null;
      renderMain();
    });

    const dz = root.querySelector('#learn-dropzone');
    dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-dragover'); });
    dz?.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
    dz?.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('is-dragover');
      if (e.dataTransfer?.files?.[0]) {
        selectedFile = e.dataTransfer.files[0];
        renderMain();
      }
    });

    root.querySelectorAll('[data-pick-doc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = state.documents.find((d) => d.id === btn.getAttribute('data-pick-doc'));
        if (found) {
          activeDoc = found;
          activeTab = 'deep';
          qaMessages = [];
          renderMain();
        }
      });
    });

    root.querySelector('#learn-process-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (processing) return;

      const edu = state.user?.educationLevel || 'Umum';
      let result = null;
      let sourceExcerpt = '';

      try {
        processing = true;
        renderMain();

        if (inputTab === 'upload') {
          if (!selectedFile) throw new Error('Pilih file materi terlebih dahulu.');
          const fd = new FormData();
          fd.append('file', selectedFile);
          fd.append('educationLevel', edu);
          result = await api.postForm('/api/ai/process-document', fd);
          sourceExcerpt = result.deepExplanation || result.summary;
        } else if (inputTab === 'text') {
          const txt = root.querySelector('#learn-text-input')?.value.trim() || '';
          if (txt.length < 10) throw new Error('Tempel teks minimal 10 karakter.');
          sourceExcerpt = txt;
          result = await api.post('/api/ai/process-document', { textContent: txt, educationLevel: edu });
        } else {
          const topic = root.querySelector('#learn-topic-input')?.value.trim() || '';
          if (topic.length < 2) throw new Error('Ketik topik pelajaran terlebih dahulu.');
          result = await api.post('/api/ai/process-document', { topic, educationLevel: edu });
          sourceExcerpt = result.deepExplanation || result.summary;
        }

        const saved = await saveDocument({
          title: result.title,
          subject: result.subject,
          educationLevel: edu,
          language: result.language || 'Indonesia',
          sourceType: result.sourceType || inputTab,
          fileName: result.fileName || '',
          fileSize: result.fileSize || 0,
          summary: result.summary,
          deepExplanation: result.deepExplanation,
          sourceExcerpt,
          learningObjectives: result.learningObjectives || [],
          concepts: result.concepts || [],
          tags: result.tags || [],
          flashcards: result.flashcards || [],
          mindMap: result.mindMap || { center: result.title, branches: [] },
          references: result.references || [],
        });

        await awardLearningXp({
          xpDelta: 35,
          studyMinutesDelta: 10,
          documentsDelta: 1,
          badgeId: 'knowledge_seeker',
          soundKind: 'xp',
        });

        activeDoc = saved;
        activeTab = 'deep';
        selectedFile = null;
        showToast('Materi berhasil diproses dan disimpan (+35 XP)!', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memproses materi.', 'error');
      } finally {
        processing = false;
        renderMain();
      }
    });
  };

  renderMain();
  return clearVisualCanvas;
}
