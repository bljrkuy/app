/* Admin Command Center — 9 Full Tabs (Overview/Telemetry, Users, Gift XP, Certificates, Rooms, Content/FAQ/Voting, Moderation, Letters, Email) */
import { api } from '/js/api-client.js';
import { isAdminUser } from '/js/auth.js';
import { cleanReadableText, escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { BADGE_CATALOG } from '/js/levels.js';
import { navigateTo } from '/js/router.js';
import { state } from '/js/session.js';
import { showToast } from '/js/components/toast.js';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview & AI' },
  { id: 'users', label: 'Users' },
  { id: 'gift', label: 'Hadiah & XP' },
  { id: 'certs', label: 'Sertifikat' },
  { id: 'rooms', label: 'Grup Komunitas' },
  { id: 'content', label: 'Pengumuman, FAQ & Voting' },
  { id: 'moderation', label: 'Moderasi & Review' },
  { id: 'letters', label: 'Kotak Surat' },
  { id: 'email', label: 'Kirim Email' },
];

export function renderAdminHtml() {
  return `<div id="admin-module-root"></div>`;
}

export function mountAdmin(containerEl) {
  const root = containerEl.querySelector('#admin-module-root');
  if (!isAdminUser(state.user)) {
    root.innerHTML = '<div class="bk-card">Akses ditolak. Halaman ini khusus Admin.</div>';
    return;
  }

  let activeTab = 'overview';
  let dash = null;
  let telemetry = null;
  let emailData = { providerConfigured: false, logs: [] };
  let pollOptions = ['Fitur Mode Ujian Offline', 'Pembahasan Video Singkat AI', 'Integrasi Kalender Belajar'];
  let contentKind = 'announcement';

  const loadAll = async () => {
    try {
      const [d, t, em] = await Promise.all([
        api.get('/api/admin/dashboard'),
        api.get('/api/admin/ai-telemetry'),
        api.get('/api/admin/email-logs'),
      ]);
      dash = d;
      telemetry = t;
      emailData = em;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data Admin.', 'error');
    }
    render();
  };

  const renderTabBody = () => {
    if (!dash) return '<div class="bk-card bk-text-muted">Memuat Admin Command Center...</div>';
    const users = dash.users || [];
    const stats = dash.stats || {};

    if (activeTab === 'overview') {
      return `
        <div class="bk-stack-lg">
          <div class="bk-grid-4">
            <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Total Pengguna</div><strong class="font-mono-tabular" style="font-size:1.55rem;">${stats.usersCount || 0}</strong></div>
            <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Materi &amp; Kuis</div><strong class="font-mono-tabular" style="font-size:1.55rem;">${(stats.docsCount || 0) + (stats.quizzesCount || 0)}</strong></div>
            <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Laporan Pending</div><strong class="font-mono-tabular bk-text-amber" style="font-size:1.55rem;">${stats.pendingReportsCount || 0}</strong></div>
            <div class="bk-card"><div class="bk-text-muted" style="font-size:0.78rem;">Surat Belum Dibaca</div><strong class="font-mono-tabular bk-text-cyan" style="font-size:1.55rem;">${stats.unreadLettersCount || 0}</strong></div>
          </div>

          <div class="bk-grid-2">
            <div class="bk-card bk-stack">
              <h3 style="font-size:1.05rem;">Telemetri Gemini AI</h3>
              <div class="bk-card-elevated bk-stack" style="gap:0.4rem;font-size:0.84rem;">
                <div class="bk-between"><span>API Key Configured</span><span class="bk-badge ${telemetry?.apiKeyConfigured ? 'bk-badge--emerald' : 'bk-badge--amber'}">${telemetry?.apiKeyConfigured ? 'Aktif' : 'Offline Fallback'}</span></div>
                <div class="bk-between"><span>Total Permintaan AI</span><strong class="font-mono-tabular">${telemetry?.totalRequests || 0}</strong></div>
                <div class="bk-between"><span>Sukses / Fallback</span><strong class="font-mono-tabular">${telemetry?.successCount || 0} / ${telemetry?.fallbackCount || 0}</strong></div>
                <div class="bk-between"><span>Error / Kuota</span><strong class="font-mono-tabular">${telemetry?.errorCount || 0} / ${telemetry?.quotaErrorCount || 0}</strong></div>
              </div>
            </div>

            <div class="bk-card bk-stack">
              <h3 style="font-size:1.05rem;">Log Audit Terbaru</h3>
              <div class="bk-stack" style="gap:0.4rem;max-height:220px;overflow-y:auto;">
                ${(dash.auditLogs || []).slice(0, 12).map((l) => `
                  <div class="bk-card-elevated bk-between" style="padding:0.55rem 0.75rem;font-size:0.78rem;">
                    <span>${escapeHtml(l.action)}</span>
                    <span class="bk-text-muted">${new Date(l.createdAt).toLocaleTimeString('id-ID')}</span>
                  </div>
                `).join('') || '<div class="bk-text-muted">Belum ada log audit.</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    if (activeTab === 'users') {
      return `
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.08rem;">Manajemen Pengguna (${users.length})</h3>
          <div class="bk-stack" style="gap:0.65rem;">
            ${users.map((u) => `
              <div class="bk-card-elevated bk-between" style="gap:0.75rem;">
                <div>
                  <strong style="font-size:0.92rem;">${escapeHtml(u.displayName)} (@${escapeHtml(u.username)})</strong>
                  <div class="bk-text-muted" style="font-size:0.75rem;">
                    ${escapeHtml(u.email)} &bull; Role: <strong>${escapeHtml(u.role)}</strong> &bull; ${Number(u.xp || 0)} XP &bull; Streak ${Number(u.streakDays || 1)}h
                  </div>
                </div>
                <div class="bk-row" style="gap:0.4rem;">
                  <select data-u-role="${escapeHtml(u.uid)}" class="bk-select" style="width:125px;padding:0.35rem 0.5rem;font-size:0.76rem;">
                    ${['user', 'moderator', 'admin', 'super_admin'].map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                  </select>
                  <input type="number" data-u-xp="${escapeHtml(u.uid)}" class="bk-input" value="${Number(u.xp || 0)}" style="width:92px;padding:0.35rem 0.5rem;font-size:0.76rem;" />
                  <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" data-u-save="${escapeHtml(u.uid)}">Simpan</button>
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-u-notif="${escapeHtml(u.uid)}" title="Kirim Notifikasi">Notif</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    if (activeTab === 'gift') {
      return `
        <form id="adm-gift-form" class="bk-card bk-stack" style="max-width:680px;">
          <h3 style="font-size:1.1rem;">Kirim Hadiah XP &amp; Lencana</h3>
          <div class="bk-grid-2">
            <div>
              <label class="bk-label" for="gf-mode">Target Penerima</label>
              <select id="gf-mode" class="bk-select">
                <option value="single">Pengguna Tertentu</option>
                <option value="all">Semua Pengguna (${users.length})</option>
              </select>
            </div>
            <div>
              <label class="bk-label" for="gf-user">Pilih User (jika tunggal)</label>
              <select id="gf-user" class="bk-select">
                ${users.map((u) => `<option value="${escapeHtml(u.uid)}">${escapeHtml(u.displayName)} (@${escapeHtml(u.username)})</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="bk-grid-2">
            <div>
              <label class="bk-label" for="gf-xp">Jumlah Hadiah XP</label>
              <input id="gf-xp" type="number" class="bk-input" value="150" min="10" max="50000" required />
            </div>
            <div>
              <label class="bk-label" for="gf-badge">Lencana Bonus (Opsional)</label>
              <select id="gf-badge" class="bk-select">
                <option value="">Tanpa Lencana</option>
                ${BADGE_CATALOG.map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.title)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div>
            <label class="bk-label" for="gf-title">Judul Notifikasi Hadiah</label>
            <input id="gf-title" class="bk-input" value="Apresiasi Belajar dari Admin BelajarKuy" required />
          </div>
          <div>
            <label class="bk-label" for="gf-msg">Pesan</label>
            <textarea id="gf-msg" class="bk-textarea" rows="2">Terus semangat belajar dan raih targetmu di BKUY!</textarea>
          </div>
          <button type="submit" class="bk-btn bk-btn--primary">${icon('zap', 15)}<span>Kirim Hadiah Sekarang</span></button>
        </form>
      `;
    }

    if (activeTab === 'certs') {
      const certs = dash.certificates || [];
      return `
        <div class="bk-grid-2">
          <form id="adm-cert-form" class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Terbitkan Sertifikat Manual</h3>
            <div>
              <label class="bk-label" for="ac-uid">Pilih Pelajar</label>
              <select id="ac-uid" class="bk-select">
                ${users.map((u) => `<option value="${escapeHtml(u.uid)}">${escapeHtml(u.displayName)} (${escapeHtml(u.studentId)})</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="bk-label" for="ac-title">Judul Penghargaan</label>
              <input id="ac-title" class="bk-input" value="Penghargaan Pelajar Berprestasi BelajarKuy" required />
            </div>
            <div>
              <label class="bk-label" for="ac-period">Periode</label>
              <input id="ac-period" class="bk-input" value="Periode Khusus 2026" required />
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Terbitkan Sertifikat</button>
          </form>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Sertifikat Terbit (${certs.length})</h3>
            <div class="bk-stack" style="gap:0.45rem;max-height:360px;overflow-y:auto;">
              ${certs.map((c) => `
                <div class="bk-card-elevated bk-between">
                  <div>
                    <strong class="font-mono-tabular" style="font-size:0.84rem;">${escapeHtml(c.certId)}</strong>
                    <div class="bk-text-muted" style="font-size:0.75rem;">${escapeHtml(c.recipientName)} &bull; ${escapeHtml(c.periodLabel)}</div>
                  </div>
                  <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-cert="${escapeHtml(c.certId)}">Cabut</button>
                </div>
              `).join('') || '<div class="bk-text-muted">Belum ada sertifikat.</div>'}
            </div>
          </div>
        </div>
      `;
    }

    if (activeTab === 'rooms') {
      const rooms = dash.rooms || [];
      return `
        <div class="bk-grid-2">
          <form id="adm-room-form" class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Buat Grup Komunitas Baru</h3>
            <div>
              <label class="bk-label" for="ar-name">Nama Grup</label>
              <input id="ar-name" class="bk-input" placeholder="Misal: Olimpiade Sains & Riset" required />
            </div>
            <div>
              <label class="bk-label" for="ar-subj">Subjek / Mata Pelajaran</label>
              <input id="ar-subj" class="bk-input" placeholder="Misal: Sains & Riset" required />
            </div>
            <div>
              <label class="bk-label" for="ar-desc">Deskripsi</label>
              <textarea id="ar-desc" class="bk-textarea" rows="3" placeholder="Tujuan diskusi grup ini..."></textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Buat Grup Komunitas</button>
          </form>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Daftar Grup Aktif (${rooms.length})</h3>
            <div class="bk-stack" style="gap:0.5rem;">
              ${rooms.map((r) => `
                <div class="bk-card-elevated bk-between">
                  <div>
                    <strong>${escapeHtml(r.name)}</strong>
                    <div class="bk-text-muted" style="font-size:0.76rem;">${escapeHtml(r.subject)} &bull; ${escapeHtml(r.description || '')}</div>
                  </div>
                  <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-room="${escapeHtml(r.id)}">${icon('trash', 13)}</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    }

    if (activeTab === 'content') {
      const anns = dash.announcements || [];
      const votes = dash.announcementVotes || {};
      const myUid = state.user?.uid;
      return `
        <div class="bk-grid-2">
          <form id="adm-content-form" class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Publikasikan Pengumuman, FAQ, atau Voting</h3>
            <div>
              <label class="bk-label" for="ac-kind">Jenis Konten</label>
              <select id="ac-kind" class="bk-select">
                <option value="announcement" ${contentKind === 'announcement' ? 'selected' : ''}>Pengumuman Resmi</option>
                <option value="faq" ${contentKind === 'faq' ? 'selected' : ''}>FAQ (Pertanyaan Umum)</option>
                <option value="update_poll" ${contentKind === 'update_poll' ? 'selected' : ''}>Voting / Polling Fitur</option>
              </select>
            </div>
            <div>
              <label class="bk-label" for="ac-ctitle">${contentKind === 'update_poll' ? 'Pertanyaan Voting / Judul' : contentKind === 'faq' ? 'Pertanyaan FAQ' : 'Judul Pengumuman'}</label>
              <input id="ac-ctitle" class="bk-input" placeholder="Tulis judul atau pertanyaan..." required />
            </div>
            <div>
              <label class="bk-label" for="ac-cbody">${contentKind === 'faq' ? 'Jawaban Lengkap FAQ' : 'Isi / Penjelasan'}</label>
              <textarea id="ac-cbody" class="bk-textarea" rows="3" placeholder="Tulis rincian di sini..." required></textarea>
            </div>

            ${contentKind === 'update_poll' ? `
              <div class="bk-card-elevated bk-stack" style="gap:0.45rem;">
                <div class="bk-between">
                  <strong style="font-size:0.82rem;">Opsi Pilihan Voting (Min 2)</strong>
                  <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="adm-add-poll-opt">${icon('plus', 12)}<span>Tambah Opsi</span></button>
                </div>
                ${pollOptions.map((opt, idx) => `
                  <div class="bk-row" style="gap:0.4rem;">
                    <input class="bk-input" data-poll-opt-idx="${idx}" value="${escapeHtml(opt)}" placeholder="Opsi ${idx + 1}" required />
                    ${pollOptions.length > 2 ? `<button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-rm-poll-opt="${idx}">${icon('trash', 12)}</button>` : ''}
                  </div>
                `).join('')}
              </div>
            ` : ''}

            <button type="submit" class="bk-btn bk-btn--primary">Publikasikan Konten</button>
          </form>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Konten Terbit (${anns.length})</h3>
            <div class="bk-stack" style="gap:0.65rem;max-height:520px;overflow-y:auto;">
              ${anns.map((a) => {
                const kind = a.kind || 'announcement';
                const vMap = votes[a.id] || {};
                const vList = Object.values(vMap);
                const myIdx = myUid && vMap[myUid] ? Number(vMap[myUid].optionIndex) : -1;
                return `
                  <div class="bk-card-elevated bk-stack" style="gap:0.45rem;">
                    <div class="bk-between">
                      <span class="bk-badge ${kind === 'faq' ? 'bk-badge--emerald' : kind === 'update_poll' ? 'bk-badge--amber' : ''}">${escapeHtml(kind)}</span>
                      <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-del-ann="${escapeHtml(a.id)}">${icon('trash', 12)}</button>
                    </div>
                    <strong style="font-size:0.9rem;">${escapeHtml(a.pollQuestion || a.title)}</strong>
                    <p class="bk-text-secondary" style="font-size:0.8rem;">${escapeHtml(cleanReadableText(a.body))}</p>
                    ${kind === 'update_poll' && Array.isArray(a.pollOptions) ? `
                      <div class="bk-stack" style="gap:0.3rem;">
                        ${a.pollOptions.map((opt, idx) => {
                          const cnt = vList.filter((v) => Number(v.optionIndex) === idx).length;
                          const pct = vList.length > 0 ? Math.round((cnt / vList.length) * 100) : 0;
                          return `
                            <button type="button" data-adm-vote="${escapeHtml(a.id)}|${idx}" class="bk-btn bk-btn--sm ${myIdx === idx ? 'bk-btn--primary' : 'bk-btn--secondary'}" style="justify-content:space-between;width:100%;">
                              <span>${escapeHtml(opt)}</span>
                              <span class="font-mono-tabular">${pct}% (${cnt})</span>
                            </button>
                          `;
                        }).join('')}
                      </div>
                    ` : ''}
                  </div>
                `;
              }).join('') || '<div class="bk-text-muted">Belum ada pengumuman, FAQ, atau voting.</div>'}
            </div>
          </div>
        </div>
      `;
    }

    if (activeTab === 'moderation') {
      const reps = dash.reports || [];
      const revs = dash.reviews || [];
      return `
        <div class="bk-grid-2">
          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Laporan Pesan Komunitas (${reps.length})</h3>
            <div class="bk-stack" style="gap:0.55rem;">
              ${reps.map((r) => `
                <div class="bk-card-elevated bk-stack" style="gap:0.4rem;">
                  <div class="bk-between">
                    <span class="bk-badge ${r.status === 'pending' ? 'bk-badge--amber' : 'bk-badge--emerald'}">${escapeHtml(r.status)}</span>
                    <span class="bk-text-muted" style="font-size:0.74rem;">Pelapor: ${escapeHtml(r.reporterName)}</span>
                  </div>
                  <p style="font-size:0.82rem;">"${escapeHtml(r.contentSnapshot)}"</p>
                  <div class="bk-text-muted" style="font-size:0.75rem;">Alasan: ${escapeHtml(r.reason)}</div>
                  ${r.status === 'pending' ? `
                    <div class="bk-row" style="gap:0.4rem;">
                      <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-rep-ok="${escapeHtml(r.id)}">Tandai Selesai</button>
                      <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-rep-del="${escapeHtml(r.id)}">Hapus Pesan &amp; Selesai</button>
                    </div>
                  ` : ''}
                </div>
              `).join('') || '<div class="bk-text-muted">Tidak ada laporan pesan.</div>'}
            </div>
          </div>

          <div class="bk-card bk-stack">
            <h3 style="font-size:1.05rem;">Balas Ulasan Komunitas (${revs.length})</h3>
            <div class="bk-stack" style="gap:0.55rem;max-height:460px;overflow-y:auto;">
              ${revs.map((rv) => `
                <div class="bk-card-elevated bk-stack" style="gap:0.4rem;">
                  <div class="bk-between">
                    <strong>${escapeHtml(rv.authorName)} (★ ${Number(rv.rating || 5)})</strong>
                    <span class="bk-badge">${escapeHtml(rv.category)}</span>
                  </div>
                  <p style="font-size:0.82rem;">${escapeHtml(rv.content)}</p>
                  <div class="bk-row" style="gap:0.4rem;">
                    <input class="bk-input" data-rev-reply-inp="${escapeHtml(rv.id)}" value="${escapeHtml(rv.adminResponse || '')}" placeholder="Tulis balasan resmi Admin..." style="flex:1;padding:0.4rem 0.65rem;font-size:0.8rem;" />
                    <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" data-rev-reply-btn="${escapeHtml(rv.id)}">Balas</button>
                  </div>
                </div>
              `).join('') || '<div class="bk-text-muted">Belum ada ulasan.</div>'}
            </div>
          </div>
        </div>
      `;
    }

    if (activeTab === 'letters') {
      const letters = dash.adminLetters || [];
      return `
        <div class="bk-card bk-stack">
          <h3 style="font-size:1.08rem;">Kotak Surat Rahasia ke Admin (${letters.length})</h3>
          <div class="bk-stack" style="gap:0.65rem;">
            ${letters.map((l) => `
              <div class="bk-card-elevated bk-stack" style="gap:0.45rem;border-color:${l.status === 'unread' ? 'var(--accent-secondary)' : 'var(--border-hairline)'};">
                <div class="bk-between">
                  <strong>${escapeHtml(l.subject)} <span class="bk-badge ${l.status === 'unread' ? 'bk-badge--amber' : ''}">${l.status === 'unread' ? 'Baru' : 'Dibaca'}</span></strong>
                  <div class="bk-row" style="gap:0.35rem;">
                    <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-ltr-toggle="${escapeHtml(l.id)}|${l.status === 'unread' ? 'read' : 'unread'}">
                      Tandai ${l.status === 'unread' ? 'Dibaca' : 'Belum Dibaca'}
                    </button>
                    <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-ltr-del="${escapeHtml(l.id)}">${icon('trash', 13)}</button>
                  </div>
                </div>
                <div class="bk-text-muted" style="font-size:0.75rem;">Dari: ${escapeHtml(l.senderName)} (@${escapeHtml(l.senderUsername)})</div>
                <p style="font-size:0.86rem;line-height:1.55;">${escapeHtml(l.message)}</p>
              </div>
            `).join('') || '<div class="bk-text-muted">Kotak surat kosong.</div>'}
          </div>
        </div>
      `;
    }

    // Email Tab
    return `
      <div class="bk-grid-2">
        <form id="adm-email-form" class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Kirim Broadcast Email Resmi</h3>
          <p class="bk-text-muted" style="font-size:0.78rem;">
            Status Resend API: <strong>${emailData.providerConfigured ? 'Aktif Terhubung' : 'Mode Log Internal (Tambahkan RESEND_API_KEY di .env)'}</strong>
          </p>
          <div>
            <label class="bk-label" for="ae-seg">Segmen Penerima</label>
            <select id="ae-seg" class="bk-select">
              <option value="Semua Pengguna">Semua Pengguna Terdaftar (${users.filter((u) => u.email).length})</option>
              <option value="Pelajar Aktif">Pelajar Aktif (Streak &ge; 3 hari)</option>
            </select>
          </div>
          <div>
            <label class="bk-label" for="ae-subj">Subjek Email</label>
            <input id="ae-subj" class="bk-input" placeholder="Info Fitur Terbaru BelajarKuy!" required />
          </div>
          <div>
            <label class="bk-label" for="ae-body">Isi Email</label>
            <textarea id="ae-body" class="bk-textarea" rows="5" placeholder="Tulis pesan email resmi..." required></textarea>
          </div>
          <button type="submit" class="bk-btn bk-btn--primary">${icon('mail', 15)}<span>Kirim Email Broadcast</span></button>
        </form>

        <div class="bk-card bk-stack">
          <h3 style="font-size:1.05rem;">Riwayat Pengiriman Email (${(emailData.logs || []).length})</h3>
          <div class="bk-stack" style="gap:0.45rem;max-height:380px;overflow-y:auto;">
            ${(emailData.logs || []).map((lg) => `
              <div class="bk-card-elevated" style="font-size:0.8rem;">
                <div class="bk-between">
                  <strong>${escapeHtml(lg.subject)}</strong>
                  <span class="bk-text-muted">${new Date(lg.sentAt).toLocaleDateString('id-ID')}</span>
                </div>
                <div class="bk-text-muted" style="margin-top:0.2rem;">${escapeHtml(lg.segment)} (${lg.recipientCount} penerima) &bull; ${escapeHtml(lg.status)}</div>
              </div>
            `).join('') || '<div class="bk-text-muted">Belum ada email terkirim.</div>'}
          </div>
        </div>
      </div>
    `;
  };

  const render = () => {
    root.innerHTML = `
      <div class="bk-stack-lg">
        <div class="bk-between">
          <div>
            <span class="bk-badge bk-badge--amber">${icon('shield', 13)}<span>Admin Command Center</span></span>
            <h2 style="font-size:1.35rem;margin-top:0.35rem;">Kontrol Ekosistem BelajarKuy</h2>
          </div>
          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="adm-refresh-btn">${icon('rotateCcw', 14)}<span>Segarkan Data</span></button>
        </div>

        <div class="bk-tabs" id="adm-tabs">
          ${ADMIN_TABS.map((t) => `
            <button type="button" class="bk-tab ${activeTab === t.id ? 'is-active' : ''}" data-adm-tab="${t.id}">${escapeHtml(t.label)}</button>
          `).join('')}
        </div>

        <div id="adm-tab-panel">${renderTabBody()}</div>
      </div>
    `;

    root.querySelector('#adm-refresh-btn')?.addEventListener('click', loadAll);
    root.querySelectorAll('[data-adm-tab]').forEach((b) => {
      b.addEventListener('click', () => { activeTab = b.getAttribute('data-adm-tab'); render(); });
    });

    // Users tab handlers
    root.querySelectorAll('[data-u-save]').forEach((b) => {
      b.addEventListener('click', async () => {
        const uid = b.getAttribute('data-u-save');
        const role = root.querySelector(`[data-u-role="${CSS.escape(uid)}"]`)?.value;
        const xp = Number(root.querySelector(`[data-u-xp="${CSS.escape(uid)}"]`)?.value || 0);
        try {
          await api.patch(`/api/admin/users/${encodeURIComponent(uid)}`, { role, xp });
          showToast('Data pengguna diperbarui!', 'success');
          await loadAll();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal update user.', 'error');
        }
      });
    });

    root.querySelectorAll('[data-u-notif]').forEach((b) => {
      b.addEventListener('click', async () => {
        const uid = b.getAttribute('data-u-notif');
        await api.post('/api/admin/notify', { targetUid: uid, title: 'Pesan dari Admin BKUY!', body: 'Tetap semangat belajar dan cek jadwal harianmu ya!' });
        showToast('Notifikasi langsung dikirim ke user!', 'success');
      });
    });

    // Gift tab
    root.querySelector('#adm-gift-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.post('/api/admin/gift', {
          mode: root.querySelector('#gf-mode').value,
          targetUid: root.querySelector('#gf-user').value,
          xpAmount: Number(root.querySelector('#gf-xp').value || 100),
          badgeId: root.querySelector('#gf-badge').value,
          title: root.querySelector('#gf-title').value.trim(),
          message: root.querySelector('#gf-msg').value.trim(),
        });
        showToast(`Hadiah XP terkirim ke ${res.deliveredCount} pengguna!`, 'success');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengirim hadiah.', 'error');
      }
    });

    // Certificates tab
    root.querySelector('#adm-cert-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/api/admin/certificates', {
          uid: root.querySelector('#ac-uid').value,
          achievementTitle: root.querySelector('#ac-title').value.trim(),
          periodLabel: root.querySelector('#ac-period').value.trim(),
        });
        showToast('Sertifikat berhasil diterbitkan!', 'success');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menerbitkan sertifikat.', 'error');
      }
    });
    root.querySelectorAll('[data-del-cert]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.delete(`/api/admin/certificates/${encodeURIComponent(b.getAttribute('data-del-cert'))}`);
        await loadAll();
      });
    });

    // Rooms tab
    root.querySelector('#adm-room-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.post('/api/admin/rooms', {
          name: root.querySelector('#ar-name').value.trim(),
          subject: root.querySelector('#ar-subj').value.trim(),
          description: root.querySelector('#ar-desc').value.trim(),
        });
        showToast('Grup komunitas baru dibuat!', 'success');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membuat grup.', 'error');
      }
    });
    root.querySelectorAll('[data-del-room]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.delete(`/api/admin/rooms/${encodeURIComponent(b.getAttribute('data-del-room'))}`);
        await loadAll();
      });
    });

    // Content (Announcement / FAQ / Voting) tab
    root.querySelector('#ac-kind')?.addEventListener('change', (e) => {
      contentKind = e.target.value;
      render();
    });
    root.querySelector('#adm-add-poll-opt')?.addEventListener('click', () => {
      if (pollOptions.length < 6) {
        pollOptions.push(`Opsi ${pollOptions.length + 1}`);
        render();
      }
    });
    root.querySelectorAll('[data-poll-opt-idx]').forEach((inp) => {
      inp.addEventListener('input', () => {
        pollOptions[Number(inp.getAttribute('data-poll-opt-idx'))] = inp.value;
      });
    });
    root.querySelectorAll('[data-rm-poll-opt]').forEach((b) => {
      b.addEventListener('click', () => {
        pollOptions.splice(Number(b.getAttribute('data-rm-poll-opt')), 1);
        render();
      });
    });
    root.querySelector('#adm-content-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const title = root.querySelector('#ac-ctitle').value.trim();
        const body = root.querySelector('#ac-cbody').value.trim();
        await api.post('/api/admin/announcements', {
          kind: contentKind,
          title,
          body,
          ...(contentKind === 'update_poll' ? { pollQuestion: title, pollOptions: pollOptions.map((o) => o.trim()).filter(Boolean) } : {}),
        });
        showToast('Konten berhasil dipublikasikan!', 'success');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mempublikasikan konten.', 'error');
      }
    });
    root.querySelectorAll('[data-del-ann]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.delete(`/api/admin/announcements/${encodeURIComponent(b.getAttribute('data-del-ann'))}`);
        await loadAll();
      });
    });
    root.querySelectorAll('[data-adm-vote]').forEach((b) => {
      b.addEventListener('click', async () => {
        const [id, idx] = b.getAttribute('data-adm-vote').split('|');
        await api.post(`/api/community/announcements/${encodeURIComponent(id)}/vote`, { optionIndex: Number(idx) });
        await loadAll();
      });
    });

    // Moderation & Reviews
    root.querySelectorAll('[data-rep-ok]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.post(`/api/admin/reports/${encodeURIComponent(b.getAttribute('data-rep-ok'))}/resolve`, { deleteMessage: false });
        await loadAll();
      });
    });
    root.querySelectorAll('[data-rep-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.post(`/api/admin/reports/${encodeURIComponent(b.getAttribute('data-rep-del'))}/resolve`, { deleteMessage: true });
        await loadAll();
      });
    });
    root.querySelectorAll('[data-rev-reply-btn]').forEach((b) => {
      b.addEventListener('click', async () => {
        const id = b.getAttribute('data-rev-reply-btn');
        const txt = root.querySelector(`[data-rev-reply-inp="${CSS.escape(id)}"]`)?.value.trim() || '';
        await api.post(`/api/admin/reviews/${encodeURIComponent(id)}/respond`, { adminResponse: txt });
        showToast('Balasan ulasan disimpan!', 'success');
        await loadAll();
      });
    });

    // Letters
    root.querySelectorAll('[data-ltr-toggle]').forEach((b) => {
      b.addEventListener('click', async () => {
        const [id, status] = b.getAttribute('data-ltr-toggle').split('|');
        await api.patch(`/api/admin/letters/${encodeURIComponent(id)}/status`, { status });
        await loadAll();
      });
    });
    root.querySelectorAll('[data-ltr-del]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api.delete(`/api/admin/letters/${encodeURIComponent(b.getAttribute('data-ltr-del'))}`);
        await loadAll();
      });
    });

    // Email broadcast
    root.querySelector('#adm-email-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const seg = root.querySelector('#ae-seg').value;
      const filteredUsers = seg === 'Pelajar Aktif' ? users.filter((u) => Number(u.streakDays || 0) >= 3) : users;
      const recipients = filteredUsers.map((u) => u.email).filter(Boolean);
      try {
        const res = await api.post('/api/admin/send-mail', {
          segment: seg,
          subject: root.querySelector('#ae-subj').value.trim(),
          body: root.querySelector('#ae-body').value.trim(),
          recipients,
        });
        showToast(res.status || 'Broadcast email tercatat.', 'success');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengirim email.', 'error');
      }
    });
  };

  loadAll();
}
