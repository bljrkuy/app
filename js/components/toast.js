/* Bottom-Right Toast Stack */
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';

export function showToast(message, type = 'info', durationMs = 4200) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  const typeClass =
    type === 'success' ? 'bk-toast--success' : type === 'error' ? 'bk-toast--error' : 'bk-toast--info';
  const badgeColor =
    type === 'success' ? 'bk-text-emerald' : type === 'error' ? 'bk-text-rose' : 'bk-text-cyan';

  toast.className = `bk-toast ${typeClass}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <div class="bk-row" style="align-items:flex-start;gap:0.6rem;flex:1;">
      <span class="${badgeColor}" style="margin-top:2px;">${icon(type === 'success' ? 'check' : type === 'error' ? 'flag' : 'sparkles', 16)}</span>
      <div style="font-size:0.84rem;line-height:1.45;color:var(--text-primary);">${escapeHtml(message)}</div>
    </div>
    <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" style="padding:0.2rem;" aria-label="Tutup notifikasi">
      ${icon('x', 14)}
    </button>
  `;

  const remove = () => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  };

  toast.querySelector('button')?.addEventListener('click', remove);
  stack.appendChild(toast);
  window.setTimeout(remove, durationMs);
}
