/* Realistic Classroom Whiteboard & Blackboard Modal (Usable in Learning Center & Community) */
import { api } from '/js/api-client.js';
import { saveNote } from '/js/database.js';
import { escapeHtml } from '/js/format-text.js';
import { icon } from '/js/icons.js';
import { playLearningSound } from '/js/sound.js';
import { state } from '/js/session.js';
import { openModal, closeModal } from '/js/components/modal.js';
import { showToast } from '/js/components/toast.js';

const PEN_COLORS = [
  { value: '#0f172a', darkValue: '#f8fafc', name: 'Hitam / Putih' },
  { value: '#0284c7', darkValue: '#38bdf8', name: 'Biru' },
  { value: '#059669', darkValue: '#34d399', name: 'Hijau' },
  { value: '#e11d48', darkValue: '#fb7185', name: 'Merah' },
  { value: '#d97706', darkValue: '#fbbf24', name: 'Kuning' },
  { value: '#7c3aed', darkValue: '#c084fc', name: 'Ungu' },
  { value: '#ea580c', darkValue: '#fb923c', name: 'Oranye' },
];

const BOARDS = [
  { id: 'whiteboard', label: 'Papan Putih' },
  { id: 'greenboard', label: 'Papan Kapur Hijau' },
  { id: 'blackboard', label: 'Papan Hitam' },
  { id: 'math_grid', label: 'Grid Matematika' },
  { id: 'lined', label: 'Kertas Bergaris' },
];

const TOOLS = [
  { id: 'marker', label: 'Spidol' },
  { id: 'chalk', label: 'Kapur' },
  { id: 'highlighter', label: 'Stabilo' },
  { id: 'eraser', label: 'Penghapus' },
  { id: 'line', label: 'Garis' },
  { id: 'arrow', label: 'Panah' },
  { id: 'rect', label: 'Kotak' },
  { id: 'circle', label: 'Lingkaran' },
  { id: 'triangle', label: 'Segitiga' },
];

