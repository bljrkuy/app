/* Community Workspace — Real-time WebSocket Rooms, Group Picker, Polls, AI Assistant, Moderation & Realistic Whiteboard */
import { APP_CONFIG } from '/config/app-config.js';
import { api, getStoredToken } from '/js/api-client.js';
import { awardLearningXp } from '/js/database.js';
import { escapeHtml, formatInlineRichHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { isAdminUser } from '/js/auth.js';
import { state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { renderThemedAvatar } from '/js/components/themed-avatar.js';
import { showToast } from '/js/components/toast.js';
import { openWhiteboardModal } from '/js/features/whiteboard.js';

export function renderCommunityHtml() {
  return `<div id="community-module-root"></div>`;
}

export function mountCommunity(containerEl) {
  const root = containerEl.querySelector('#community-module-root');
  let rooms = [];
  let activeRoomId = 'matematika';
  let messages = [];
  let polls = [];
  let pollVotes = {};
  let replyTo = null;
  let onlineCount = 1;
  let typingUsers = new Set();
  let ws = null;
  let destroyed = false;

  const activeRoom = () => rooms.find((r) => r.id === activeRoomId) || rooms[0] || { id: activeRoomId, name: 'Ruang Diskusi', subject: 'Umum' };

  const wsSend = (payload) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const connectWs = () => {
    if (ws) { try { ws.close(); } catch {} }
    const token = getStoredToken();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/community?token=${encodeURIComponent(token || '')}&roomId=${encodeURIComponent(activeRoomId)}`;
    try {
      ws = new WebSocket(url);
      ws.onmessage = (ev) => {
        if (destroyed) return;
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'presence:update') {
            onlineCount = Number(data.onlineCount || 1);
            const badge = root.querySelector('#comm-online-badge');
            if (badge) badge.textContent = `${onlineCount} Online`;
          } else if (data.type === 'typing:start' && data.displayName) {
            typingUsers.add(data.displayName);
            updateTypingUi();
          } else if (data.type === 'typing:stop' && data.displayName) {
            typingUsers.delete(data.displayName);
            updateTypingUi();
          } else if (data.type === 'message:created' && data.message && data.message.roomId === activeRoomId) {
            if (!messages.some((m) => m.id === data.message.id)) {
              messages.push(data.message);
              renderMessagesOnly();
            }
          } else if (data.type === 'message:reaction' && data.message) {
            messages = messages.map((m) => (m.id === data.message.id ? data.message : m));
            renderMessagesOnly();
          } else if (data.type === 'poll:updated') {
            loadRoomData();
          }
        } catch {
          // Ignore malformed WS frame
        }
      };
    } catch {
      // Ignore WS connection error
    }
  };

  const updateTypingUi = () => {
    const el = root.querySelector('#comm-typing-line');
    if (!el) return;
    el.textContent = typingUsers.size > 0 ? `${Array.from(typingUsers).slice(0, 2).join(', ')} sedang mengetik...` : '';
  };

  const loadRoomData = async () => {
    try {
      const res = await api.get(`/api/community/rooms/${encodeURIComponent(activeRoomId)}/messages`);
      messages = res.messages || [];
      polls = res.polls || [];
      pollVotes = res.pollVotes || {};
    } catch {
      messages = [];
      polls = [];
    }
    if (!destroyed) render();
  };

  const renderMessagesHtml = () => {
    const uid = state.user?.uid;
    if (messages.length === 0) {
      return '<div class="bk-text-muted" style="margin:auto;text-align:center;font-size:0.86rem;">Belum ada diskusi di ruang ini. Mulai obrolan atau tanya AI Komunitas!</div>';
    }
    return messages.map((m) => {
      const liked = Array.isArray(m.likedBy) && uid && m.likedBy.includes(uid);
      const replyTarget = m.replyToId ? messages.find((x) => x.id === m.replyToId) : null;
      return `
        <div class="bk-card-elevated bk-stack" style="gap:0.45rem;border-color:${m.isAiAssistant ? 'rgba(56,189,248,0.4)' : 'var(--border-hairline)'};">
          <div class="bk-between">
            <div class="bk-row" style="gap:0.55rem;">
              ${renderThemedAvatar({
                displayName: m.authorName,
                avatarUrl: m.authorAvatarUrl,
                profileThemeId: m.authorProfileTheme,
                size: 30,
              })}
              <div>
                <strong style="font-size:0.84rem;">${escapeHtml(m.authorName)}</strong>
                <span class="bk-badge" style="margin-left:0.35rem;font-size:0.65rem;">${escapeHtml(m.authorLevel || 'Pelajar')}</span>
              </div>
            </div>
            <span class="bk-text-muted" style="font-size:0.7rem;">${new Date(m.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>

          ${replyTarget ? `
            <div style="border-left:2px solid var(--accent-secondary);padding-left:0.55rem;font-size:0.75rem;color:var(--text-muted);">
              Membalas ${escapeHtml(replyTarget.authorName)}: ${escapeHtml(String(replyTarget.content).slice(0, 80))}
            </div>
          ` : ''}

          <div style="font-size:0.86rem;line-height:1.55;">${formatInlineRichHtml(m.content)}</div>

          <div class="bk-row" style="gap:0.35rem;">
            <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-cmsg-like="${escapeHtml(m.id)}" style="color:${liked ? '#fb7185' : 'var(--text-muted)'};">
              ${icon('heart', 13)}<span>${Number(m.likesCount || 0)}</span>
            </button>
            <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-cmsg-reply="${escapeHtml(m.id)}">Balas</button>
            ${!m.isAiAssistant && m.uid !== uid ? `
              <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" data-cmsg-report="${escapeHtml(m.id)}" title="Laporkan pesan">${icon('flag', 13)}</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  };

  const renderMessagesOnly = () => {
    const sc = root.querySelector('#comm-msg-scroll');
    if (!sc) return;
    sc.innerHTML = renderMessagesHtml();
    bindMessageButtons(sc);
    sc.scrollTop = sc.scrollHeight;
  };

  const bindMessageButtons = (scope) => {
    scope.querySelectorAll('[data-cmsg-like]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cmsg-like');
        try {
          const res = await api.post(`/api/community/messages/${encodeURIComponent(id)}/like`, {});
          messages = messages.map((m) => (m.id === id ? res.message : m));
          wsSend({ type: 'message:reaction', roomId: activeRoomId, message: res.message });
          renderMessagesOnly();
        } catch {}
      });
    });

    scope.querySelectorAll('[data-cmsg-reply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = messages.find((m) => m.id === btn.getAttribute('data-cmsg-reply'));
        if (target) {
          replyTo = target;
          render();
        }
      });
    });

    scope.querySelectorAll('[data-cmsg-report]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-cmsg-report');
        await api.post(`/api/community/messages/${encodeURIComponent(id)}/report`, { reason: 'Konten tidak sesuai etika diskusi' }).catch(() => {});
        showToast('Laporan pesan dikirim ke Admin untuk ditinjau.', 'info');
      });
    });
  };

  const render = () => {
    const room = activeRoom();
    const uid = state.user?.uid;
    const isAdmin = isAdminUser(state.user);

    root.innerHTML = `
      <div class="bk-stack-lg">
        <!-- Header + Group Picker + Whiteboard + Ask AI -->
        <div class="bk-card bk-between">
          <div>
            <div class="bk-row" style="gap:0.5rem;">
              <h2 style="font-size:1.25rem;">${escapeHtml(room.name)}</h2>
              <span class="bk-badge bk-badge--emerald" id="comm-online-badge">${onlineCount} Online</span>
            </div>
            <p class="bk-text-muted" style="font-size:0.8rem;margin-top:0.2rem;">${escapeHtml(room.description || `Ruang belajar kolaboratif ${room.subject}`)}</p>
          </div>
          <div class="bk-row" style="gap:0.5rem;">
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="comm-pick-room">
              ${icon('messageSquare', 14)}<span>Pilih Grup (${rooms.length})</span>
            </button>
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="comm-whiteboard-btn">
              ${icon('chalkboard', 14)}<span>Buka Papan Tulis</span>
            </button>
            <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" id="comm-ask-ai-btn">
              ${icon('sparkles', 14)}<span>Tanya AI Grup</span>
            </button>
          </div>
        </div>

        <div class="community-layout">
          <!-- Real-time Chat Window -->
          <div class="bk-card community-chat-box" style="padding:0;">
            <div class="community-messages-scroll" id="comm-msg-scroll">
              ${renderMessagesHtml()}
            </div>
            <div id="comm-typing-line" class="bk-text-muted" style="font-size:0.74rem;padding:0 1rem 0.25rem;min-height:18px;"></div>
            ${replyTo ? `
              <div class="bk-between" style="padding:0.45rem 1rem;background:var(--accent-soft);font-size:0.76rem;">
                <span>Membalas <strong>${escapeHtml(replyTo.authorName)}</strong>: ${escapeHtml(String(replyTo.content).slice(0, 65))}</span>
                <button type="button" class="bk-btn bk-btn--ghost bk-btn--sm" id="comm-cancel-reply">${icon('x', 13)}</button>
              </div>
            ` : ''}
            <form id="comm-send-form" style="padding:0.8rem;border-top:1px solid var(--border-hairline);display:flex;gap:0.5rem;">
              <input id="comm-msg-input" class="bk-input" style="flex:1;" placeholder="Tulis pesan atau ajak teman berdiskusi..." required />
              <button type="submit" class="bk-btn bk-btn--primary">${icon('send', 16)}<span>Kirim</span></button>
            </form>
          </div>

          <!-- Room Polls Sidebar -->
          <div class="bk-card bk-stack" style="gap:0.75rem;">
            <div class="bk-between">
              <strong style="font-size:0.98rem;">Voting &amp; Polling Grup</strong>
              <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="comm-new-poll">${icon('plus', 13)}<span>Buat Voting</span></button>
            </div>
            ${polls.length === 0 ? '<div class="bk-text-muted" style="font-size:0.82rem;">Belum ada voting di grup ini.</div>' : `
              <div class="bk-stack" style="gap:0.75rem;">
                ${polls.map((poll) => {
                  const votesMap = pollVotes[poll.id] || {};
                  const voteList = Object.values(votesMap);
                  const total = voteList.length;
                  const myOpt = uid && votesMap[uid] ? Number(votesMap[uid].optionIndex) : -1;
                  const canManage = poll.createdByUid === uid || isAdmin;
                  return `
                    <div class="bk-card-elevated bk-stack" style="gap:0.5rem;">
                      <div class="bk-between">
                        <span class="bk-badge ${poll.isOpen ? 'bk-badge--emerald' : 'bk-badge--rose'}">${poll.isOpen ? 'Aktif' : 'Ditutup'}</span>
                        <span class="font-mono-tabular bk-text-muted" style="font-size:0.72rem;">${total} suara</span>
                      </div>
                      <strong style="font-size:0.88rem;">${escapeHtml(poll.question)}</strong>
                      <div class="bk-stack" style="gap:0.35rem;">
                        ${(poll.options || []).map((opt, idx) => {
                          const cnt = voteList.filter((v) => Number(v.optionIndex) === idx).length;
                          const pct = total > 0 ? Math.round((cnt / total) * 100) : 0;
                          const picked = myOpt === idx;
                          return `
                            <button type="button" data-poll-vote="${escapeHtml(poll.id)}|${idx}" ${poll.isOpen ? '' : 'disabled'} class="bk-surface" style="position:relative;overflow:hidden;border-radius:0.65rem;padding:0.48rem 0.7rem;text-align:left;cursor:pointer;border:1px solid ${picked ? 'var(--accent-secondary)' : 'var(--border-hairline)'};width:100%;">
                              <div style="position:absolute;inset:0;width:${pct}%;background:${picked ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.12)'};pointer-events:none;"></div>
                              <div class="bk-between" style="position:relative;z-index:1;font-size:0.78rem;color:var(--text-primary);">
                                <span>${picked ? '✓ ' : ''}${escapeHtml(opt)}</span>
                                <span class="font-mono-tabular">${pct}%</span>
                              </div>
                            </button>
                          `;
                        }).join('')}
                      </div>
                      ${canManage ? `
                        <div class="bk-row" style="gap:0.35rem;">
                          <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" data-poll-toggle="${escapeHtml(poll.id)}">${poll.isOpen ? 'Tutup' : 'Buka'}</button>
                          <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" data-poll-del="${escapeHtml(poll.id)}">${icon('trash', 12)}</button>
                        </div>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    const sc = root.querySelector('#comm-msg-scroll');
    if (sc) {
      bindMessageButtons(sc);
      sc.scrollTop = sc.scrollHeight;
    }

    root.querySelector('#comm-cancel-reply')?.addEventListener('click', () => { replyTo = null; render(); });

    root.querySelector('#comm-pick-room')?.addEventListener('click', () => {
      openModal({
        title: 'Pilih Grup Belajar Komunitas',
        contentHtml: `
          <div class="bk-stack" style="gap:0.55rem;">
            ${rooms.map((r) => `
              <button type="button" data-choose-room="${escapeHtml(r.id)}" class="bk-card-elevated bk-between" style="cursor:pointer;text-align:left;border-color:${r.id === activeRoomId ? 'var(--accent-secondary)' : 'var(--border-hairline)'};">
                <div>
                  <strong style="font-size:0.92rem;">${escapeHtml(r.name)}</strong>
                  <div class="bk-text-muted" style="font-size:0.78rem;">${escapeHtml(r.description || r.subject)}</div>
                </div>
                <span class="bk-badge">${escapeHtml(r.subject)}</span>
              </button>
            `).join('')}
          </div>
        `,
        onMount: (body) => {
          body.querySelectorAll('[data-choose-room]').forEach((b) => {
            b.addEventListener('click', () => {
              activeRoomId = b.getAttribute('data-choose-room');
              replyTo = null;
              closeModal();
              connectWs();
              loadRoomData();
            });
          });
        },
      });
    });

    root.querySelector('#comm-whiteboard-btn')?.addEventListener('click', () => {
      openWhiteboardModal({
        title: `Papan Tulis Kolaborasi · ${room.name}`,
        subtitle: 'Gambar skema/rumus lalu bagikan ke grup diskusi',
        mode: 'community',
        roomId: room.id,
        roomName: room.name,
        onPosted: (msg) => {
          if (msg) {
            messages.push(msg);
            wsSend({ type: 'message:created', roomId: room.id, message: msg });
            render();
          }
        },
      });
    });

    root.querySelector('#comm-ask-ai-btn')?.addEventListener('click', () => {
      openModal({
        title: `Tanya AI Assistant di ${room.name}`,
        contentHtml: `
          <form id="comm-ai-form" class="bk-stack">
            <label class="bk-label" for="comm-ai-q">Pertanyaan untuk Dijawab di Grup</label>
            <textarea id="comm-ai-q" class="bk-textarea" rows="3" placeholder="Tulis soal atau topik agar AI membantu menjelaskan ke seluruh anggota grup..." required></textarea>
            <button type="submit" class="bk-btn bk-btn--primary" id="comm-ai-submit">Tanya &amp; Bagikan ke Grup</button>
          </form>
        `,
        onMount: (body) => {
          body.querySelector('#comm-ai-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const q = body.querySelector('#comm-ai-q').value.trim();
            const btn = body.querySelector('#comm-ai-submit');
            btn.disabled = true;
            try {
              const ai = await api.post('/api/community/assistant', { roomSubject: room.subject, question: q });
              const posted = await api.post(`/api/community/rooms/${encodeURIComponent(room.id)}/messages`, {
                content: `Pertanyaan: ${q}\n\n${ai.reply}`,
                isAiAssistant: true,
              });
              if (posted?.message) {
                messages.push(posted.message);
                wsSend({ type: 'message:created', roomId: room.id, message: posted.message });
              }
              closeModal();
              render();
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal memanggil AI Komunitas.', 'error');
              btn.disabled = false;
            }
          });
        },
      });
    });

    root.querySelector('#comm-new-poll')?.addEventListener('click', () => {
      openModal({
        title: 'Buat Voting Baru di Grup',
        contentHtml: `
          <form id="comm-poll-form" class="bk-stack">
            <div>
              <label class="bk-label" for="cp-q">Pertanyaan Voting</label>
              <input id="cp-q" class="bk-input" placeholder="Misal: Kapan kita bahas tryout UTBK bareng?" required />
            </div>
            <div>
              <label class="bk-label" for="cp-opts">Opsi Pilihan (pisahkan dengan baris baru)</label>
              <textarea id="cp-opts" class="bk-textarea" rows="4" placeholder="Sabtu 19:00 WIB\nMinggu 10:00 WIB\nSenin 20:00 WIB" required></textarea>
            </div>
            <button type="submit" class="bk-btn bk-btn--primary">Terbitkan Voting</button>
          </form>
        `,
        onMount: (body) => {
          body.querySelector('#comm-poll-form')?.addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const question = body.querySelector('#cp-q').value.trim();
            const options = body.querySelector('#cp-opts').value.split('\n').map((s) => s.trim()).filter(Boolean);
            try {
              await api.post(`/api/community/rooms/${encodeURIComponent(room.id)}/polls`, { question, options });
              wsSend({ type: 'poll:updated', roomId: room.id });
              closeModal();
              await loadRoomData();
              showToast('Voting grup diterbitkan!', 'success');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Gagal membuat voting.', 'error');
            }
          });
        },
      });
    });

    root.querySelectorAll('[data-poll-vote]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [pid, idx] = btn.getAttribute('data-poll-vote').split('|');
        try {
          const res = await api.post(`/api/community/polls/${encodeURIComponent(pid)}/vote`, { optionIndex: Number(idx) });
          pollVotes[pid] = res.votes || {};
          wsSend({ type: 'poll:updated', roomId: activeRoomId });
          render();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal voting.', 'error');
        }
      });
    });

    root.querySelectorAll('[data-poll-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api.patch(`/api/community/polls/${encodeURIComponent(btn.getAttribute('data-poll-toggle'))}/toggle`, {}).catch(() => {});
        wsSend({ type: 'poll:updated', roomId: activeRoomId });
        await loadRoomData();
      });
    });

    root.querySelectorAll('[data-poll-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api.delete(`/api/community/polls/${encodeURIComponent(btn.getAttribute('data-poll-del'))}`).catch(() => {});
        wsSend({ type: 'poll:updated', roomId: activeRoomId });
        await loadRoomData();
      });
    });

    const msgInput = root.querySelector('#comm-msg-input');
    let typingTimeout = null;
    msgInput?.addEventListener('input', () => {
      wsSend({ type: 'typing:start', roomId: activeRoomId, displayName: state.user?.displayName || 'Pelajar' });
      window.clearTimeout(typingTimeout);
      typingTimeout = window.setTimeout(() => {
        wsSend({ type: 'typing:stop', roomId: activeRoomId, displayName: state.user?.displayName || 'Pelajar' });
      }, 1500);
    });

    root.querySelector('#comm-send-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = msgInput?.value.trim() || '';
      if (!text) return;
      msgInput.value = '';
      try {
        const res = await api.post(`/api/community/rooms/${encodeURIComponent(activeRoomId)}/messages`, {
          content: text,
          replyToId: replyTo?.id,
        });
        replyTo = null;
        if (res.message) {
          messages.push(res.message);
          wsSend({ type: 'message:created', roomId: activeRoomId, message: res.message });
        }
        await awardLearningXp({ xpDelta: 5, badgeId: 'community_helper' }).catch(() => {});
        render();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengirim pesan.', 'error');
      }
    });
  };

  api.get('/api/community/rooms')
    .then((res) => {
      rooms = res.rooms && res.rooms.length > 0 ? res.rooms : APP_CONFIG.defaultCommunityRooms;
      if (!rooms.some((r) => r.id === activeRoomId)) activeRoomId = rooms[0].id;
      connectWs();
      return loadRoomData();
    })
    .catch(() => {
      rooms = APP_CONFIG.defaultCommunityRooms;
      render();
    });

  return () => {
    destroyed = true;
    if (ws) { try { ws.close(); } catch {} }
  };
}
