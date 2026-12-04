/* Smart Highlight Reader — Select any text excerpt to save directly to Notes & Vault */
import { cleanReadableText, escapeHtml } from '/js/format-text.js';
import { saveNote } from '/js/database.js';
import { showToast } from '/js/components/toast.js';
import { icon } from '/js/icons.js';

export function renderSmartHighlightReaderHtml({ text = '', title = 'Sorotan Materi' }) {
  const cleaned = cleanReadableText(text);
  const paragraphs = cleaned.split(/\n{2,}/).filter(Boolean);

  return `
    <div class="bk-stack">
      <div class="bk-surface-elevated bk-between" style="padding:0.75rem 1rem;border-radius:0.85rem;">
        <span class="bk-text-secondary" style="font-size:0.82rem;">
          Blok/sorot kalimat penting di bawah, lalu klik <strong>Simpan Sorotan</strong> untuk menjadikannya catatan pribadi.
        </span>
        <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" id="save-smart-highlight-btn">
          ${icon('stickyNote', 14)}
          <span>Simpan Sorotan</span>
        </button>
      </div>
      <div id="smart-highlight-text" class="bk-card" style="line-height:1.8;font-size:0.92rem;user-select:text;">
        ${paragraphs.length > 0
          ? paragraphs.map((p) => `<p style="margin-bottom:0.85rem;">${escapeHtml(p)}</p>`).join('')
          : `<p class="bk-text-muted">${escapeHtml('Belum ada teks sumber untuk disorot.')}</p>`}
      </div>
      <input type="hidden" id="smart-highlight-doc-title" value="${escapeHtml(title)}" />
    </div>
  `;
}

export function bindSmartHighlightReader(containerEl, documentId = undefined) {
  containerEl.querySelector('#save-smart-highlight-btn')?.addEventListener('click', async () => {
    const selected = window.getSelection()?.toString()?.trim() || '';
    const titleInput = containerEl.querySelector('#smart-highlight-doc-title')?.value || 'Materi';
    if (selected.length < 6) {
      showToast('Blok teks minimal 6 karakter pada bacaan terlebih dahulu.', 'error');
      return;
    }
    try {
      await saveNote({
        documentId,
        title: `Sorotan: ${titleInput.slice(0, 50)}`,
        content: selected,
      });
      showToast('Sorotan berhasil disimpan ke Catatan Belajarmu!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan sorotan.', 'error');
    }
  });
}
