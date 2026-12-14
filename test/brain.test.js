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
  const say = (text, chatId = 'chat-a') => brain.handle({ chatId, eventId: `evt-${chatId}-${++n}`, text }).reply;
  return { brain, say, advance: ms => { t = new Date(t.getTime() + ms); } };
}

test('realistic month: log, follow-up, learned usual price, recurring, summary', () => {
  const { say } = setup();
  assert.match(say('START'), /You're in/);
  assert.match(say('coffee 240'), /Logged ₹240 for coffee/);
  assert.match(say('spent ₹1,200 on groceries'), /Logged ₹1,200 for groceries/);
  assert.match(say('Coffee 260'), /₹260 for coffee/);
  // Third coffee: the bot now knows the usual price and flags the outlier.
  assert.match(say('coffee 320'), /28% above your usual ₹250/);
  assert.match(say('coffee again'), /Logged ₹320 for coffee/);
  assert.match(say('how much on coffee?'), /coffee: ₹1,140 this month \(4×\)/);
  assert.match(say('usual price of coffee'), /usually ₹290, last ₹320, bought 4×/);

  assert.match(say('salary 85000 monthly'), /Saved salary: ₹85,000 monthly \(income\)/);
  assert.match(say('EMI 15000 monthly on 5th'), /Saved emi: ₹15,000 monthly on day 5 \(fixed cost\)/);
  assert.match(say('FD 5k every month'), /Saved fd: ₹5,000 monthly \(saving\)/);
  assert.match(say('netflix 649 monthly'), /fixed out ₹15,649/);
  assert.match(say('cancel netflix'), /Removed recurring netflix/);

  const s = say('summary');
  assert.match(s, /December so far: ₹2,340 spent across 5 entries/);
  assert.match(s, /Top: groceries ₹1,200 · coffee ₹1,140/);
  assert.match(s, /Monthly in ₹85,000 · fixed out ₹15,000 · saved ₹5,000/);
  assert.match(s, /Left this month: ₹62,660/);
  assert.match(s, /Usual prices: coffee ₹290/);
});

test('follow-up: an amount with no item asks, and the next message completes it', () => {
  const { say, brain } = setup();
  assert.match(say('paid 500'), /₹500 for what\?/);
  assert.match(say('fuel'), /Logged ₹500 for fuel/);
  assert.match(say('how much on fuel'), /₹500 this month/);
  assert.match(say('undo'), /Removed ₹500 for fuel/);
  assert.match(say('undo'), /Nothing to undo/);
  assert.equal(brain.isStarted('chat-a'), false);
});

test('failure cases specific to money: no amount, bad amounts, salary is not an expense, stale follow-up', () => {
  const { say, advance } = setup();
  assert.match(say('coffee'), /didn't catch an amount. Try "coffee 240"/);
  assert.match(say('spent 0 on chai'), /didn't log ₹0/);
  assert.match(say('rent 50000000'), /under ₹1 crore/);
  assert.match(say('got salary 85000'), /recurring\? Send "salary 85000 monthly"/);
  assert.match(say('how much on salary?'), /no salary expenses/);
  assert.match(say('asdf qwer zxcv uiop hjkl?'), /couldn't read that/);
  say('paid 300');
  advance(11 * 60 * 1000); // pending amount expires after 10 minutes
  assert.match(say('lunch'), /didn't catch an amount/);
  assert.match(say('summary'), /₹0 spent across 0 entries/);
});

test('separate chats never see each other\'s money', () => {
  const { say } = setup();
  say('taxi 300', 'chat-a');
  say('salary 90000 monthly', 'chat-a');
  assert.match(say('how much on taxi?', 'chat-b'), /no taxi expenses/);
  assert.doesNotMatch(say('summary', 'chat-b'), /90,000|taxi/);
  assert.match(say('summary', 'chat-a'), /taxi ₹300/);
});

test('duplicate delivery of the same event records once', () => {
  const { brain } = setup();
  const msg = { chatId: 'chat-a', eventId: 'evt-dup', text: 'taxi 300' };
  assert.match(brain.handle(msg).reply, /Logged/);
  const again = brain.handle(msg);
  assert.equal(again.duplicate, true);
  assert.equal(again.reply, '');
  assert.match(brain.handle({ chatId: 'chat-a', eventId: 'evt-x', text: 'how much on taxi' }).reply, /₹300 this month \(1×\)/);
});

test('records and seen IDs survive a restart', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pt-')), 'store.json');
  setup(file).brain.handle({ chatId: 'c', eventId: 'e1', text: 'chai 20' });
  const restarted = setup(file).brain;
  assert.equal(restarted.handle({ chatId: 'c', eventId: 'e1', text: 'chai 20' }).duplicate, true);
  assert.match(restarted.handle({ chatId: 'c', eventId: 'e2', text: 'how much on chai' }).reply, /₹20/);
  assert.equal((fs.statSync(file).mode & 0o777).toString(8), '600');
});
