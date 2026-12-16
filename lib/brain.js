// Conversation logic: one inbound text in, one reply out. Owner: Ethan.
const { parse } = require('./parse');
const { itemKey, inr, itemStats, recurringTotals, summary, monthKey } = require('./insights');

const PENDING_MS = 10 * 60 * 1000;
const HELP = [
  'Log a spend: "coffee 240" or "spent ₹1,200 on groceries"',
  'Repeat a usual buy: "coffee again"',
  'Recurring: "salary 85000 monthly", "EMI 15000 monthly on 5th", "FD 5000 monthly"',
  'Ask: "how much on coffee?", "usual price of coffee", "summary"',
  'Fix: "undo" · Pause: "STOP"',
].join('\n');

function createBrain({ store, now = () => new Date(), resolveIntent, nebiusEnabled = false } = {}) {
  const allowedAiIntents = new Set(['expense', 'recurring', 'income_once', 'cancel', 'total', 'price', 'repeat', 'summary']);
  function explicitAmount(text, amount) {
    const values = [...String(text).toLowerCase().matchAll(/\b(\d+(?:,\d{3})*(?:\.\d{1,2})?)\s*(k)?\b/g)]
      .map(m => Number(m[1].replaceAll(',', '')) * (m[2] ? 1000 : 1));
    return values.some(value => value === amount);
  }
  function logExpense(chat, amount, item, at) {
    const before = itemStats(chat, item, at);
    chat.expenses.push({ amount, item, at: at.toISOString() });
    const after = itemStats(chat, item, at);
    let note = '';
    if (before.count >= 2) {
      const diff = (amount - before.usual) / before.usual;
      note = Math.abs(diff) >= 0.2
        ? ` That's ${Math.round(Math.abs(diff) * 100)}% ${diff > 0 ? 'above' : 'below'} your usual ${inr(before.usual)}.`
        : ` Usual is ${inr(before.usual)}.`;
    }
    return `Logged ${inr(amount)} for ${item}.${note} This month: ${inr(after.monthTotal)} on ${item} (${after.monthCount}×).`;
  }

  function respond(chat, p, at) {
    const pending = chat.pending && at - new Date(chat.pending.at) < PENDING_MS ? chat.pending : null;
    chat.pending = null;
    if (pending && p.type === 'words') return logExpense(chat, pending.amount, p.item, at);

    switch (p.type) {
      case 'start':
        chat.started = true;
        return `You're in. I keep a private money log for this chat from what you text me.${nebiusEnabled ? ' Messages the built-in parser cannot read may be sent to Nebius Token Factory for interpretation.' : ''}\n${HELP}`;
      case 'stop':
        chat.started = false;
        return 'Paused. I won\'t reply until you text START. Your records are kept.';
      case 'help': return HELP;
      case 'undo': {
        const last = chat.expenses.pop();
        return last ? `Removed ${inr(last.amount)} for ${last.item}.` : 'Nothing to undo yet.';
      }
      case 'expense': return logExpense(chat, p.amount, p.item, at);
      case 'amount_only':
        chat.pending = { amount: p.amount, at: at.toISOString() };
        return `${inr(p.amount)} for what? Reply with the item, like "fuel".`;
      case 'bad_amount':
        return `I didn't log ${inr(p.amount)}. Amounts must be above ₹0 and under ₹1 crore. Check it and send again.`;
      case 'income_once':
        return `Is ${inr(p.amount)} ${p.name} recurring? Send "${p.name} ${p.amount} monthly" to track it. One-off income isn't tracked yet.`;
      case 'repeat': {
        const s = itemStats(chat, p.item, at);
        return s.count ? logExpense(chat, s.last, s.name, at) : `I don't have a price for ${p.item} yet. Send "${p.item} 240" with the real amount.`;
      }
      case 'words': {
        const s = itemStats(chat, p.item, at);
        return s.count
          ? `${s.name} is usually ${inr(s.usual)}. Send "${p.item} again" to log ${inr(s.last)}, or "${p.item} 260" for a different amount.`
          : `I didn't catch an amount. Try "${p.item} 240".`;
      }
      case 'recurring': {
        chat.recurring = chat.recurring.filter(r => itemKey(r.name) !== itemKey(p.name));
        chat.recurring.push({ name: p.name, amount: p.amount, freq: p.freq, day: p.day, kind: p.kind });
        const t = recurringTotals(chat);
        const label = { income: 'income', expense: 'fixed cost', saving: 'saving' }[p.kind];
        return `Saved ${p.name}: ${inr(p.amount)} ${p.freq}${p.day ? ` on day ${p.day}` : ''} (${label}).\nMonthly in ${inr(t.income)} · fixed out ${inr(t.expense)} · saved ${inr(t.saving)}`;
      }
      case 'cancel': {
        const n = chat.recurring.length;
        chat.recurring = chat.recurring.filter(r => itemKey(r.name) !== itemKey(p.name));
        return chat.recurring.length < n ? `Removed recurring ${p.name}.` : `No recurring item called "${p.name}".`;
      }
      case 'total': {
        if (!p.item) return summary(chat, at);
        const s = itemStats(chat, p.item, at);
        return s.count
          ? `${s.name}: ${inr(s.monthTotal)} this month (${s.monthCount}×), ${inr(s.allTotal)} all time.`
          : `I have no ${p.item} expenses in this chat yet.`;
      }
      case 'price': {
        const s = itemStats(chat, p.item, at);
        return s.count
          ? `${s.name}: usually ${inr(s.usual)}, last ${inr(s.last)}, bought ${s.count}×.`
          : `No ${p.item} purchases logged yet.`;
      }
      case 'summary': return summary(chat, at);
      default: return `I couldn't read that.\n${HELP}`;
    }
  }

  return {
    // Returns { duplicate, reply, intent, wasStarted, started }. Never throws on user text.
    async handle({ chatId, eventId, text }) {
      const at = now();
      const process = async chat => {
        const wasStarted = chat.started;
        let p = parse(text);
        let ai = null;
        if (p.type === 'unknown' && resolveIntent) {
          try {
            const interpreted = await resolveIntent(text);
            const candidate = interpreted?.command ? parse(interpreted.command) : null;
            const safe = candidate && allowedAiIntents.has(candidate.type)
              && (!['expense', 'recurring', 'income_once'].includes(candidate.type) || explicitAmount(text, candidate.amount));
            if (safe) { p = candidate; ai = interpreted.telemetry || null; }
          } catch { /* Keep the deterministic parser's safe fallback. */ }
        }
        const reply = respond(chat, p, at);
        return { duplicate: false, reply, intent: p.type, wasStarted, started: chat.started, ai };
      };
      if (store.runEvent) return store.runEvent(chatId, eventId, process);
      if (eventId && !(await store.markSeen(eventId, at))) return { duplicate: true, reply: '', intent: 'duplicate' };
      const chat = await store.chat(chatId);
      const result = await process(chat);
      await store.save(chatId, chat);
      return result;
    },
    async isStarted(chatId) {
      if (store.isStarted) return store.isStarted(chatId);
      return (await store.has(chatId)) && (await store.chat(chatId)).started;
    },
    async markSeen(eventId) { const fresh = await store.markSeen(eventId, now()); await store.save(); return fresh; },
    async spendingTrend(chatId) {
      const chat = await store.chat(chatId);
      const at = now();
      const timeZone = process.env.MONEY_TZ || 'Asia/Kolkata';
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at);
      const get = type => parts.find(part => part.type === type)?.value;
      const currentDate = `${get('year')}-${get('month')}-${get('day')}`;
      const [year, month, day] = currentDate.split('-').map(Number);
      const end = Date.UTC(year, month - 1, day);
      const dates = Array.from({ length: 7 }, (_, i) => new Date(end - (6 - i) * 86400000).toISOString().slice(0, 10));
      const buckets = Object.fromEntries(dates.map(date => [date, 0]));
      for (const expense of chat.expenses || []) {
        if (monthKey(expense.at, at) !== monthKey(at, at)) continue;
        const date = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(expense.at));
        if (Object.hasOwn(buckets, date)) buckets[date] += Number(expense.amount) || 0;
      }
      return { dates, totals: dates.map(date => Math.round(buckets[date])), month: `${get('year')}-${get('month')}` };
    },
  };
}

module.exports = { createBrain };
