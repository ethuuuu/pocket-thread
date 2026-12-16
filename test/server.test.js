// Owner: Ethan. Linq webhook + public API tests. Linq and Merry Shipmas are mocked; nothing leaves this machine.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');
const linq = require('../lib/linq');

const SECRET = `whsec_${Buffer.from('test-secret-key-bytes-0123456789').toString('base64')}`;
const PHONE = '+15550001234'; // sample number

function sign(body, id = crypto.randomUUID(), ts = Math.floor(Date.now() / 1000)) {
  const key = Buffer.from(SECRET.slice(6), 'base64');
  const sig = crypto.createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': `v1,${sig}`, 'content-type': 'application/json' };
}
const inbound2026 = (text, eventId, chatId = 'chat-uuid-a') => JSON.stringify({
  api_version: 'v3', webhook_version: '2026-02-03', event_type: 'message.received', event_id: eventId,
  data: { chat: { id: chatId, is_group: false }, direction: 'inbound', sender_handle: { handle: PHONE, is_me: false }, parts: [{ type: 'text', value: text }] },
});
const inbound2025 = (text, eventId, chatId = 'chat-uuid-b') => JSON.stringify({
  api_version: 'v3', webhook_version: '2025-01-01', event_type: 'message.received', event_id: eventId,
  data: { chat_id: chatId, from: PHONE, is_from_me: false, is_group: false, message: { parts: [{ type: 'text', value: text }] } },
});

async function boot(envOverrides = {}, { trackingFails = false, store } = {}) {
  const env = {
    LINQ_WEBHOOK_SECRET: SECRET, LINQ_API_TOKEN: 'test-token', REAL_REPLIES_ENABLED: 'true',
    MS_INGEST_KEY: 'ms-test-key', MS_INGEST_URL: 'https://ingest.invalid/track',
    DATA_FILE: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')), 'store.json'), ...envOverrides,
  };
  const sent = [], tracked = [], logs = [], nebiusCalls = [];
  const realFetch = globalThis.fetch, realErr = console.error, realLog = console.log;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('http://127.0.0.1')) return realFetch(url, init);
    if (String(url).includes('ingest.invalid')) { tracked.push(init.body); if (trackingFails) throw new Error('network down'); return new Response('{}'); }
    if (String(url).includes('api.tokenfactory.nebius.com')) {
      nebiusCalls.push(JSON.parse(init.body));
      return new Response(JSON.stringify({
        model: 'mock-open-model',
        choices: [{ message: { content: '{"command":"how much on lunch?"}' } }],
        usage: { completion_tokens: 12 },
      }));
    }
    sent.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    return new Response('{}', { status: 200 });
  };
  console.error = (...a) => logs.push(a.join(' '));
  console.log = (...a) => logs.push(a.join(' '));
  const app = createApp({ env, store });
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (body, headers = sign(body)) => {
    const res = await realFetch(`${base}/api/webhooks/linq`, { method: 'POST', headers, body });
    await app.drain();
    return { status: res.status, json: await res.json() };
  };
  const close = () => { globalThis.fetch = realFetch; console.error = realErr; console.log = realLog; app.server.close(); };
  return { base, post, sent, tracked, logs, nebiusCalls, close, realFetch };
}

