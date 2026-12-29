// Bambuk trassa onlayn serveri: o'yin fayllarini beradi va xonalar orqali o'yinchilar holatini uzatadi.
// Ishga tushirish: npm install && npm start   (PORT muhit o'zgaruvchisi bo'lmasa 3000)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.css': 'text/css' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  if (url === '/config.js') { res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Cache-Control': 'no-store' }); res.end('window.BAMBUK_ONLINE = true;'); return; }
  if (url === '/') url = '/index.html';
  const file = path.normalize(path.join(ROOT, url));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Topilmadi'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const rooms = new Map(); // kod -> { players: Map(id -> {ws, slot}), host }
let nextId = 1;
const MAX = 4;
function newCode() { let c; do { c = String(1000 + Math.floor(Math.random() * 9000)); } while (rooms.has(c)); return c; }
function peersOf(room, except) { return [...room.players.entries()].filter(([id]) => id !== except).map(([id, p]) => ({ id, slot: p.slot })); }
function bcast(room, msg, except) { const s = JSON.stringify(msg); for (const [id, p] of room.players) if (id !== except && p.ws.readyState === 1) p.ws.send(s); }

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 }); // istalgan yo'l: /ws, /live
wss.on('connection', (ws) => {
  console.log('ulanish');
  const id = nextId++;
  let room = null, code = null;
  const send = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  function join(c) {
    room = rooms.get(c); code = c;
    const used = new Set([...room.players.values()].map((p) => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    room.players.set(id, { ws, slot });
    send({ t: 'room', code, id, slot, host: room.host === id, peers: peersOf(room, id), started: room.started });
    bcast(room, { t: 'peer', id, slot }, id);
  }
  function leave() {
    if (!room) return;
    room.players.delete(id); bcast(room, { t: 'left', id });
    if (room.players.size === 0) rooms.delete(code);
    else if (room.host === id) { room.host = [...room.players.entries()].sort((a, b) => a[1].slot - b[1].slot)[0][0]; bcast(room, { t: 'host', id: room.host }); }
    room = null; code = null;
  }
  ws.on('message', (buf) => {
    let m; try { m = JSON.parse(buf); } catch (e) { return; }
    if (m.t === 'ping') return;
    if (m.t === 'create') { leave(); const c = newCode(); rooms.set(c, { players: new Map(), host: id, started: false }); join(c); return; }
    if (m.t === 'join') {
      leave(); const c = String(m.code || '').trim();
      const r = rooms.get(c);
      if (!r) { send({ t: 'err', msg: 'Bunday xona topilmadi' }); return; }
      if (r.players.size >= MAX) { send({ t: 'err', msg: 'Xona to\'la (4 kishi)' }); return; }
      join(c); return;
    }
    if (!room) return;
    if (m.t === 'start') { if (room.host !== id) return; room.started = true; bcast(room, { t: 'start', rivals: m.rivals | 0, seed: m.seed | 0 }); return; }
    if (m.t === 'st' || m.t === 'fin' || m.t === 'rv') { m.id = id; bcast(room, m, id); }
  });
  ws.on('close', leave);
});

server.on('upgrade', (req) => console.log('upgrade', req.url, req.headers['sec-websocket-version'], req.headers['sec-websocket-extensions'] || '', req.headers.connection, req.headers.upgrade));
wss.on('wsClientError', (e) => console.log('wsClientError', e.message));
server.listen(PORT, () => console.log('Bambuk trassa serveri: ' + PORT));
