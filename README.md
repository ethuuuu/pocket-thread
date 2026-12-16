# Pocket Thread

A money manager you text. Log spends, keep recurring income, EMIs and FDs on file, learn what your usual buys cost, and get a one-message overview of the month. Built on iMessage through Linq for Merry Shipmas.

**The task you finish in the thread:** text what you spent → it logs it, compares it with your usual price, and answers follow-ups ("how much on coffee?", "summary").

```
you   START
bot   You're in. I keep a private money log for this chat…
you   coffee 240
bot   Logged ₹240 for coffee. This month: ₹240 on coffee (1×).
you   paid 500
bot   ₹500 for what? Reply with the item, like "fuel".
you   fuel
bot   Logged ₹500 for fuel. This month: ₹500 on fuel (1×).
you   EMI 15000 monthly on 5th
bot   Saved emi: ₹15,000 monthly on day 5 (fixed cost).
you   summary
bot   December so far: ₹740 spent across 2 entries. …
```

Commands: `coffee 240`, `spent ₹1,200 on groceries`, `coffee again`, `salary 85000 monthly`, `FD 5k every month`, `cancel netflix`, `how much on coffee?`, `usual price of coffee`, `summary`, `undo`, `help`, `STOP`.

## Assumptions

- Amounts are typed by the user. There's no bank connection.
- The currency is ₹ and months follow India time (`MONEY_TZ`).
- Production data sits in Neon Postgres. Local development uses `data/store.json` (file mode 0600) when `DATABASE_URL` is absent.
- Group chats are ignored so a personal money log is never shown to other people.

## Run

```bash
  npm test         # offline tests; Linq, Nebius, and Merry Shipmas are mocked
npm start        # http://localhost:3000, local web demo + companion page
```

Needs Node 22+ and npm dependencies from `package.json`.

## Endpoints

| Route | What |
|---|---|
| `GET /` | Companion page: web demo (simulation) + **Text START** button |
| `GET /api/health` | Status and which credentials are configured (never their values) |
| `GET /api/turns` | Last 5 turns, redacted (hashed chat tag + intent, no text or numbers) |
| `POST /api/brain` | Web test `{ "text": "coffee 240", "chatId": "optional" }`, in-memory and separate from real iMessage data. Unclear intent may use Nebius Token Factory. |
| `GET /api/demo/spending?chatId=...` | Last seven days of simulated spending for that browser demo only |
| `POST /api/webhooks/linq` | Linq `message.received` webhook (Standard Webhooks signature, 5 min replay window, deduped by `event_id`) |

Nebius receives a message only when the built-in parser cannot read it and the server has all three `NEBIUS_API_KEY`, `NEBIUS_BASE_URL`, and `NEBIUS_MODEL_ID` values. The model cannot add an amount to a spend. The API response reports the live model, latency, and token throughput when inference succeeds. Real chat records never appear in the demo graph.

## Safety switches

Real iMessage replies need **all** of these:

1. `REAL_REPLIES_ENABLED=true` in the server's `.env`
2. `LINQ_API_TOKEN` set
3. That chat texted `START`. Before START nothing is stored and nothing is sent. `STOP` pauses it again.

Logs never contain phone numbers, message text or chat IDs.

## What still needs credentials

Copy `.env.example` to `.env` and fill it in on the server only:

- `LINQ_API_TOKEN`, `LINQ_WEBHOOK_SECRET`, `LINQ_LINE_NUMBER`: get these from the Linq dashboard or `npx @linqapp/cli`. Merry Shipmas access: https://linqapp.com/s/events/merry-shipmas (11 Dec 2026 to 1 Jan 2027, Pacific time). Point the webhook subscription at `https://<public-url>/api/webhooks/linq` for `message.received`.
- `NEBIUS_API_KEY`, `NEBIUS_BASE_URL`, `NEBIUS_MODEL_ID`: use a current active model from Nebius Token Factory. Set these on the server only; never put the key in browser code.
- `MS_INGEST_KEY`, `MS_INGEST_URL`: get these from Merry Shipmas → My Project → Connect your app. `lib/linq.js#trackInbound` is a placeholder until the real snippet is pasted in. Keep the hashed sender and `channel: "linq"`, and never send a phone number or message text.
- A public HTTPS URL for the webhook (a tunnel or a deploy). Not done yet.

## Team workflow (Ethan + Esther)

We build with Codex and plan with Claude Code. Both read `AGENTS.md`, which holds the full project context and agent rules.

Each file has one owner, so parallel work never edits the same lines. `.github/CODEOWNERS` enforces it on PRs.

| Area | Owner | Files |
|---|---|---|
| Web demo + companion page | Esther | `public/*` |
| Insights: summaries, usual prices, recurring math | Esther | `lib/insights.js`, `test/insights.test.js` |
| Message parsing + conversation | Ethan | `lib/parse.js`, `lib/brain.js`, `test/brain.test.js` |
| Linq webhook/send/tracking, storage, routes | Ethan | `lib/linq.js`, `lib/store.js`, `server.js`, `test/server.test.js` |
| Repo config | Ethan | `package.json`, `.github/*`, `.env.example` |

Rules:

1. **Never commit to `main`.** Branch as `ethan/<topic>` or `esther/<topic>`, open a PR, and merge when CI (`npm test`) is green. Keep branches under a day old.
2. **Before opening a PR:** `git fetch && git rebase origin/main && npm test`.
3. **Shared contracts change only by agreement.** Esther's UI depends on these routes:
   - `POST /api/brain` → `{ reply, intent, simulation }`
   - `GET /api/health`, `GET /api/turns`, `GET /api/public-config` → `{ startUrl }`
   - `lib/brain.js` depends on `lib/insights.js` exports: `itemKey, inr, itemStats, recurringTotals, summary, monthKey`

   Add fields, never rename or remove them. A breaking change goes in its own PR that both of you review.
4. **One live Linq server at a time** (Ethan's). Two servers on one webhook would split the records. Esther works against `npm start` locally, where the web demo needs no credentials.
5. **Secrets stay in your own `.env`.** Never paste them into chat, issues or PRs. `data/`, `.env`, `.mcp.json` and `.claude/` are gitignored.
6. **No repo-wide reformatting** and no new dependencies without asking. Both make conflicts in files you don't own.
