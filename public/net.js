// Onlayn o'yin: WebSocket orqali xona (server/server.js bilan ishlaydi)
export class Net {
  constructor(url) { this.url = url; this.ws = null; this.h = {}; this.id = null; this.slot = 0; this.host = false; this.code = null; this.peers = new Map(); }
  on(t, fn) { this.h[t] = fn; return this; }
  emit(t, m) { this.h[t]?.(m); }
  connect() {
    return new Promise((res, rej) => {
      let ok = false;
      try { this.ws = new WebSocket(this.url); } catch (e) { rej(e); return; }
      const to = setTimeout(() => { if (!ok) { try { this.ws.close(); } catch (e) {} rej(new Error('timeout')); } }, 9000);
      this.ws.onopen = () => { ok = true; clearTimeout(to); this.ping = setInterval(() => this.send({ t: 'ping' }), 20000); res(); };
      this.ws.onerror = () => { if (!ok) { clearTimeout(to); rej(new Error('ulanmadi')); } };
      this.ws.onclose = () => { clearInterval(this.ping); this.emit('close'); };
      this.ws.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        if (m.t === 'room') { this.id = m.id; this.slot = m.slot; this.host = m.host; this.code = m.code; this.peers = new Map((m.peers || []).map((p) => [p.id, p])); }
        if (m.t === 'peer') this.peers.set(m.id, m);
        if (m.t === 'left') this.peers.delete(m.id);
        if (m.t === 'host') this.host = m.id === this.id;
        this.emit(m.t, m);
      };
    });
  }
  send(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() { try { this.ws?.close(); } catch (e) {} this.ws = null; }
}
