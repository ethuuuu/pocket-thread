// Read-only money math over one chat's records. No I/O, no mutation.
// Owner: Esther. Contract consumed by lib/brain.js: itemKey, inr, itemStats, recurringTotals, summary.

const TZ = process.env.MONEY_TZ || 'Asia/Kolkata';
const monthFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' });
const monthName = new Intl.DateTimeFormat('en-IN', { timeZone: TZ, month: 'long' });

const monthKey = d => monthFmt.format(new Date(d));
// "coffees" and "coffee" are the same thing; display keeps what the user typed.
const itemKey = s => String(s).toLowerCase().trim().replace(/(?<=\w{3})s$/, '');
const inr = n => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const toMonthly = r => (r.freq === 'weekly' ? (r.amount * 52) / 12 : r.freq === 'yearly' ? r.amount / 12 : r.amount);

function median(nums) {
  const s = [...nums].sort((a, b) => a - b), mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function itemStats(chat, item, now) {
  const key = itemKey(item), month = monthKey(now);
  const rows = chat.expenses.filter(e => itemKey(e.item) === key || itemKey(e.item).includes(key));
  const thisMonth = rows.filter(e => monthKey(e.at) === month);
  return {
    count: rows.length,
    usual: rows.length ? median(rows.map(e => e.amount)) : null,
    last: rows.at(-1)?.amount ?? null,
    name: rows.at(-1)?.item ?? item,
    allTotal: rows.reduce((s, e) => s + e.amount, 0),
    monthTotal: thisMonth.reduce((s, e) => s + e.amount, 0),
    monthCount: thisMonth.length,
  };
}

function recurringTotals(chat) {
  const t = { income: 0, expense: 0, saving: 0 };
  for (const r of chat.recurring) t[r.kind] += toMonthly(r);
  return t;
}

function summary(chat, now) {
  const month = monthKey(now);
  const spent = chat.expenses.filter(e => monthKey(e.at) === month);
  const total = spent.reduce((s, e) => s + e.amount, 0);
  const byItem = new Map();
  for (const e of spent) byItem.set(itemKey(e.item), { name: e.item, sum: (byItem.get(itemKey(e.item))?.sum || 0) + e.amount });
  const top = [...byItem.values()].sort((a, b) => b.sum - a.sum).slice(0, 3);
  const rec = recurringTotals(chat);
  const counts = new Map();
  for (const e of chat.expenses) counts.set(itemKey(e.item), (counts.get(itemKey(e.item)) || 0) + 1);
  const usual = [...counts].filter(([, c]) => c >= 3).slice(0, 3).map(([k]) => `${itemStats(chat, k, now).name} ${inr(itemStats(chat, k, now).usual)}`);

  const lines = [`${monthName.format(new Date(now))} so far: ${inr(total)} spent across ${spent.length} ${spent.length === 1 ? 'entry' : 'entries'}.`];
  if (top.length) lines.push(`Top: ${top.map(x => `${x.name} ${inr(x.sum)}`).join(' · ')}`);
  if (chat.recurring.length) {
    lines.push(`Monthly in ${inr(rec.income)} · fixed out ${inr(rec.expense)} · saved ${inr(rec.saving)}`);
    if (rec.income) lines.push(`Left this month: ${inr(rec.income - rec.expense - rec.saving - total)} (income − fixed − savings − spent)`);
  } else {
    lines.push('No recurring items yet. Try "salary 85000 monthly" or "EMI 15000 monthly on 5th".');
  }
  if (usual.length) lines.push(`Usual prices: ${usual.join(' · ')}`);
  return lines.join('\n');
}

module.exports = { itemKey, inr, itemStats, recurringTotals, summary, monthKey };
