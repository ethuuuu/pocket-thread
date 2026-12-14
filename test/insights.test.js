// Owner: Esther. Unit tests for lib/insights.js (pure money math).
const test = require('node:test');
const assert = require('node:assert/strict');
const { itemKey, inr, itemStats, recurringTotals, monthKey } = require('../lib/insights');

const now = new Date('2026-12-14T05:30:00Z');
const chat = {
  expenses: [
    { amount: 200, item: 'coffee', at: '2026-11-30T10:00:00Z' }, // November
    { amount: 240, item: 'coffees', at: '2026-12-01T10:00:00Z' },
    { amount: 300, item: 'coffee', at: '2026-12-10T10:00:00Z' },
  ],
  recurring: [
    { name: 'salary', amount: 85000, freq: 'monthly', kind: 'income' },
    { name: 'gym', amount: 600, freq: 'weekly', kind: 'expense' },
    { name: 'insurance', amount: 24000, freq: 'yearly', kind: 'expense' },
  ],
};

test('Indian number format and plural-insensitive item keys', () => {
  assert.equal(inr(120000), '₹1,20,000');
  assert.equal(itemKey('Coffees'), itemKey('coffee'));
  assert.equal(itemKey('bus'), 'bus');
});

test('month boundaries use IST, not UTC', () => {
  assert.equal(monthKey('2026-11-30T19:00:00Z'), '2026-12'); // 00:30 IST on 1 Dec
});

test('item stats: median usual price, this-month vs all-time', () => {
  const s = itemStats(chat, 'coffee', now);
  assert.deepEqual([s.count, s.usual, s.last, s.monthTotal, s.monthCount, s.allTotal], [3, 240, 300, 540, 2, 740]);
});

test('recurring items normalise to a monthly figure', () => {
  assert.deepEqual(recurringTotals(chat), { income: 85000, expense: 600 * 52 / 12 + 2000, saving: 0 });
});
