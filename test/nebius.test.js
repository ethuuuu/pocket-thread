const test = require('node:test');
const assert = require('node:assert/strict');
const { createNebius, DEFAULT_BASE_URL, removePhoneNumbers } = require('../lib/nebius');

const config = {
  NEBIUS_API_KEY: 'test-key',
  NEBIUS_BASE_URL: DEFAULT_BASE_URL,
  NEBIUS_MODEL_ID: 'test-active-model',
};

test('Nebius intent resolution sends an OpenAI-compatible request and returns live telemetry', async () => {
  let request;
  let time = 100;
  const nebius = createNebius({
    env: config,
    now: () => (time += 80),
    fetchImpl: async (url, init) => {
      request = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({
        model: 'test-active-model',
        choices: [{ message: { content: '{"command":"how much on coffee?"}' } }],
        usage: { completion_tokens: 8 },
      }));
    },
  });

  const result = await nebius.resolve('Can you check what I spent on coffee?');
  assert.equal(request.url, `${DEFAULT_BASE_URL}/chat/completions`);
  assert.equal(request.init.headers.authorization, 'Bearer test-key');
  assert.equal(request.body.model, 'test-active-model');
  assert.equal(result.command, 'how much on coffee?');
  assert.deepEqual(result.telemetry, { model: 'test-active-model', latencyMs: 80, tokensPerSec: 100 });
});

test('Nebius stays disabled when credentials are incomplete or endpoint is unsafe', async () => {
  assert.equal(createNebius({ env: {} }).configured, false);
  assert.equal(createNebius({ env: { NEBIUS_API_KEY: 'test-key', NEBIUS_MODEL_ID: 'test-model' } }).configured, false);
  const unsafe = createNebius({ env: { ...config, NEBIUS_BASE_URL: 'https://example.com/v1' } });
  assert.equal(unsafe.configured, false);
  assert.equal(await unsafe.resolve('How much did I spend?'), null);
});

test('bad model output falls back without throwing or exposing errors', async () => {
  const nebius = createNebius({ env: config, fetchImpl: async () => new Response('not json') });
  assert.equal(await nebius.resolve('some unclear message'), null);
});

test('phone numbers are removed from model input while ordinary spend amounts remain', () => {
  assert.equal(removePhoneNumbers('coffee 240, call +1 (415) 294-5362'), 'coffee 240, call [phone removed]');
  assert.equal(removePhoneNumbers('spent ₹12,000 on rent'), 'spent ₹12,000 on rent');
});
