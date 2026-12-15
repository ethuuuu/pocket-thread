// Linq iMessage I/O: verify webhooks, read inbound messages, send replies, usage tracking.
// Owner: Ethan. Spec: https://docs.linqapp.com/channel/imessage/guides/webhooks/index.md (Standard Webhooks).
const crypto = require('node:crypto');

const TOLERANCE_S = 300;
const SEND_TIMEOUT_MS = 5_000;

function verifyWebhook(secret, rawBody, headers, nowS = Date.now() / 1000) {
  const id = headers['webhook-id'], ts = headers['webhook-timestamp'], sig = headers['webhook-signature'];
  if (!secret || !id || !ts || !sig || !(Math.abs(nowS - Number(ts)) <= TOLERANCE_S)) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const expected = crypto.createHmac('sha256', key).update(`${id}.${ts}.${rawBody}`).digest();
  return String(sig).split(' ').some(s => {
    if (!s.startsWith('v1,')) return false;
    const actual = Buffer.from(s.slice(3), 'base64');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  });
}

// Accepts both webhook_version 2026-02-03 (data.chat / data.parts) and 2025-01-01 (data.chat_id / data.message.parts).
function parseInbound(event) {
  if (event?.event_type !== 'message.received') return null;
  const d = event.data || {};
  const chatId = d.chat?.id ?? d.chat_id;
  const sender = d.sender_handle?.handle ?? d.from_handle?.handle ?? d.from;
  const isMe = d.sender_handle?.is_me ?? d.is_from_me ?? d.from_handle?.is_me;
  const isGroup = d.chat?.is_group ?? d.is_group;
  const parts = d.parts ?? d.message?.parts ?? [];
  const text = parts.filter(p => p.type === 'text').map(p => p.value).join(' ').trim();
  // Group chats are skipped: a personal money log must not be read out to other people.
  if (!chatId || !sender || isMe || isGroup || !text) return null;
  return { chatId, sender, text };
}

async function sendText({ chatId, sender, text, idempotencyKey, env = process.env }) {
  const base = env.LINQ_API_BASE_URL || 'https://api.linqapp.com/api/partner/v3';
  // Linq's message resource returns 202 after queueing and reuses the active chat
  // for this recipient. This avoids waiting for the chat-specific send operation.
  const url = sender ? `${base}/messages` : `${base}/chats/${encodeURIComponent(chatId)}/messages`;
  const message = { parts: [{ type: 'text', value: text }], idempotency_key: idempotencyKey };
  const init = {
    method: 'POST',
    headers: { authorization: `Bearer ${env.LINQ_API_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(sender ? { to: [sender], message } : { message }),
  };
  const attempts = 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    } catch (error) {
      const failure = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'linq_send_timeout' : 'linq_send_network';
      console.error(`[linq] send_retry reason=${failure}`);
      if (attempt === attempts - 1) throw new Error(failure);
      await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
      continue;
    }
    if (res.ok) {
      console.log(`[linq] send_accepted status=${res.status}`);
      return;
    }
    console.error(`[linq] send_retry status=${res.status}`);
    if ([408, 429].includes(res.status) || res.status >= 500) {
      if (attempt < attempts - 1) {
        await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
    }
    throw new Error(`linq_send_${res.status}`); // status only: never the body, chat or text
  }
}

// Merry Shipmas usage counter. Sends only a keyed hash of the sender, never a phone number or text.
// shortcut: placeholder for the snippet from Merry Shipmas → My Project → Connect your app; swap its URL/body in when available.
async function trackInbound({ sender, env = process.env }) {
  if (!env.MS_INGEST_KEY || !env.MS_INGEST_URL) return false;
  const sender_id = crypto.createHmac('sha256', env.MS_INGEST_KEY).update(sender).digest('hex');
  try {
    const res = await fetch(env.MS_INGEST_URL, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.MS_INGEST_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ sender_id, channel: 'linq' }),
      signal: AbortSignal.timeout(3_000),
    });
    return res.ok;
  } catch { return false; } // tracking is best effort and never blocks a reply
}

module.exports = { verifyWebhook, parseInbound, sendText, trackInbound };
