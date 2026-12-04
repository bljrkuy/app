/* Reusable Modal System */
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';

let activeCleanup = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  if (typeof activeCleanup === 'function') {
    try {
      activeCleanup();
    } catch {
      // Ignore modal cleanup error
    }
  }
  activeCleanup = null;
}

export function openModal({ title = '', contentHtml = '', wide = false, full = false, onMount = null, onClose = null }) {
  closeModal();
  const root = document.getElementById('modal-root');
  if (!root) return;

  const sizeClass = full ? 'bk-modal--full' : wide ? 'bk-modal--wide' : '';
  root.innerHTML = `
    <div class="bk-modal-backdrop" id="bk-modal-backdrop" role="dialog" aria-modal="true">
      <div class="bk-modal ${sizeClass}">
        <div class="bk-between" style="margin-bottom:1rem;padding-bottom:0.75rem;border-bottom:1px solid var(--border-hairline);">
          <h3 style="font-size:1.1rem;">${escapeHtml(title)}</h3>
          <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="bk-modal-close-btn" aria-label="Tutup dialog">
            ${icon('x', 18)}
          </button>
        </div>
        <div id="bk-modal-body">${contentHtml}</div>
      </div>
    </div>
  `;

  const backdrop = root.querySelector('#bk-modal-backdrop');
  const closeBtn = root.querySelector('#bk-modal-close-btn');
  const bodyEl = root.querySelector('#bk-modal-body');

  const escHandler = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  window.addEventListener('keydown', escHandler);

  activeCleanup = () => {
    window.removeEventListener('keydown', escHandler);
    if (typeof onClose === 'function') onClose();
  };

  closeBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  if (typeof onMount === 'function' && bodyEl) {
    onMount(bodyEl, { closeModal });
  }
}
