/* AI Socratic Debate Arena — Tan Malaka & Kak Arkan */
import { api } from '/js/api-client.js';
import { awardLearningXp } from '/js/database.js';
import { escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';

const PRESET_TOPICS = [
  'Penggunaan AI generatif di sekolah sebaiknya diwajibkan sebagai alat bantu belajar kritis',
  'Ujian berbasis hafalan perlu diganti seluruhnya dengan asesmen proyek nyata',
  'Energi nuklir adalah solusi paling realistis menuju nol emisi karbon di Indonesia',
  'Media sosial membawa lebih banyak manfaat literasi daripada dampak negatif bagi pelajar',
];

export function renderDebateHtml() {
  return `<div id="debate-module-root"></div>`;
}

export function mountDebate(containerEl) {
  const root = containerEl.querySelector('#debate-module-root');
  let mentor = 'tan_malaka'; // 'tan_malaka' | 'kak_arkan'
  let stance = 'Pro';
  let topic = PRESET_TOPICS[0];
  let started = false;
  let sending = false;
  let rounds = [];

  const render = () => {
    if (!started) {
      root.innerHTML = `
        <div class="bk-stack-lg">
          <div class="bk-card bk-stack">
            <div>
              <span class="bk-badge bk-badge--amber">${icon('scale', 13)}<span>Arena Debat Kritis &amp; Logika</span></span>
              <h2 style="font-size:1.35rem;margin-top:0.5rem;">AI Socratic Debate</h2>
              <p class="bk-text-secondary" style="font-size:0.86rem;margin-top:0.25rem;">
                Uji ketajaman argumen, identifikasi sesat pikir, dan pertahankan tesismu melawan mentor Socratic AI.
              </p>
            </div>

            <div class="bk-grid-2">
              <button type="button" data-deb-mentor="tan_malaka" class="bk-card-elevated" style="text-align:left;cursor:pointer;border-color:${mentor === 'tan_malaka' ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${mentor === 'tan_malaka' ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                <strong>Tan Malaka (Logika Madilog)</strong>
                <p class="bk-text-muted" style="font-size:0.78rem;margin-top:0.25rem;">Dialektis, tajam menguji premis &amp; bukti empiris argumenmu.</p>
              </button>
              <button type="button" data-deb-mentor="kak_arkan" class="bk-card-elevated" style="text-align:left;cursor:pointer;border-color:${mentor === 'kak_arkan' ? 'var(--accent-secondary)' : 'var(--border-hairline)'};background:${mentor === 'kak_arkan' ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'};">
                <strong>Kak Arkan (Coach Debat Nasional)</strong>
                <p class="bk-text-muted" style="font-size:0.78rem;margin-top:0.25rem;">Mengasah struktur klaim-bukti-dampak ala lomba debat pelajar.</p>
              </button>
            </div>

            <div>
              <label class="bk-label" for="deb-topic">Mosi / Topik Perdebatan</label>
              <input id="deb-topic" class="bk-input" value="${escapeHtml(topic)}" />
              <div class="bk-row" style="gap:0.4rem;margin-top:0.5rem;">
                ${PRESET_TOPICS.map((t, i) => `
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-deb-preset="${i}">Mosi ${i + 1}</button>
                `).join('')}
              </div>
            </div>

            <div>
              <span class="bk-label">Posisi Argumenmu</span>
              <div class="bk-row" style="gap:0.5rem;">
                <button type="button" data-deb-stance="Pro" class="bk-btn ${stance === 'Pro' ? 'bk-btn--primary' : 'bk-btn--secondary'}">Tim Pro (Mendukung)</button>
                <button type="button" data-deb-stance="Kontra" class="bk-btn ${stance === 'Kontra' ? 'bk-btn--primary' : 'bk-btn--secondary'}">Tim Kontra (Menolak)</button>
              </div>
            </div>

            <button type="button" class="bk-btn bk-btn--primary bk-btn--lg" id="deb-start-btn">
              ${icon('scale', 18)}<span>Mulai Sesi Debat</span>
            </button>
          </div>
        </div>
      `;

      root.querySelectorAll('[data-deb-mentor]').forEach((b) => b.addEventListener('click', () => { mentor = b.getAttribute('data-deb-mentor'); render(); }));
      root.querySelectorAll('[data-deb-stance]').forEach((b) => b.addEventListener('click', () => { stance = b.getAttribute('data-deb-stance'); render(); }));
      root.querySelectorAll('[data-deb-preset]').forEach((b) => b.addEventListener('click', () => { topic = PRESET_TOPICS[Number(b.getAttribute('data-deb-preset'))]; render(); }));
      root.querySelector('#deb-topic')?.addEventListener('input', (e) => { topic = e.target.value; });
      root.querySelector('#deb-start-btn')?.addEventListener('click', () => {
        if (!topic.trim()) { showToast('Isi topik debat terlebih dahulu.', 'error'); return; }
        started = true;
        rounds = [{
          sender: 'ai',
          text: `Mosi: "${topic}". Kamu berada di pihak ${stance}. Silakan sampaikan argumen pembuka terbaikmu beserta alasan dan buktinya!`,
        }];
        render();
      });
      return;
    }

    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-card bk-between">
          <div>
            <span class="bk-badge bk-badge--amber">${mentor === 'tan_malaka' ? 'Tan Malaka' : 'Kak Arkan'} &bull; Kamu: ${escapeHtml(stance)}</span>
            <h3 style="font-size:1.08rem;margin-top:0.35rem;">${escapeHtml(topic)}</h3>
          </div>
          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="deb-reset-btn">Ganti Topik</button>
        </div>

        <div class="bk-card" style="display:flex;flex-direction:column;height:520px;padding:0;overflow:hidden;">
          <div id="deb-feed" style="flex:1;overflow-y:auto;padding:1rem;display:flex;flex-direction:column;gap:0.85rem;">
            ${rounds.map((r) => `
              <div class="bk-card-elevated" style="align-self:${r.sender === 'user' ? 'flex-end' : 'flex-start'};max-width:85%;background:${r.sender === 'user' ? 'var(--accent)' : 'var(--bg-surface-elevated)'};color:${r.sender === 'user' ? 'var(--accent-contrast)' : 'var(--text-primary)'};">
                <strong style="font-size:0.72rem;opacity:0.8;">${r.sender === 'user' ? 'Argumenmu' : mentor === 'tan_malaka' ? 'Tan Malaka (AI)' : 'Kak Arkan (AI)'}</strong>
                <div style="font-size:0.88rem;line-height:1.6;margin-top:0.25rem;">${formatInlineRichHtml(r.text)}</div>
              </div>
            `).join('')}
          </div>
          <form id="deb-form" style="padding:0.85rem;border-top:1px solid var(--border-hairline);display:flex;gap:0.5rem;">
            <input id="deb-input" class="bk-input" style="flex:1;" placeholder="Tulis argumen atau sanggahanmu..." required ${sending ? 'disabled' : ''} />
            <button type="submit" class="bk-btn bk-btn--primary" ${sending ? 'disabled' : ''}>
              ${icon('send', 16)}<span>${sending ? 'Menanggapi...' : 'Ajukan Argumen'}</span>
            </button>
          </form>
        </div>
      </div>
    `;

    const feed = root.querySelector('#deb-feed');
    if (feed) feed.scrollTop = feed.scrollHeight;

    root.querySelector('#deb-reset-btn')?.addEventListener('click', () => {
      started = false;
      rounds = [];
      render();
    });

    root.querySelector('#deb-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sending) return;
      const val = root.querySelector('#deb-input')?.value.trim() || '';
      if (!val) return;
      rounds.push({ sender: 'user', text: val });
      sending = true;
      render();
      try {
        const res = await api.post('/api/ai/tutor-chat', {
          persona: mentor,
          mode: 'socratic',
          roomFeature: 'debate',
          message: `[Mosi Debat: ${topic} | Posisi User: ${stance}]\nArgumen User: ${val}`,
          history: rounds.map((r) => ({ sender: r.sender, content: r.text })),
          educationLevel: state.user?.educationLevel || 'Umum',
          includeVisual: false,
        });
        rounds.push({ sender: 'ai', text: res.reply });
        await awardLearningXp({ xpDelta: 15, studyMinutesDelta: 4, badgeId: 'critical_thinker' }).catch(() => {});
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengirim argumen.', 'error');
      } finally {
        sending = false;
        render();
      }
    });
  };

  render();
}
