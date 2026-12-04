/* Concept Key Points & Formula Grid Component */
import { escapeHtml, cleanReadableText } from '/js/format-text.js';

export function renderKeyPointsGridHtml(concepts = []) {
  if (!Array.isArray(concepts) || concepts.length === 0) {
    return '<div class="bk-card bk-text-muted">Belum ada poin konsep terstruktur untuk materi ini.</div>';
  }

  return `
    <div class="bk-grid-2">
      ${concepts.map((c, idx) => `
        <div class="bk-card-elevated bk-stack" style="gap:0.45rem;">
          <div class="bk-between">
            <span class="bk-badge">Konsep ${idx + 1}</span>
          </div>
          <h4 style="font-size:1rem;">${escapeHtml(cleanReadableText(c.label || 'Konsep Inti'))}</h4>
          <p class="bk-text-secondary" style="font-size:0.84rem;line-height:1.55;">
            ${escapeHtml(cleanReadableText(c.definition || ''))}
          </p>
          ${c.formula ? `
            <div class="bk-surface font-mono-tabular" style="padding:0.55rem 0.75rem;border-radius:0.65rem;font-size:0.8rem;color:var(--accent-secondary);">
              Rumus/Pola: ${escapeHtml(cleanReadableText(c.formula))}
            </div>
          ` : ''}
        </div>
      `).join('')}
    </div>
  `;
}
