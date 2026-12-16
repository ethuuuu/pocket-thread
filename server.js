// HTTP routes only; logic lives in lib/. Owner: Ethan.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBrain } = require('./lib/brain');
const { createStore, createNeonStore } = require('./lib/store');
const { createNebius } = require('./lib/nebius');
const linq = require('./lib/linq');

const publicDir = path.join(__dirname, 'public');
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function createApp({ env = process.env, now, store: suppliedStore } = {}) {
  const persistentStore = suppliedStore || (env.DATABASE_URL ? createNeonStore(env.DATABASE_URL) : createStore(env.DATA_FILE || path.join(__dirname, 'data', 'store.json')));
  const nebius = createNebius({ env });
  const brain = createBrain({ store: persistentStore, now, resolveIntent: nebius.resolve, nebiusEnabled: nebius.configured });
  const webBrain = createBrain({ store: createStore(null), now, resolveIntent: nebius.resolve, nebiusEnabled: nebius.configured }); // public web test never touches real records
  const turns = [];
  const inflight = new Set();
  const live = () => env.REAL_REPLIES_ENABLED === 'true' && Boolean(env.LINQ_API_TOKEN);
  const chatTag = id => crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 6);

  function addTurn(source, chatId, intent, replied) {
    turns.push({ at: new Date().toISOString(), source, chat: chatTag(chatId), intent, replied, text: '[redacted]' });
    if (turns.length > 50) turns.shift();
  }
  function background(promise) {
    const p = promise.catch(err => console.error(`[linq] ${err.message}`)).finally(() => inflight.delete(p));
    inflight.add(p);
  }
  function respond(res, status, data, type = 'application/json; charset=utf-8') {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
  }
  function readBody(req, limit = 64 * 1024) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0;
      req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too_large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8'))); // concat first: a split ₹ would break the signature
      req.on('error', reject);
    });
  }

  async function onWebhook(req, res) {
    const raw = await readBody(req);
    if (!linq.verifyWebhook(env.LINQ_WEBHOOK_SECRET, raw, req.headers)) return respond(res, 401, { error: 'invalid_signature' });
    const event = JSON.parse(raw);
    const msg = linq.parseInbound(event);
    const eventId = event.event_id || req.headers['webhook-id'];
    if (!msg || !eventId) return respond(res, 200, { ignored: true });

    // Before START, only START is processed: nothing is stored or replied for chats that haven't opted in.
    const isStart = /^start$/i.test(msg.text.trim());
    if (!(await brain.isStarted(msg.chatId)) && !isStart) {
      const fresh = await brain.markSeen(eventId);
      if (fresh) { background(linq.trackInbound({ sender: msg.sender, env })); addTurn('linq', msg.chatId, 'not_started', false); }
      return respond(res, 200, { accepted: true, duplicate: !fresh, replied: false });
    }
    const result = await brain.handle({ chatId: msg.chatId, eventId, text: msg.text });
    if (result.duplicate) return respond(res, 200, { accepted: true, duplicate: true, replied: false });

    const reply = live() && (result.wasStarted || result.started);
    addTurn('linq', msg.chatId, result.intent, reply);
    respond(res, 200, { accepted: true, duplicate: false, replied: reply }); // ack fast, then send
    if (reply) background(linq.sendText({ chatId: msg.chatId, sender: msg.sender, text: result.reply, idempotencyKey: `reply-${eventId}`, env }));
    background(linq.trackInbound({ sender: msg.sender, env }));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return respond(res, 200, { ok: true, service: 'pocket-thread', mode: live() ? 'live-replies' : 'simulation', linqConfigured: Boolean(env.LINQ_API_TOKEN), webhookConfigured: Boolean(env.LINQ_WEBHOOK_SECRET), trackingConfigured: Boolean(env.MS_INGEST_KEY && env.MS_INGEST_URL), nebiusConfigured: nebius.configured });
      }
      if (req.method === 'GET' && url.pathname === '/api/turns') return respond(res, 200, { turns: turns.slice(-5) });
      if (req.method === 'GET' && url.pathname === '/api/public-config') {
        const n = (env.LINQ_LINE_NUMBER || '').replace(/[^\d+]/g, '');
        return respond(res, 200, { startUrl: n ? `sms:${n}&body=START` : null });
      }
      if (req.method === 'GET' && url.pathname === '/api/demo/spending') {
        const id = url.searchParams.get('chatId') || '';
        if (!/^b-[a-z0-9]{1,16}$/.test(id)) return respond(res, 400, { error: 'bad_request' });
        return respond(res, 200, await webBrain.spendingTrend(`web:${id}`));
      }
      if (req.method === 'POST' && url.pathname === '/api/brain') {
        const body = JSON.parse(await readBody(req, 8 * 1024));
        const text = String(body.text || '').slice(0, 500);
        const chatId = `web:${/^[\w-]{1,40}$/.test(body.chatId) ? body.chatId : 'demo'}`;
        const r = await webBrain.handle({ chatId, text });
        addTurn('web', chatId, r.intent, true);
        return respond(res, 200, { reply: r.reply, intent: r.intent, simulation: true, ai: r.ai || null });
      }
      if (req.method === 'POST' && url.pathname === '/api/webhooks/linq') return await onWebhook(req, res);
      if (req.method === 'GET') {
        const file = path.resolve(publicDir, url.pathname === '/' ? 'index.html' : `.${decodeURIComponent(url.pathname)}`);
        if (!file.startsWith(publicDir + path.sep)) return respond(res, 404, { error: 'not_found' });
        try { return respond(res, 200, fs.readFileSync(file), mime[path.extname(file)] || 'application/octet-stream'); }
        catch { return respond(res, 404, { error: 'not_found' }); }
      }
      return respond(res, 404, { error: 'not_found' });
    } catch (err) {
      if (res.headersSent) return;
      if (err.message === 'too_large') return respond(res, 413, { error: 'bad_request' });
      if (err instanceof SyntaxError) return respond(res, 400, { error: 'bad_request' });
      return respond(res, 500, { error: 'internal_error' });
    }
  });

  return { server, drain: () => Promise.all([...inflight]) };
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const { server } = createApp();
  server.listen(port, () => console.log(`Pocket Thread on http://localhost:${port} (${process.env.REAL_REPLIES_ENABLED === 'true' ? 'live replies ON' : 'simulation'})`));
}

module.exports = { createApp };
