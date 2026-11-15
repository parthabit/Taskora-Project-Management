import assert from 'node:assert/strict';

export class Client {
  constructor(base) { this.base = base; this.cookie = ''; this.csrf = ''; }
  async req(method, path, body, { csrf = true } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    if (csrf && this.csrf) headers['X-CSRF-Token'] = this.csrf;
    const res = await fetch(this.base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0].endsWith('=') ? '' : set.split(';')[0];
    const json = await res.json().catch(() => ({}));
    if (json?.data?.csrfToken) this.csrf = json.data.csrfToken;
    return { status: res.status, body: json };
  }
  get(p) { return this.req('GET', p); }
  post(p, b, o) { return this.req('POST', p, b, o); }
  patch(p, b, o) { return this.req('PATCH', p, b, o); }
  del(p, o) { return this.req('DELETE', p, undefined, o); }

  /** Opens the Server-Sent Events stream like a browser's EventSource would. */
  async openStream() {
    const controller = new AbortController();
    const res = await fetch(this.base + '/api/events', { headers: { Cookie: this.cookie }, signal: controller.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/event-stream/);
    const events = [];
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    (async () => {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const m = /event: (.+)\ndata: (.+)/.exec(chunk);
          if (m) events.push({ type: m[1], data: JSON.parse(m[2]) });
        }
      }
    })().catch(() => {});
    const stream = {
      events,
      close: () => controller.abort(),
      async waitFor(pred, ms = 3000) {
        const start = Date.now();
        for (;;) {
          const hit = events.find(pred);
          if (hit) return hit;
          if (Date.now() - start > ms) throw new Error(`Timed out waiting for event. Received: ${events.map((e) => e.type).join(', ')}`);
          await new Promise((r) => setTimeout(r, 25));
        }
      },
    };
    await stream.waitFor((e) => e.type === 'ready');
    return stream;
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
