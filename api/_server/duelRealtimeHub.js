import { WebSocketServer } from 'ws';

/**
 * Lightweight, non-authoritative WebSocket notification hub for CONAN DUEL.
 * State mutations and scoring ALWAYS happen over authenticated REST endpoints;
 * this hub simply broadcasts safe room updates (joined / progress / completed)
 * so connected opponents see instant live updates when WebSockets are supported.
 * Falls back cleanly to REST polling when running in serverless environments.
 */
class DuelRealtimeHub {
  constructor() {
    /** @type {Map<string, Set<import('ws').WebSocket>>} */
    this.rooms = new Map();
    this.wss = null;
  }

  attach(httpServer) {
    if (this.wss || !httpServer) return;
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

    httpServer.on('upgrade', (req, socket, head) => {
      try {
        const url = new URL(req.url || '/', 'http://localhost');
        if (url.pathname !== '/ws/duel') return;
        const duelId = (url.searchParams.get('duelId') || '').trim();
        if (!/^duel_[A-Za-z0-9_-]{6,20}$/.test(duelId)) {
          socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
          socket.destroy();
          return;
        }
        this.wss.handleUpgrade(req, socket, head, (ws) => {
          this.registerSocket(duelId, ws);
        });
      } catch {
        socket.destroy();
      }
    });
  }

  registerSocket(duelId, ws) {
    if (!this.rooms.has(duelId)) {
      this.rooms.set(duelId, new Set());
    }
    const set = this.rooms.get(duelId);
    set.add(ws);
    ws.isAlive = true;

    ws.send(JSON.stringify({ type: 'connected', duelId, ts: Date.now() }));

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    // Clients are strictly read-only listeners on this socket; ignore gameplay mutations
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw || '{}'));
        if (msg?.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // ignore malformed frames
      }
    });

    const cleanup = () => {
      const current = this.rooms.get(duelId);
      if (current) {
        current.delete(ws);
        if (current.size === 0) this.rooms.delete(duelId);
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  }

  broadcast(duelId, eventType, payload = {}) {
    const set = this.rooms.get(duelId);
    if (!set || set.size === 0) return;
    const message = JSON.stringify({
      type: eventType,
      duelId,
      payload,
      ts: Date.now(),
    });
    for (const ws of set) {
      if (ws.readyState === 1 /* OPEN */) {
        try {
          ws.send(message);
        } catch {
          // ignore closed socket error
        }
      }
    }
  }
}

export const globalDuelRealtimeHub = new DuelRealtimeHub();