test('verified iMessage conversation: START, log, follow-up, all replied through mocked Linq', async t => {
  const s = await boot(); t.after(s.close);
  assert.deepEqual((await s.post(inbound2026('START', 'e1'))).json, { accepted: true, duplicate: false, replied: true });
  await s.post(inbound2026('coffee 240', 'e2'));
  await s.post(inbound2026('paid 500', 'e3'));
  await s.post(inbound2026('fuel', 'e4'));
  await s.post(inbound2026('how much on coffee?', 'e5'));
  const replies = s.sent.map(m => m.body.message.parts[0].value);
  assert.equal(replies.length, 5);
  assert.match(replies[0], /You're in/);
  assert.match(replies[1], /Logged ₹240 for coffee/);
  assert.match(replies[2], /₹500 for what/);
  assert.match(replies[3], /Logged ₹500 for fuel/);
  assert.match(replies[4], /coffee: ₹240 this month/);
  assert.equal(s.sent[0].url, 'https://api.linqapp.com/api/partner/v3/messages');
  assert.deepEqual(s.sent[0].body.to, [PHONE]);
  assert.equal(s.sent[0].headers.authorization, 'Bearer test-token');
  assert.equal(s.sent[1].body.message.idempotency_key, 'reply-e2');
});

test('older 2025-01-01 payload shape works too', async t => {
  const s = await boot(); t.after(s.close);
  await s.post(inbound2025('START', 'old-1'));
  await s.post(inbound2025('chai 20', 'old-2'));
  assert.match(s.sent[1].body.message.parts[0].value, /Logged ₹20 for chai/);
  assert.deepEqual(s.sent[1].body.to, [PHONE]);
});

test('duplicate webhook delivery replies and tracks only once', async t => {
  const s = await boot(); t.after(s.close);
  await s.post(inbound2026('START', 'd1'));
  const body = inbound2026('taxi 300', 'd2');
  const first = await s.post(body);
  const second = await s.post(body, sign(body)); // Linq retry: same event_id, new signature
  assert.equal(first.json.duplicate, false);
  assert.equal(second.json.duplicate, true);
  assert.equal(s.sent.length, 2);
  assert.equal(s.tracked.length, 2);
});

test('separate iMessage chats are isolated', async t => {
  const s = await boot(); t.after(s.close);
  await s.post(inbound2026('START', 'a1', 'chat-A'));
  await s.post(inbound2026('START', 'b1', 'chat-B'));
  await s.post(inbound2026('rent 20000', 'a2', 'chat-A'));
  await s.post(inbound2026('how much on rent?', 'b2', 'chat-B'));
  assert.match(s.sent.at(-1).body.message.parts[0].value, /no rent expenses/);
  assert.deepEqual(s.sent.at(-1).body.to, [PHONE]);
});

test('demo uses Nebius only for unclear text and returns live model telemetry', async t => {
  const s = await boot({ NEBIUS_API_KEY: 'test-key', NEBIUS_BASE_URL: 'https://api.tokenfactory.nebius.com/v1', NEBIUS_MODEL_ID: 'configured-open-model' });
  t.after(s.close);
  const start = await s.realFetch(`${s.base}/api/brain`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'START' }),
  });
  assert.match((await start.json()).reply, /Nebius Token Factory/);
  const chatId = 'b-chart123';
  const log = await s.realFetch(`${s.base}/api/brain`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chatId, text: 'coffee 240' }),
  });
  assert.match((await log.json()).reply, /Logged ₹240 for coffee/);
  assert.equal(s.nebiusCalls.length, 0);

  const question = await s.realFetch(`${s.base}/api/brain`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chatId, text: 'Could you check the lunch total for me?' }),
  });
  const answer = await question.json();
  assert.equal(answer.intent, 'total');
  assert.equal(answer.ai.model, 'mock-open-model');
  assert.ok(answer.ai.latencyMs >= 0);
  assert.equal(s.nebiusCalls.length, 1);

  const graph = await s.realFetch(`${s.base}/api/demo/spending?chatId=${chatId}`);
  const trend = await graph.json();
  assert.equal(trend.totals.length, 7);
  assert.equal(trend.totals.reduce((sum, amount) => sum + amount, 0), 240);
  assert.deepEqual(trend.totals.slice(0, 6), [0, 0, 0, 0, 0, 0]);
});

test('bad, stale, and unsigned webhooks are rejected and nothing is sent', async t => {
  const s = await boot(); t.after(s.close);
  const body = inbound2026('START', 'x1');
  const tampered = sign(body); tampered['webhook-signature'] = 'v1,AAAA';
  assert.equal((await s.post(body, tampered)).status, 401);
  assert.equal((await s.post(body, sign(body, 'x1', Math.floor(Date.now() / 1000) - 600))).status, 401);
  assert.equal((await s.post(body, { 'content-type': 'application/json' })).status, 401);
  assert.equal((await s.post(body.replace('START', 'START!'), sign(body))).status, 401);
  assert.equal(s.sent.length, 0);
  assert.equal(s.tracked.length, 0);
});

test('storage failures return 500 so Linq can retry without exposing details', async t => {
  const store = {
    async has() { throw new Error('database unavailable with private details'); },
  };
  const s = await boot({}, { store }); t.after(s.close);
  const response = await s.post(inbound2026('coffee 240', 'db-failure'));
  assert.equal(response.status, 500);
  assert.deepEqual(response.json, { error: 'internal_error' });
  assert.equal(s.sent.length, 0);
  assert.ok(!JSON.stringify(response).includes('private details'));
});

