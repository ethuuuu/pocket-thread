// Per-chat records plus seen webhook IDs. JSON files support local use; Neon backs serverless deployments.
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const SEEN_TTL_MS = 24 * 60 * 60 * 1000; // Linq retries for up to 1 hour; keep a day of IDs.

// Local JSON store for development and tests.
function createStore(file) {
  let data = { chats: {}, seen: {} };
  if (file && fs.existsSync(file)) {
    // A corrupt file throws here on purpose: starting empty would overwrite real records on the next save.
    data = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return {
    chat(id) {
      return (data.chats[id] ??= { started: false, expenses: [], recurring: [], pending: null });
    },
    has(id) { return Boolean(data.chats[id]); },
    isStarted(id) { return Boolean(data.chats[id]?.started); },
    // Returns false if this event ID was already processed. Synchronous, so two racing deliveries can't both pass.
    markSeen(eventId, now) {
      const t = new Date(now).getTime();
      if (data.seen[eventId]) return false;
      for (const [id, at] of Object.entries(data.seen)) if (t - at > SEEN_TTL_MS) delete data.seen[id];
      data.seen[eventId] = t;
      return true;
    },
    save(id, record) {
      if (id && record) data.chats[id] = record;
      if (!file) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
      fs.renameSync(tmp, file); // atomic replace: a crash mid-write never leaves a half file
    },
  };
}

function createNeonStore(connectionString) {
  const pool = new Pool({ connectionString, ssl: { rejectUnauthorized: true }, max: 3 });
  return {
    async chat(id) {
      const r = await pool.query('SELECT record FROM chat_records WHERE chat_id = $1', [id]);
      return r.rows[0]?.record ?? { started: false, expenses: [], recurring: [], pending: null };
    },
    async markSeen(eventId) {
      await pool.query("DELETE FROM seen_events WHERE seen_at < now() - interval '24 hours'");
      const r = await pool.query('INSERT INTO seen_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING event_id', [eventId]);
      return r.rowCount === 1;
    },
    async has(id) { const r = await pool.query('SELECT 1 FROM chat_records WHERE chat_id = $1', [id]); return r.rowCount > 0; },
    async isStarted(id) {
      const r = await pool.query("SELECT COALESCE((record->>'started')::boolean, false) AS started FROM chat_records WHERE chat_id = $1", [id]);
      return Boolean(r.rows[0]?.started);
    },
    async save(id, record) { await pool.query('INSERT INTO chat_records (chat_id, record, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (chat_id) DO UPDATE SET record = EXCLUDED.record, updated_at = now()', [id, JSON.stringify(record)]); },
    async runEvent(chatId, eventId, process) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const seen = await client.query(`WITH expired AS (
          DELETE FROM seen_events WHERE seen_at < now() - interval '24 hours'
        ), inserted AS (
          INSERT INTO seen_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING event_id
        ) SELECT EXISTS (SELECT 1 FROM inserted) AS fresh`, [eventId]);
        if (!seen.rows[0].fresh) {
          await client.query('COMMIT');
          return { duplicate: true, reply: '', intent: 'duplicate' };
        }
        const row = await client.query(`INSERT INTO chat_records (chat_id, record)
          VALUES ($1, '{"started":false,"expenses":[],"recurring":[],"pending":null}'::jsonb)
          ON CONFLICT (chat_id) DO UPDATE SET chat_id = EXCLUDED.chat_id
          RETURNING record`, [chatId]);
        const record = row.rows[0].record;
        const result = await process(record);
        await client.query('UPDATE chat_records SET record = $2::jsonb, updated_at = now() WHERE chat_id = $1', [chatId, JSON.stringify(record)]);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    async close() { await pool.end(); },
  };
}

module.exports = { createStore, createNeonStore };
