# Progress

## 2026-12-15

- Added Neon-backed persistence for chat records and webhook event IDs. The `pocket-thread` Neon project is connected to Vercel Production through `DATABASE_URL`.
- Added PostgreSQL client and kept local JSON storage for development and tests.
- Updated async conversation handling and tests. `npm test` passes (20 tests).
- Deployed to Vercel Production. Linq request logs showed the catch-all function missed nested POSTs, so added an explicit `/api/webhooks/linq` function route.
- CI did not install dependencies before running tests; added `npm ci` to the test workflow.
- Full runtime audit found Vercel adapters returned before async responses and Linq sends completed. Adapters now await response completion and drain pending sends.
- Neon event dedupe, chat locking, record updates, and 24-hour event cleanup now run transactionally.
- Changed unexpected webhook/storage failures to return a generic 500 so Linq can retry; malformed requests still return 4xx. Added a regression test.
- Updated the architecture note to include the PostgreSQL client.
- `npm ci`, all 21 tests, syntax checks, and production dependency audit pass.
- Follow-up production logs showed that the inbound messages were saved, but outbound Linq requests timed out. Added three idempotent send attempts and a 60-second function limit for webhook completion.
- Added a test that simulates a send timeout and checks the retry reuses its idempotency key.
- Linq history shows 13–42 second gaps before replies appeared. Switched to Linq's message endpoint, which reuses an active chat and returns 202 after queueing.
- Reduced Neon round trips for opt-in checks and event processing. Vercel ignored the per-function region setting, so changed the project region and verified the new deployment runs in `sin1`.
- The latest chat test showed one send taking about 49 seconds while another completed quickly. Reduced each idempotent send attempt timeout from 15 to 5 seconds to bound retries.
- Production health reports live replies; an unsigned webhook probe reaches signature validation.
- Deployed the five-second retry timeout. Production health reports live replies, the webhook route reaches signature validation, and the deployment region is verified as `sin1`.
- Added a seven-day spending graph for the isolated browser demo. It never reads real iMessage records.
- Added an optional Nebius Token Factory intent fallback for unclear text, explicit-amount validation, phone-number removal, a 1.4-second timeout, and live model/latency/throughput proof.
- Added user disclosure in the companion page and START reply. Added environment templates and mocked integration tests; `npm test` passes (29 tests).
- Nebius credentials and model ID are not configured in the Vercel project yet, so real token usage and live inference remain unverified.
- Next: add `NEBIUS_API_KEY`, `NEBIUS_BASE_URL`, and an active `NEBIUS_MODEL_ID` to Vercel Production. Then ask before deploying and verify a live completion.

## 2026-12-14

- Merry Shipmas tools are available in this Codex session after project connection and sign-in.
- Ethan confirmed `Pocket Thread` as the Merry Shipmas project. Merry Shipmas saved `pocket-thread` as the active project.
- Deployed the companion page to Vercel at `https://pocket-thread.vercel.app`. The page and `/api/health` both returned HTTP 200; the app is in simulation mode and has no Linq credentials or webhook secret configured.
- Added `api/[...path].js` as the Vercel adapter. The Vercel project uses the Other preset, serves `public/`, and has deployment access protection off so visitors can open it.
- Prepared the URL update for the Merry Shipmas project. It needs Ethan's confirmation before it is saved.
- The local Git metadata is read-only here, so the requested feature branch could not be created. No deployment files were committed or pushed.
- Created this file and updated `AGENTS.md` to require a progress entry after file changes.

Next: confirm saving the Vercel URL in Merry Shipmas. Then set up Linq credentials, the webhook URL, and a real iMessage test.