export function openWhiteboardModal({
  title = 'Papan Tulis Realistis BelajarKuy',
  subtitle = 'Tulis rumus, sketsa diagram, atau tempel sticky notes',
  mode = 'standalone', // 'community' | 'learning' | 'standalone'
  roomId = '',
  roomName = '',
  documentId = '',
  documentTitle = '',
  initialBoardTheme = 'whiteboard',
  onPosted = null,
}) {
  let boardTheme = initialBoardTheme;
  let tool = 'marker';
  let activeColorIdx = 1;
  let lineWidth = 4;
  let isDrawing = false;
  let lastPos = { x: 0, y: 0 };
  let startPos = { x: 0, y: 0 };
  let actions = [];
  let redoStack = [];
  let currentStroke = [];
  let stickyNotes = [];

  openModal({
    title,
    full: true,
    contentHtml: `
      <div class="bk-stack" style="gap:0.75rem;">
        <div class="bk-between" style="font-size:0.8rem;">
          <span class="bk-text-muted">${escapeHtml(subtitle)}${roomName ? ` &bull; Grup ${escapeHtml(roomName)}` : ''}${documentTitle ? ` &bull; ${escapeHtml(documentTitle)}` : ''}</span>
          <div class="bk-row" style="gap:0.35rem;">
            ${BOARDS.map((b) => `<button type="button" class="bk-btn bk-btn--sm ${b.id === boardTheme ? 'bk-btn--primary' : 'bk-btn--secondary'}" data-wb-board="${b.id}">${escapeHtml(b.label)}</button>`).join('')}
          </div>
        </div>

        <!-- Toolbar -->
        <div class="bk-surface-elevated bk-between" style="padding:0.55rem 0.75rem;border-radius:0.85rem;gap:0.5rem;">
          <div class="bk-row" style="gap:0.35rem;">
            ${TOOLS.map((t) => `<button type="button" class="bk-btn bk-btn--sm ${t.id === tool ? 'bk-btn--primary' : 'bk-btn--ghost'}" data-wb-tool="${t.id}">${escapeHtml(t.label)}</button>`).join('')}
          </div>
          <div class="bk-row" style="gap:0.45rem;">
            ${PEN_COLORS.map((c, idx) => `<button type="button" data-wb-color="${idx}" title="${escapeHtml(c.name)}" style="width:20px;height:20px;border-radius:999px;background:${c.value};border:2px solid ${idx === activeColorIdx ? '#38bdf8' : 'rgba(255,255,255,0.4)'};cursor:pointer;"></button>`).join('')}
            <input type="range" id="wb-size" min="2" max="16" value="4" title="Ukuran pena" style="width:70px;" />
          </div>
          <div class="bk-row" style="gap:0.3rem;">
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="wb-add-sticky">${icon('stickyNote', 14)}<span>Sticky Note</span></button>
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="wb-undo" title="Undo">${icon('undo', 14)}</button>
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="wb-redo" title="Redo">${icon('redo', 14)}</button>
            <button type="button" class="bk-btn bk-btn--danger bk-btn--sm" id="wb-clear" title="Bersihkan Papan">${icon('trash', 14)}</button>
          </div>
        </div>

        <!-- Realistic Frame + Canvas + Sticky Overlay -->
        <div class="wb-frame ${boardTheme === 'whiteboard' || boardTheme === 'math_grid' || boardTheme === 'lined' ? 'wb-frame--whiteboard' : ''}" id="wb-frame">
          <div id="wb-canvas-wrap" style="position:relative;width:100%;height:420px;overflow:hidden;border-radius:0.55rem;">
            <canvas id="wb-canvas" style="width:100%;height:100%;display:block;touch-action:none;cursor:crosshair;"></canvas>
            <div id="wb-sticky-layer" style="position:absolute;inset:0;pointer-events:none;"></div>
          </div>
          <div class="wb-tray">
            <span class="wb-marker-prop" style="background:#0284c7;"></span>
            <span class="wb-marker-prop" style="background:#e11d48;"></span>
            <span class="wb-marker-prop" style="background:#0f172a;"></span>
          </div>
        </div>

        <!-- Export / Save Actions -->
        <div class="bk-between">
          <div class="bk-row" style="gap:0.5rem;">
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="wb-download-png">${icon('download', 14)}<span>Unduh PNG</span></button>
            <button type="button" class="bk-btn bk-btn--secondary bk-btn--sm" id="wb-save-note">${icon('bookOpen', 14)}<span>Simpan ke Catatan</span></button>
          </div>
          ${mode === 'community' && roomId ? `
            <button type="button" class="bk-btn bk-btn--primary bk-btn--sm" id="wb-post-room">${icon('send', 14)}<span>Kirim Ringkasan ke Grup</span></button>
          ` : ''}
        </div>
      </div>
    `,
    onMount: (root) => {
      const canvas = root.querySelector('#wb-canvas');
      const wrap = root.querySelector('#wb-canvas-wrap');
      const frame = root.querySelector('#wb-frame');
      const stickyLayer = root.querySelector('#wb-sticky-layer');

      const getActiveColor = () => {
        const isDark = boardTheme === 'greenboard' || boardTheme === 'blackboard';
        const c = PEN_COLORS[activeColorIdx];
        return isDark ? c.darkValue : c.value;
      };

      const paintSurface = (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        if (boardTheme === 'whiteboard') {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(1, '#f1f5f9');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        } else if (boardTheme === 'greenboard') {
          const g = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.7);
          g.addColorStop(0, '#1c4430');
          g.addColorStop(1, '#0e2418');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        } else if (boardTheme === 'blackboard') {
          const g = ctx.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, w * 0.7);
          g.addColorStop(0, '#182030');
          g.addColorStop(1, '#0a0e17');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        } else if (boardTheme === 'math_grid') {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, w, h);
          const step = 28;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.lineWidth = 1;
          for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
          for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        } else {
          ctx.fillStyle = '#fffdfa';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(96, 165, 250, 0.35)';
          ctx.lineWidth = 1;
          for (let y = 48; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
          ctx.beginPath(); ctx.moveTo(72, 0); ctx.lineTo(72, h); ctx.stroke();
        }
      };

      const drawAction = (ctx, act) => {
        ctx.save();
        ctx.strokeStyle = act.color;
        ctx.fillStyle = act.color;
        ctx.lineWidth = act.lineWidth;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (act.tool === 'highlighter') {
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = act.lineWidth * 2.4;
        } else if (act.tool === 'chalk') {
          ctx.globalAlpha = 0.85;
          ctx.setLineDash([1.5, 1.5]);
        } else if (act.tool === 'eraser') {
          ctx.strokeStyle = boardTheme === 'greenboard' ? '#153625' : boardTheme === 'blackboard' ? '#111726' : '#f8fafc';
          ctx.lineWidth = act.lineWidth * 3.5;
        }

        if (['marker', 'chalk', 'highlighter', 'eraser'].includes(act.tool)) {
          if (act.points.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(act.points[0].x, act.points[0].y);
            for (let i = 1; i < act.points.length; i++) ctx.lineTo(act.points[i].x, act.points[i].y);
            ctx.stroke();
          } else if (act.points.length === 1) {
            ctx.beginPath();
            ctx.arc(act.points[0].x, act.points[0].y, act.lineWidth / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (act.points.length >= 2) {
          const p1 = act.points[0];
          const p2 = act.points[act.points.length - 1];
          if (act.tool === 'line') {
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
          } else if (act.tool === 'arrow') {
            const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
            const hl = Math.max(12, act.lineWidth * 3.2);
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(p2.x, p2.y);
            ctx.lineTo(p2.x - hl * Math.cos(ang - Math.PI / 6), p2.y - hl * Math.sin(ang - Math.PI / 6));
            ctx.lineTo(p2.x - hl * Math.cos(ang + Math.PI / 6), p2.y - hl * Math.sin(ang + Math.PI / 6));
            ctx.closePath(); ctx.fill();
          } else if (act.tool === 'rect') {
            ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
          } else if (act.tool === 'circle') {
            ctx.beginPath();
            ctx.ellipse((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, Math.abs(p2.x - p1.x) / 2, Math.abs(p2.y - p1.y) / 2, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (act.tool === 'triangle') {
            ctx.beginPath();
            ctx.moveTo((p1.x + p2.x) / 2, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p1.x, p2.y);
            ctx.closePath();
            ctx.stroke();
          }
        }
        ctx.restore();
      };

      const redraw = (previewAction = null) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        paintSurface(ctx, canvas.width, canvas.height);
        for (const a of actions) drawAction(ctx, a);
        if (previewAction) drawAction(ctx, previewAction);
      };

      const resize = () => {
        const rect = wrap.getBoundingClientRect();
        canvas.width = Math.max(480, Math.floor(rect.width || 800));
        canvas.height = Math.max(360, Math.floor(rect.height || 420));
        redraw();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(wrap);

      const getCoords = (e) => {
        const rect = canvas.getBoundingClientRect();
        const ptSrc = e.touches?.[0] || e.changedTouches?.[0] || e;
        if (ptSrc.clientX === undefined || ptSrc.clientY === undefined || !rect.width) return lastPos;
        const pt = {
          x: (ptSrc.clientX - rect.left) * (canvas.width / rect.width),
          y: (ptSrc.clientY - rect.top) * (canvas.height / rect.height),
        };
        lastPos = pt;
        return pt;
      };

      const onDown = (e) => {
        e.preventDefault();
        const pt = getCoords(e);
        isDrawing = true;
        startPos = pt;
        currentStroke = [pt];
      };
      const onMove = (e) => {
        if (!isDrawing) return;
        e.preventDefault();
        const pt = getCoords(e);
        if (['marker', 'chalk', 'highlighter', 'eraser'].includes(tool)) {
          currentStroke.push(pt);
          redraw({ tool, color: getActiveColor(), lineWidth, points: currentStroke });
        } else {
          redraw({ tool, color: getActiveColor(), lineWidth, points: [startPos, pt] });
        }
      };
      const onUp = (e) => {
        if (!isDrawing) return;
        isDrawing = false;
        const pt = getCoords(e);
        const pts = ['marker', 'chalk', 'highlighter', 'eraser'].includes(tool)
          ? [...currentStroke, pt]
          : [startPos, pt];
        actions.push({ tool, color: getActiveColor(), lineWidth, points: pts });
        redoStack = [];
        currentStroke = [];
        redraw();
      };

      canvas.addEventListener('mousedown', onDown);
      canvas.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      canvas.addEventListener('touchstart', onDown, { passive: false });
      canvas.addEventListener('touchmove', onMove, { passive: false });
      canvas.addEventListener('touchend', onUp, { passive: false });

      const renderStickies = () => {
        stickyLayer.innerHTML = stickyNotes.map((s) => `
          <div data-sticky="${s.id}" style="pointer-events:auto;position:absolute;left:${s.x}px;top:${s.y}px;width:170px;background:#fef08a;color:#1e293b;padding:0.55rem;border-radius:0.5rem;box-shadow:0 8px 20px rgba(0,0,0,0.3);font-size:0.78rem;">
            <div class="bk-between" style="margin-bottom:0.25rem;">
              <strong style="font-size:0.68rem;">CATATAN</strong>
              <button type="button" data-del-sticky="${s.id}" style="border:0;background:transparent;cursor:pointer;color:#b91c1c;font-weight:700;">×</button>
            </div>
            <textarea data-edit-sticky="${s.id}" rows="3" style="width:100%;border:0;background:transparent;resize:none;outline:none;color:#0f172a;font-size:0.78rem;">${escapeHtml(s.text)}</textarea>
          </div>
        `).join('');

        stickyLayer.querySelectorAll('[data-del-sticky]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.getAttribute('data-del-sticky');
            stickyNotes = stickyNotes.filter((n) => n.id !== id);
            renderStickies();
          });
        });
        stickyLayer.querySelectorAll('[data-edit-sticky]').forEach((ta) => {
          ta.addEventListener('input', () => {
            const id = ta.getAttribute('data-edit-sticky');
            const target = stickyNotes.find((n) => n.id === id);
            if (target) target.text = ta.value;
          });
        });
      };

      root.querySelectorAll('[data-wb-board]').forEach((btn) => {
        btn.addEventListener('click', () => {
          boardTheme = btn.getAttribute('data-wb-board');
          root.querySelectorAll('[data-wb-board]').forEach((b) => {
            b.className = `bk-btn bk-btn--sm ${b.getAttribute('data-wb-board') === boardTheme ? 'bk-btn--primary' : 'bk-btn--secondary'}`;
          });
          frame.className = `wb-frame ${['whiteboard', 'math_grid', 'lined'].includes(boardTheme) ? 'wb-frame--whiteboard' : ''}`;
          redraw();
        });
      });

      root.querySelectorAll('[data-wb-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          tool = btn.getAttribute('data-wb-tool');
          root.querySelectorAll('[data-wb-tool]').forEach((b) => {
            b.className = `bk-btn bk-btn--sm ${b.getAttribute('data-wb-tool') === tool ? 'bk-btn--primary' : 'bk-btn--ghost'}`;
          });
        });
      });

      root.querySelectorAll('[data-wb-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeColorIdx = Number(btn.getAttribute('data-wb-color'));
          root.querySelectorAll('[data-wb-color]').forEach((b, i) => {
            b.style.borderColor = i === activeColorIdx ? '#38bdf8' : 'rgba(255,255,255,0.4)';
          });
        });
      });

      root.querySelector('#wb-size')?.addEventListener('input', (e) => {
        lineWidth = Number(e.target.value || 4);
      });

      root.querySelector('#wb-add-sticky')?.addEventListener('click', () => {
        stickyNotes.push({
          id: `st_${Date.now()}`,
          x: 24 + (stickyNotes.length * 26) % 240,
          y: 24 + (stickyNotes.length * 20) % 160,
          text: 'Catatan rumus / ide penting...',
        });
        renderStickies();
      });

      root.querySelector('#wb-undo')?.addEventListener('click', () => {
        if (!actions.length) return;
        redoStack.push(actions.pop());
        redraw();
      });

      root.querySelector('#wb-redo')?.addEventListener('click', () => {
        if (!redoStack.length) return;
        actions.push(redoStack.pop());
        redraw();
      });

      root.querySelector('#wb-clear')?.addEventListener('click', () => {
        actions = [];
        redoStack = [];
        stickyNotes = [];
        renderStickies();
        redraw();
      });

      root.querySelector('#wb-download-png')?.addEventListener('click', () => {
        const a = document.createElement('a');
        a.download = `papan-tulis-bkuy-${Date.now()}.png`;
        a.href = canvas.toDataURL('image/png');
        a.click();
        showToast('Gambar papan tulis berhasil diunduh!', 'success');
      });

      root.querySelector('#wb-save-note')?.addEventListener('click', async () => {
        const noteText = stickyNotes.map((s) => `• ${s.text}`).join('\n') || `Sketsa papan tulis (${actions.length} coretan) pada ${new Date().toLocaleString('id-ID')}.`;
        try {
          await saveNote({
            documentId: documentId || undefined,
            title: `Papan Tulis: ${documentTitle || roomName || 'Coretan Belajar'}`,
            content: noteText,
          });
          playLearningSound('xp', state.user?.soundEnabled !== false);
          showToast('Catatan papan tulis disimpan ke Koleksi Catatan!', 'success');
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal menyimpan catatan.', 'error');
        }
      });

      root.querySelector('#wb-post-room')?.addEventListener('click', async () => {
        if (!roomId) return;
        const summaryText = stickyNotes.length > 0
          ? `[Papan Tulis BelajarKuy]\n${stickyNotes.map((s) => `📌 ${s.text}`).join('\n')}`
          : `[Papan Tulis BelajarKuy] Membagikan sketsa diskusi (${actions.length} langkah coretan) di papan ${boardTheme}.`;
        try {
          const res = await api.post(`/api/community/rooms/${encodeURIComponent(roomId)}/messages`, {
            content: summaryText,
          });
          showToast('Ringkasan papan tulis dikirim ke ruang diskusi!', 'success');
          if (typeof onPosted === 'function') onPosted(res.message);
          closeModal();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Gagal mengirim ke grup.', 'error');
        }
      });
    },
  });
}