test('replies stay off until START, and until the owner enables them', async t => {
  const s = await boot(); t.after(s.close);
  assert.equal((await s.post(inbound2026('coffee 240', 'n1'))).json.replied, false);
  await s.post(inbound2026('START', 'n2'));
  await s.post(inbound2026('how much on coffee?', 'n3'));
  assert.match(s.sent.at(-1).body.message.parts[0].value, /no coffee expenses/); // pre-START text was not stored
  await s.post(inbound2026('STOP', 'n4'));
  assert.match(s.sent.at(-1).body.message.parts[0].value, /Paused/);
  assert.equal((await s.post(inbound2026('coffee 240', 'n5'))).json.replied, false);
  assert.equal(s.sent.length, 3);

  const off = await boot({ REAL_REPLIES_ENABLED: 'false' }); t.after(off.close);
  assert.equal((await off.post(inbound2026('START', 'o1'))).json.replied, false);
  assert.equal(off.sent.length, 0);
});

test('own outbound echoes and group chats are ignored', async t => {
  const s = await boot(); t.after(s.close);
  const echo = JSON.parse(inbound2026('START', 'g1')); echo.data.sender_handle.is_me = true;
  const group = JSON.parse(inbound2026('START', 'g2')); group.data.chat.is_group = true;
  assert.equal((await s.post(JSON.stringify(echo))).json.ignored, true);
  assert.equal((await s.post(JSON.stringify(group))).json.ignored, true);
  assert.equal(s.sent.length, 0);
});

test('tracking sends only a hashed sender on channel linq, and its failure never blocks a reply', async t => {
  const s = await boot({}, { trackingFails: true }); t.after(s.close);
  await s.post(inbound2026('START', 't1'));
  await s.post(inbound2026('coffee 240', 't2'));
  assert.equal(s.sent.length, 2);
  const payload = JSON.parse(s.tracked[0]);
  assert.deepEqual(Object.keys(payload).sort(), ['channel', 'sender_id']);
  assert.equal(payload.channel, 'linq');
  assert.match(payload.sender_id, /^[0-9a-f]{64}$/);
  for (const raw of s.tracked) assert.ok(!raw.includes('5550001234') && !raw.includes('coffee'));
});

test('a Linq send failure is logged without phone numbers or message text', async t => {
  const s = await boot({ LINQ_API_BASE_URL: 'https://linq.invalid' }); t.after(s.close);
  globalThis.fetch = async (url, init) => String(url).startsWith('http://127.0.0.1') ? s.realFetch(url, init) : new Response('nope', { status: 503 });
  assert.equal((await s.post(inbound2026('START', 'f1'))).status, 200);
  assert.ok(s.logs.some(l => l.includes('linq_send_503')));
  for (const l of s.logs) assert.ok(!l.includes('5550001234') && !l.includes('START') && !l.includes('chat-uuid'));
});

test('Linq send retries a timeout with the same idempotency key', async () => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(init.body) });
    if (requests.length === 1) throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
    return new Response('{}', { status: 200 });
  };
  try {
  await linq.sendText({ chatId: 'chat-test', sender: PHONE, text: 'reply', idempotencyKey: 'reply-event', env: { LINQ_API_TOKEN: 'test-token' } });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, requests[1].url);
  assert.equal(requests[0].body.message.idempotency_key, 'reply-event');
  assert.equal(requests[1].body.message.idempotency_key, 'reply-event');
  assert.deepEqual(requests[1].body.to, [PHONE]);
});

test('companion API: health, five redacted turns, web brain test, START link', async t => {
  const s = await boot({ LINQ_LINE_NUMBER: '+1 (555) 000-9999' }); t.after(s.close);
  for (const [i, text] of ['START', 'coffee 240', 'paid 500', 'fuel', 'summary', 'how much on coffee?'].entries()) await s.post(inbound2026(text, `h${i}`));
  const health = await (await s.realFetch(`${s.base}/api/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.mode, 'live-replies');
  const { turns } = await (await s.realFetch(`${s.base}/api/turns`)).json();
  assert.equal(turns.length, 5);
  const raw = JSON.stringify(turns);
  assert.ok(!/5550001234|coffee|fuel|240|chat-uuid/.test(raw), raw);
  assert.ok(turns.every(x => x.text === '[redacted]' && /^[0-9a-f]{6}$/.test(x.chat)));

  const web = await (await s.realFetch(`${s.base}/api/brain`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chatId: 'chat-uuid-a', text: 'how much on coffee?' }) })).json();
  assert.equal(web.simulation, true);
  assert.match(web.reply, /no coffee expenses/); // web test can't read the real iMessage chat with the same id
  assert.equal(s.sent.length, 6); // web test never sends through Linq

  const cfg = await (await s.realFetch(`${s.base}/api/public-config`)).json();
  assert.equal(cfg.startUrl, 'sms:+15550009999&body=START');
  assert.equal((await s.realFetch(`${s.base}/`)).status, 200);
  assert.equal((await s.realFetch(`${s.base}/..%2Fserver.js`)).status, 404);
});
