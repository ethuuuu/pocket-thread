# Graph Report - moneydone  (2026-12-14)

## Corpus Check
- Corpus is ~6,072 words - fits in a single context window. You may not need a graph.

## Summary
- 125 nodes · 186 edges · 12 communities (10 shown, 2 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 25 edges (avg confidence: 0.83)
- Token cost: 79,587 input · 0 output

## Community Hubs (Navigation)
- Conversation and Money Math
- Server Storage and Runtime
- Linq Webhook Pipeline
- Product Concept and Docs
- CI Test Workflow
- Server Test Harness
- Live Line Safety Rules
- Package Config
- Web Demo Chat Client
- Message Parser
- Redacted Turns Endpoint
- Currency and Timezone

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 10 edges
2. `itemStats()` - 9 edges
3. `onWebhook()` - 9 edges
4. `summary()` - 8 edges
5. `createBrain()` - 7 edges
6. `respond()` - 7 edges
7. `itemKey()` - 6 edges
8. `inr()` - 6 edges
9. `recurringTotals()` - 6 edges
10. `parse()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `Privacy note: manual entries only` --semantically_similar_to--> `Manual entries only (no bank connection)`  [INFERRED] [semantically similar]
  public/index.html → README.md
- `createApp()` --calls--> `createBrain()`  [EXTRACTED]
  server.js → lib/brain.js
- `setup()` --calls--> `createBrain()`  [EXTRACTED]
  test/brain.test.js → lib/brain.js
- `onWebhook()` --calls--> `verifyWebhook()`  [EXTRACTED]
  server.js → lib/linq.js
- `onWebhook()` --calls--> `parseInbound()`  [EXTRACTED]
  server.js → lib/linq.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Companion page depends on shared route contract** — public_index_companion_page, readme_api_brain, readme_api_health, readme_api_turns, readme_api_public_config [EXTRACTED 1.00]
- **Privacy and real-reply safeguards** — readme_safety_switches, readme_group_chat_ignored, readme_api_webhooks_linq, readme_json_store, public_index_start_button [INFERRED 0.75]

## Communities (12 total, 2 thin omitted)

### Community 0 - "Conversation and Money Math"
Cohesion: 0.19
Nodes (18): createBrain(), logExpense(), respond(), HELP, inr(), itemKey(), itemStats(), median() (+10 more)

### Community 1 - "Server Storage and Runtime"
Cohesion: 0.12
Nodes (15): createStore(), fs, path, crypto, fs, http, mime, path (+7 more)

### Community 2 - "Linq Webhook Pipeline"
Cohesion: 0.24
Nodes (11): crypto, parseInbound(), sendText(), trackInbound(), verifyWebhook(), createApp(), addTurn(), background() (+3 more)

### Community 3 - "Product Concept and Docs"
Cohesion: 0.19
Nodes (11): Chat simulation card (composer + suggestions, SAFE MODE), Companion page (index.html), Privacy note: manual entries only, POST /api/brain (web test, returns reply/intent/simulation), lib/insights.js export contract (itemKey, inr, itemStats, recurringTotals, summary, monthKey), Merry Shipmas hackathon, Merry Shipmas ingest tracking (trackInbound placeholder), Pocket Thread (iMessage money manager) (+3 more)

### Community 4 - "CI Test Workflow"
Cohesion: 0.18
Nodes (10): jobs, test, name, on, run, uses, with, runs-on (+2 more)

### Community 5 - "Server Test Harness"
Cohesion: 0.20
Nodes (8): assert, boot(), crypto, fs, os, path, sign(), test

### Community 6 - "Live Line Safety Rules"
Cohesion: 0.20
Nodes (6): Text START button (disabled until LINQ_LINE_NUMBER), Status indicator (statusText), GET /api/health, GET /api/public-config (startUrl), POST /api/webhooks/linq (signed, replay window, dedupe), Linq (iMessage platform)

### Community 7 - "Package Config"
Cohesion: 0.22
Nodes (8): engines, node, name, private, scripts, start, test, version

### Community 8 - "Web Demo Chat Client"
Cohesion: 0.40
Nodes (5): bubble(), form, input, messages, send()

### Community 9 - "Message Parser"
Cohesion: 0.70
Nodes (4): clean(), findAmounts(), parse(), pickAmount()

## Knowledge Gaps
- **7 isolated node(s):** `INR currency and India-time months (MONEY_TZ)`, `GET /api/turns (redacted last 5 turns)`, `POST /api/brain (web test, returns reply/intent/simulation)`, `GET /api/public-config (startUrl)`, `Merry Shipmas ingest tracking (trackInbound placeholder)` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 55 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `createApp()` connect `Linq Webhook Pipeline` to `Conversation and Money Math`, `Server Storage and Runtime`, `Server Test Harness`?**
  _High betweenness centrality (0.053) - this node is a cross-community bridge._
- **What connects `INR currency and India-time months (MONEY_TZ)`, `GET /api/turns (redacted last 5 turns)`, `POST /api/brain (web test, returns reply/intent/simulation)` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Server Storage and Runtime` be split into smaller, more focused modules?**
  _Cohesion score 0.12121212121212122 - nodes in this community are weakly interconnected._
- **Why does `createBrain()` connect `Conversation and Money Math` to `Server Storage and Runtime`, `Linq Webhook Pipeline`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Why does `Pocket Thread (iMessage money manager)` connect `Product Concept and Docs` to `Live Line Safety Rules`?**
  _High betweenness centrality (0.020) - this node is a cross-community bridge._