// Turns one message into an intent. Pure: no state, no I/O.
// Owner: Ethan. Contract consumed by lib/brain.js: parse(text) -> { type, ...fields }.

const AMOUNT = /(₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d{1,2})?)\s*(k|₹|rs\.?|inr|rupees?)?(?!\w)/gi;
const FREQ = /\b(monthly|per month|a month|every month|weekly|per week|a week|every week|yearly|annually|per year|a year|every year)\b/;
const DAY = /\bon (?:the )?(\d{1,2})(?:st|nd|rd|th)?\b/;
const FILLER = /\b(i|just|spent|spend|paid|pay|bought|buy|got|for|on|at|a|an|the|of|my|some|today|rs|inr|rupees?|add|recurring|is|every|per|month|week|year)\b/g;
const INCOME = /\b(salary|income|stipend|interest|dividend|freelance|bonus|pension|rent received)\b/;
const SAVING = /\b(fd|rd|sip|savings?|invest(ment)?|ppf|nps|mutual funds?)\b/;
const MAX_AMOUNT = 1e7; // ₹1 crore: anything larger is almost always a typo

function findAmounts(t) {
  return [...t.matchAll(AMOUNT)].map(m => ({
    raw: m[0],
    marked: Boolean(m[1] || (m[3] && m[3] !== 'k')),
    value: Number(m[2].replaceAll(',', '')) * (m[3] === 'k' ? 1000 : 1),
  }));
}

function clean(s) {
  return String(s || '').replace(FILLER, ' ').replace(/[^\p{L}\p{N}\s&'-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

// shortcut: picks one amount per message ("2 samosas 40" -> 40); upgrade to a real NLU if users log multi-item lines.
function pickAmount(t, amounts) {
  return amounts.find(a => a.marked) || (/^(spent|spend|paid|bought)\b/.test(t) ? amounts[0] : amounts.at(-1));
}

function parse(raw) {
  const text = String(raw || '').trim().replace(/\s+/g, ' ');
  const t = text.toLowerCase().replace(/[.!]+$/, '');
  if (!t) return { type: 'empty' };
  if (/^(start|stop|help|undo)$/.test(t)) return { type: t };
  if (/^(summary|overview|report|status|how am i doing|where do i stand)\b/.test(t)) return { type: 'summary' };

  const cancel = t.match(/^(?:cancel|remove|delete|end) (?:recurring |my )?(.+)$/);
  if (cancel) return { type: 'cancel', name: clean(cancel[1]) };

  const freq = t.match(FREQ);
  if (freq) {
    const day = Number(t.match(DAY)?.[1]) || null;
    const rest = t.replace(DAY, ' ');
    const amounts = findAmounts(rest);
    if (amounts.length) {
      const a = pickAmount(rest, amounts);
      const kind = INCOME.test(t) ? 'income' : SAVING.test(t) ? 'saving' : 'expense';
      const name = clean(rest.replace(a.raw, ' ').replace(FREQ, ' ')) || kind;
      const f = /week/.test(freq[1]) ? 'weekly' : /year|annual/.test(freq[1]) ? 'yearly' : 'monthly';
      return { type: 'recurring', name, amount: a.value, freq: f, day: day && day <= 31 ? day : null, kind };
    }
  }

  const amounts = findAmounts(t);
  const price = t.match(/^(?:what(?:'s| is) the )?(?:usual|average|typical|normal) (?:price|cost) (?:of |for )?(.+?)\??$|^what does (.+?) (?:usually )?cost\??$|^how much (?:is|does) (.+?)(?: usually)?(?: cost)?\??$/);
  if (price && !amounts.length) return { type: 'price', item: clean(price[1] || price[2] || price[3]) };

  if (/^(how much|what did i spend|total|spent so far)/.test(t) || (t.endsWith('?') && /\bspen[dt]\b/.test(t))) {
    const item = t.replace(/\?$/, '').match(/\b(?:on|for|at)\s+(.+?)(?:\s+(?:this|last) (?:month|week)|\s+so far)?$/)?.[1];
    return { type: 'total', item: item ? clean(item) : null };
  }

  const again = t.match(/^(?:another|one more) (.+)$|^(.+?) again$/);
  if (again && !amounts.length) return { type: 'repeat', item: clean(again[1] || again[2]) };

  if (amounts.length) {
    const a = pickAmount(t, amounts);
    if (!(a.value > 0) || a.value > MAX_AMOUNT) return { type: 'bad_amount', amount: a.value };
    const item = clean(t.replace(a.raw, ' '));
    if (INCOME.test(t)) return { type: 'income_once', name: item || 'income', amount: a.value };
    if (!/\p{L}/u.test(item)) return { type: 'amount_only', amount: a.value };
    return { type: 'expense', amount: a.value, item };
  }

  const words = clean(t);
  if (words && words.split(' ').length <= 4 && !t.endsWith('?')) return { type: 'words', item: words };
  return { type: 'unknown' };
}

module.exports = { parse, MAX_AMOUNT };
