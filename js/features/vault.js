/* Knowledge Vault — Semantic Search, Interactive SVG Concept Graph, Duplicate Detector, Voice Memo STT & Notes */
import { api } from '/js/api-client.js';
import { deleteDocument, deleteNote, saveNote } from '/js/database.js';
import { cleanReadableText, escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { navigateTo } from '/js/router.js';
import { state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { showToast } from '/js/components/toast.js';

function jaccardSimilarity(a, b) {
  const wordsA = new Set(String(a || '').toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  const wordsB = new Set(String(b || '').toLowerCase().split(/\W+/).filter((w) => w.length > 3));
  if (!wordsA.size || !wordsB.size) return 0;
  let inter = 0;
  wordsA.forEach((w) => { if (wordsB.has(w)) inter += 1; });
  return inter / (wordsA.size + wordsB.size - inter);
}

export function renderVaultHtml() {
  return `<div id="vault-module-root"></div>`;
}

export function mountVault(containerEl) {
  const root = containerEl.querySelector('#vault-module-root');
  let searchResults = null;
  let queryText = '';
  let searching = false;

  const renderGraphSvg = (nodes) => {
    const list = (nodes || []).slice(0, 12);
    if (list.length === 0) {
      return '<div class="bk-text-muted" style="text-align:center;padding:1.5rem;font-size:0.84rem;">Belum ada node konsep. Proses materi di Pusat Belajar untuk membangun Knowledge Graph.</div>';
    }
    const w = 720;
    const h = 280;
    const cx = w / 2;
    const cy = h / 2;
    const coords = list.map((n, i) => {
      const ang = (i * Math.PI * 2) / list.length;
      const rx = 210 + (i % 2) * 35;
      const ry = 92 + (i % 2) * 14;
      return { ...n, x: cx + Math.cos(ang) * rx, y: cy + Math.sin(ang) * ry };
    });

    return `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;background:rgba(15,23,42,0.45);border-radius:1rem;border:1px solid var(--border-hairline);">
        ${coords.map((c, idx) => {
          const next = coords[(idx + 1) % coords.length];
          return `
            <line x1="${cx}" y1="${cy}" x2="${c.x}" y2="${c.y}" stroke="rgba(56,189,248,0.28)" stroke-width="1.5" />
            <line x1="${c.x}" y1="${c.y}" x2="${next.x}" y2="${next.y}" stroke="rgba(148,163,184,0.16)" stroke-width="1" />
          `;
        }).join('')}
        <circle cx="${cx}" cy="${cy}" r="30" fill="#0284c7" stroke="#7dd3fc" stroke-width="2" />
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#fff" font-size="11" font-weight="700">Vault Inti</text>
        ${coords.map((c) => `
          <g>
            <circle cx="${c.x}" cy="${c.y}" r="18" fill="#1e293b" stroke="#38bdf8" stroke-width="1.6" />
            <text x="${c.x}" y="${c.y + 30}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-weight="600">${escapeHtml(String(c.label).slice(0, 18))}</text>
          </g>
        `).join('')}
      </svg>
    `;
  };

  const render = () => {
    const docs = state.documents || [];
    const notes = state.notes || [];
    const nodes = state.knowledgeNodes || [];

    // Find potential duplicate documents
    const duplicates = [];
    for (let i = 0; i < docs.length; i++) {
      for (let j = i + 1; j < docs.length; j++) {
        const sim = jaccardSimilarity(`${docs[i].title} ${docs[i].summary}`, `${docs[j].title} ${docs[j].summary}`);
        if (sim >= 0.48) {
          duplicates.push({ a: docs[i], b: docs[j], pct: Math.round(sim * 100) });
        }
      }
    }

    const displayDocs = searchResults
      ? searchResults.map((r) => ({ ...docs.find((d) => d.id === r.id), ...r })).filter((d) => d.title)
      : docs;

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Semantic Search & Voice Memo Bar -->
        <div class="bk-card bk-stack">
          <div class="bk-between">
            <div>
              <h2 style="font-size:1.3rem;">Knowledge Vault Pribadi</h2>
              <p class="bk-text-muted" style="font-size:0.82rem;">Cari konsep dengan Semantic Search, pantau peta konsep, atau rekam Voice Memo catatan.</p>
            </div>
            <button type="button" class="bk-btn bk-btn--primary" id="vault-voice-btn">
              ${icon('mic', 16)}<span>Voice Memo Catatan</span>
            </button>
          </div>

          <form id="vault-search-form" class="bk-row" style="gap:0.5rem;">
            <input id="vault-search-inp" class="bk-input" style="flex:1;" value="${escapeHtml(queryText)}" placeholder="Cari makna konsep, rumus, atau isi catatan (misal: energi alternatif)..." />
            <button type="submit" class="bk-btn bk-btn--secondary" ${searching ? 'disabled' : ''}>
              ${icon('search', 16)}<span>${searching ? 'Mencari...' : 'Cari Semantik'}</span>
            </button>
            ${searchResults ? `<button type="button" class="bk-btn bk-btn--ghost" id="vault-clear-search">Reset</button>` : ''}
          </form>
        </div>

        ${duplicates.length > 0 ? `
          <div class="bk-card" style="border-color:rgba(245,158,11,0.45);background:rgba(245,158,11,0.08);">
            <strong class="bk-text-amber" style="font-size:0.88rem;">Detektor Duplikasi Materi (${duplicates.length} pasang mirip)</strong>
            <div class="bk-stack" style="gap:0.35rem;margin-top:0.5rem;font-size:0.8rem;">
              ${duplicates.slice(0, 3).map((d) => `
                <div>&bull; "${escapeHtml(d.a.title)}" mirip ${d.pct}% dengan "${escapeHtml(d.b.title)}"</div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Knowledge Graph SVG -->
        <div class="bk-card bk-stack" style="gap:0.65rem;">
          <div class="bk-between">
            <h3 style="font-size:1.05rem;">Peta Konsep Pengetahuan (${nodes.length} Node)</h3>
          </div>
          ${renderGraphSvg(nodes)}
        </div>

        <!-- Documents & Notes -->
        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Dokumen &amp; Materi (${displayDocs.length})</h3>
            ${displayDocs.length === 0 ? '<div class="bk-text-muted" style="font-size:0.84rem;">Tidak ada dokumen cocok.</div>' : `
              <div class="bk-stack" style="gap:0.55rem;">
                ${displayDocs.map((d) => `
                  <div class="bk-card-elevated bk-stack" style="gap:0.4rem;">
                    <div class="bk-between">
                      <span class="bk-badge">${escapeHtml(d.subject || 'Umum')}</span>
                      <div class="bk-row" style="gap:0.35rem;">
                        <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-vault-open="${escapeHtml(d.id)}">Buka</button>
                        <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-vault-del-doc="${escapeHtml(d.id)}">${icon('trash', 13)}</button>
                      </div>
                    </div>
                    <strong style="font-size:0.92rem;">${escapeHtml(d.title)}</strong>
                    <p class="bk-text-muted" style="font-size:0.78rem;">${escapeHtml(cleanReadableText(d.summary || '').slice(0, 120))}...</p>
                  </div>
                `).join('')}
              </div>
            `}
          </div>

          <div class="bk-card bk-stack">
            <div class="bk-between">
              <h3 style="font-size:1.05rem;">Catatan &amp; Sorotan (${notes.length})</h3>
              <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="vault-new-note">${icon('plus', 13)}<span>Tambah</span></button>
            </div>
            ${notes.length === 0 ? '<div class="bk-text-muted" style="font-size:0.84rem;">Belum ada catatan tersimpan.</div>' : `
              <div class="bk-stack" style="gap:0.55rem;">
                ${notes.map((n) => `
                  <div class="bk-card-elevated bk-between" style="align-items:flex-start;">
                    <div style="min-width:0;flex:1;">
                      <strong style="font-size:0.88rem;">${escapeHtml(n.title)}</strong>
                      <p class="bk-text-secondary" style="font-size:0.8rem;margin-top:0.2rem;line-height:1.5;">${escapeHtml(cleanReadableText(n.content))}</p>
                    </div>
                    <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-vault-del-note="${escapeHtml(n.id)}">${icon('trash', 13)}</button>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    root.querySelector('#vault-search-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      queryText = root.querySelector('#vault-search-inp')?.value.trim() || '';
      if (!queryText) { searchResults = null; render(); return; }
      searching = true;
      render();
      try {
        const res = await api.post('/api/ai/semantic-search', {
          query: queryText,
          documents: state.documents.map((d) => ({
            id: d.id,
            title: d.title,
            subject: d.subject,
            summary: d.summary,
            tags: d.tags,
          })),
        });
        searchResults = res.results || [];
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mencari di Vault.', 'error');
      } finally {
        searching = false;
        render();
      }
    });

    root.querySelector('#vault-clear-search')?.addEventListener('click', () => {
      queryText = '';
      searchResults = null;
      render();
    });

    root.querySelectorAll('[data-vault-open]').forEach((b) => {
      b.addEventListener('click', () => navigateTo('belajar', { docId: b.getAttribute('data-vault-open') }));
    });
    root.querySelectorAll('[data-vault-del-doc]').forEach((b) => {
      b.addEventListener('click', async () => {
        await deleteDocument(b.getAttribute('data-vault-del-doc')).catch(() => {});
        showToast('Materi dihapus dari Vault.', 'info');
        render();
      });
    });
    root.querySelectorAll('[data-vault-del-note]').forEach((b) => {
      b.addEventListener('click', async () => {
        await deleteNote(b.getAttribute('data-vault-del-note')).catch(() => {});
        render();
      });
    });

    const openNoteModal = (useVoice = false) => {
      openModal({
        title: useVoice ? 'Rekam Voice Memo ke Catatan' : 'Buat Catatan Belajar Baru',
        contentHtml: `
          <form id="vm-form" class="bk-stack">
            <div>
              <label class="bk-label" for="vm-title">Judul Catatan</label>
              <input id="vm-title" class="bk-input" value="${useVoice ? 'Rekaman Suara Belajar' : ''}" placeholder="Judul catatan..." required />
            </div>
            <div>
              <div class="bk-between" style="margin-bottom:0.35rem;">
                <label class="bk-label" for="vm-content" style="margin:0;">Isi Catatan</label>
                <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="vm-rec-btn">${icon('mic', 13)}<span>Mulai Rekam Suara</span></button>
              </div>
              <textarea id="vm-content" class="bk-textarea" rows="5" placeholder="Hasil dikte suara atau ketikanmu akan muncul di sini..." required></textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Simpan ke Knowledge Vault</button>
          </form>
        `,
        onMount: (body) => {
          const recBtn = body.querySelector('#vm-rec-btn');
          const ta = body.querySelector('#vm-content');
          recBtn?.addEventListener('click', () => {
            const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            if (!SpeechRec) { showToast('Browser tidak mendukung Speech Recognition.', 'error'); return; }
            const r = new SpeechRec();
            r.lang = 'id-ID';
            recBtn.disabled = true;
            recBtn.textContent = 'Mendengarkan...';
            r.onresult = (ev) => {
              const txt = ev.results?.[0]?.[0]?.transcript || '';
              ta.value = ta.value ? `${ta.value} ${txt}` : txt;
            };
            r.onend = () => {
              recBtn.disabled = false;
              recBtn.innerHTML = `${icon('mic', 13)}<span>Rekam Lagi</span>`;
            };
            r.start();
          });

          body.querySelector('#vm-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              await saveNote({
                title: body.querySelector('#vm-title').value.trim(),
                content: ta.value.trim(),
              });
              closeModal();
              showToast('Catatan tersimpan di Vault!', 'success');
              render();
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal menyimpan catatan.', 'error');
            }
          });
        },
      });
    };

    root.querySelector('#vault-voice-btn')?.addEventListener('click', () => openNoteModal(true));
    root.querySelector('#vault-new-note')?.addEventListener('click', () => openNoteModal(false));
  };

  render();
}
