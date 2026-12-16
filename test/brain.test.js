// Owner: Ethan. Offline conversation tests for lib/brain.js (+ lib/parse.js, lib/insights.js through it).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createBrain } = require('../lib/brain');
const { createStore } = require('../lib/store');

// Sample data only. Fixed clock: 14 Dec 2026, 11:00 IST.
function setup(file = null) {
  let t = new Date('2026-12-14T05:30:00Z');
  const brain = createBrain({ store: createStore(file), now: () => new Date(t) });
  let n = 0;
  const say = async (text, chatId = 'chat-a') => (await brain.handle({ chatId, eventId: `evt-${chatId}-${++n}`, text })).reply;
  return { brain, say, advance: ms => { t = new Date(t.getTime() + ms); } };
}

test('realistic month: log, follow-up, learned usual price, recurring, summary', async () => {
  const { say } = setup();
  assert.match(await say('START'), /You're in/);
  assert.match(await say('coffee 240'), /Logged ₹240 for coffee/);
  assert.match(await say('spent ₹1,200 on groceries'), /Logged ₹1,200 for groceries/);
  assert.match(await say('Coffee 260'), /₹260 for coffee/);
  // Third coffee: the bot now knows the usual price and flags the outlier.
  assert.match(await say('coffee 320'), /28% above your usual ₹250/);
  assert.match(await say('coffee again'), /Logged ₹320 for coffee/);
  assert.match(await say('how much on coffee?'), /coffee: ₹1,140 this month \(4×\)/);
  assert.match(await say('usual price of coffee'), /usually ₹290, last ₹320, bought 4×/);

  assert.match(await say('salary 85000 monthly'), /Saved salary: ₹85,000 monthly \(income\)/);
  assert.match(await say('EMI 15000 monthly on 5th'), /Saved emi: ₹15,000 monthly on day 5 \(fixed cost\)/);
  assert.match(await say('FD 5k every month'), /Saved fd: ₹5,000 monthly \(saving\)/);
  assert.match(await say('netflix 649 monthly'), /fixed out ₹15,649/);
  assert.match(await say('cancel netflix'), /Removed recurring netflix/);

  const s = await say('summary');
  assert.match(s, /December so far: ₹2,340 spent across 5 entries/);
  assert.match(s, /Top: groceries ₹1,200 · coffee ₹1,140/);
  assert.match(s, /Monthly in ₹85,000 · fixed out ₹15,000 · saved ₹5,000/);
  assert.match(s, /Left this month: ₹62,660/);
  assert.match(s, /Usual prices: coffee ₹290/);
});

test('follow-up: an amount with no item asks, and the next message completes it', async () => {
  const { say, brain } = setup();
  assert.match(await say('paid 500'), /₹500 for what\?/);
  assert.match(await say('fuel'), /Logged ₹500 for fuel/);
  assert.match(await say('how much on fuel'), /₹500 this month/);
  assert.match(await say('undo'), /Removed ₹500 for fuel/);
  assert.match(await say('undo'), /Nothing to undo/);
  assert.equal(await brain.isStarted('chat-a'), false);
});

test('failure cases specific to money: no amount, bad amounts, salary is not an expense, stale follow-up', async () => {
  const { say, advance } = setup();
  assert.match(await say('coffee'), /didn't catch an amount. Try "coffee 240"/);
  assert.match(await say('spent 0 on chai'), /didn't log ₹0/);
  assert.match(await say('rent 50000000'), /under ₹1 crore/);
  assert.match(await say('got salary 85000'), /recurring\? Send "salary 85000 monthly"/);
  assert.match(await say('how much on salary?'), /no salary expenses/);
  assert.match(await say('asdf qwer zxcv uiop hjkl?'), /couldn't read that/);
  await say('paid 300');
  advance(11 * 60 * 1000); // pending amount expires after 10 minutes
  assert.match(await say('lunch'), /didn't catch an amount/);
  assert.match(await say('summary'), /₹0 spent across 0 entries/);
});

test('separate chats never see each other\'s money', async () => {
  const { say } = setup();
  await say('taxi 300', 'chat-a');
  await say('salary 90000 monthly', 'chat-a');
  assert.match(await say('how much on taxi?', 'chat-b'), /no taxi expenses/);
  assert.doesNotMatch(await say('summary', 'chat-b'), /90,000|taxi/);
  assert.match(await say('summary', 'chat-a'), /taxi ₹300/);
});

test('duplicate delivery of the same event records once', async () => {
  const { brain } = setup();
  const msg = { chatId: 'chat-a', eventId: 'evt-dup', text: 'taxi 300' };
  assert.match((await brain.handle(msg)).reply, /Logged/);
  const again = await brain.handle(msg);
  assert.equal(again.duplicate, true);
  assert.equal(again.reply, '');
  assert.match((await brain.handle({ chatId: 'chat-a', eventId: 'evt-x', text: 'how much on taxi' })).reply, /₹300 this month \(1×\)/);
});

test('AI intent fallback cannot invent spend amounts or issue control commands', async () => {
  const store = createStore(null);
  const brain = createBrain({
    store,
    resolveIntent: async text => ({ command: text.includes('pause') ? 'STOP' : 'coffee 500', telemetry: { model: 'mock', latencyMs: 20, tokensPerSec: 10 } }),
  });
  const result = await brain.handle({ chatId: 'ai-chat', text: 'Could you record my coffee purchase?' });
  assert.equal(result.intent, 'unknown');
  assert.match(result.reply, /couldn't read that/);
  assert.equal(store.chat('ai-chat').expenses.length, 0);
  assert.equal(store.chat('ai-chat').started, false);
  const control = await brain.handle({ chatId: 'ai-chat', text: 'Please pause this subscription for now' });
  assert.equal(control.intent, 'unknown');
  assert.equal(store.chat('ai-chat').started, false);
});

test('records and seen IDs survive a restart', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')), 'store.json');
  await setup(file).brain.handle({ chatId: 'c', eventId: 'e1', text: 'chai 20' });
  const restarted = setup(file).brain;
  assert.equal((await restarted.handle({ chatId: 'c', eventId: 'e1', text: 'chai 20' })).duplicate, true);
  assert.match((await restarted.handle({ chatId: 'c', eventId: 'e2', text: 'how much on chai' })).reply, /₹20/);
  assert.equal((fs.statSync(file).mode & 0o777).toString(8), '600');
});

test('started check uses the store fast path when available', async () => {
  const brain = createBrain({ store: {
    async isStarted(chatId) { return chatId === 'active-chat'; },
    async has() { throw new Error('slow fallback should not run'); },
  } });
  assert.equal(await brain.isStarted('active-chat'), true);
  assert.equal(await brain.isStarted('other-chat'), false);
});
