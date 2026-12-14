// Per-chat records plus seen webhook IDs, saved as one JSON file. Owner: Ethan.
const fs = require('node:fs');
const path = require('node:path');

const SEEN_TTL_MS = 24 * 60 * 60 * 1000; // Linq retries for up to 1 hour; keep a day of IDs.

// shortcut: one JSON file, single process; move to a database before running more than one server instance.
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
    // Returns false if this event ID was already processed. Synchronous, so two racing deliveries can't both pass.
    markSeen(eventId, now) {
      const t = new Date(now).getTime();
      if (data.seen[eventId]) return false;
      for (const [id, at] of Object.entries(data.seen)) if (t - at > SEEN_TTL_MS) delete data.seen[id];
      data.seen[eventId] = t;
      return true;
    },
    save() {
      if (!file) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
      fs.renameSync(tmp, file); // atomic replace: a crash mid-write never leaves a half file
    },
  };
}

module.exports = { createStore };
