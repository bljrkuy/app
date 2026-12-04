import express from 'express';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { APP_CONFIG } from './config/app-config.js';
import { getEnvConfig } from './api/config.js';
import { extractTokenFromRequest, resolveUserFromToken } from './api/auth.js';
import { createApiRouter } from './api/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const env = getEnvConfig();
const app = express();
app.use(express.json({ limit: '6mb' }));

// Mount Local Modular API
app.use('/api', createApiRouter());

// Multer / JSON Error Handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: 'Ukuran file melebihi batas 10 MB. Kompres atau pilih file yang lebih kecil.',
      });
      return;
    }
    res.status(400).json({ error: `Kesalahan unggah file: ${err.message}` });
    return;
  }
  if (err instanceof Error) {
    res.status(400).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
});

// Static Frontend (HTML5, CSS3, Vanilla JS Modules, Assets)
app.use('/css', express.static(path.join(__dirname, 'css')));
app.use('/js', express.static(path.join(__dirname, 'js')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/config', express.static(path.join(__dirname, 'config')));

app.use((req, res, next) => {
  if (req.method === 'GET' && /^\/(login|register|app)\/$/.test(req.path)) {
    res.redirect(301, req.path.slice(0, -1));
    return;
  }
  next();
});

app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/index.html', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/login', (_req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/login.html', (_req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/register', (_req, res) => res.sendFile(path.join(__dirname, 'register.html')));
app.get('/register.html', (_req, res) => res.sendFile(path.join(__dirname, 'register.html')));
app.get('/app', (_req, res) => res.sendFile(path.join(__dirname, 'app.html')));
app.get('/app.html', (_req, res) => res.sendFile(path.join(__dirname, 'app.html')));

const server = http.createServer(app);

// Real-time WebSocket server for Community Rooms (/ws/community)
const wss = new WebSocketServer({ server, path: '/ws/community' });
const wsClients = new Set();

function broadcastRoom(roomId, payload) {
  const data = JSON.stringify(payload);
  for (const client of wsClients) {
    if (client.roomId === roomId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(data);
    }
  }
}

function broadcastPresence(roomId) {
  const membersMap = new Map();
  for (const c of wsClients) {
    if (c.roomId === roomId) {
      membersMap.set(c.uid, c.name);
    }
  }
  broadcastRoom(roomId, {
    type: 'presence:update',
    roomId,
    onlineUsers: Array.from(membersMap.entries()).map(([uid, name]) => ({ uid, name })),
  });
}

wss.on('connection', async (ws, req) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const token = url.searchParams.get('token') || extractTokenFromRequest(req);
  const roomId = url.searchParams.get('roomId') || 'matematika';

  if (!token) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  const resolved = await resolveUserFromToken(token);
  if (!resolved) {
    ws.close(4001, 'Invalid token');
    return;
  }

  const clientRecord = {
    ws,
    uid: resolved.user.uid,
    name: resolved.user.displayName || resolved.user.username || 'Pelajar',
    roomId,
  };
  wsClients.add(clientRecord);
  broadcastPresence(roomId);

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'room:join' && typeof msg.roomId === 'string') {
        const prev = clientRecord.roomId;
        clientRecord.roomId = msg.roomId;
        broadcastPresence(prev);
        broadcastPresence(clientRecord.roomId);
        return;
      }
      if (msg.type === 'typing:start' || msg.type === 'typing:stop') {
        broadcastRoom(clientRecord.roomId, {
          type: msg.type,
          uid: clientRecord.uid,
          name: clientRecord.name,
          roomId: clientRecord.roomId,
        });
        return;
      }
      if (msg.type === 'message:created' && msg.message) {
        broadcastRoom(clientRecord.roomId, {
          type: 'message:created',
          roomId: clientRecord.roomId,
          message: msg.message,
        });
        return;
      }
      if (msg.type === 'message:reaction' && msg.messageId) {
        broadcastRoom(clientRecord.roomId, {
          type: 'message:reaction',
          roomId: clientRecord.roomId,
          messageId: msg.messageId,
          likesCount: msg.likesCount,
        });
        return;
      }
      if (msg.type === 'poll:updated' && msg.pollId) {
        broadcastRoom(clientRecord.roomId, {
          type: 'poll:updated',
          roomId: clientRecord.roomId,
          pollId: msg.pollId,
        });
      }
    } catch {
      // Ignore malformed socket frames
    }
  });

  ws.on('close', () => {
    const leftRoom = clientRecord.roomId;
    wsClients.delete(clientRecord);
    broadcastPresence(leftRoom);
  });
});

server.listen(env.port, '0.0.0.0', () => {
  console.log(`${APP_CONFIG.appName} (Vanilla) running at http://localhost:${env.port}`);
});
