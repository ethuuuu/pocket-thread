# Graph Report - moneydone  (2026-12-15)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 171 nodes · 237 edges · 15 communities (12 shown, 3 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 28 edges (avg confidence: 0.84)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `72807076`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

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
- .mcp.json
- GET /api/turns (redacted last 5 turns)
- INR currency and India-time months (MONEY_TZ)

## God Nodes (most connected - your core abstractions)
1. `createApp()` - 14 edges
2. `itemStats()` - 8 edges
3. `createBrain()` - 8 edges
4. `summary()` - 7 edges
5. `respond()` - 7 edges
6. `createStore()` - 5 edges
7. `inr()` - 5 edges
8. `itemKey()` - 5 edges
9. `recurringTotals()` - 5 edges
10. `onWebhook()` - 5 edges

## Surprising Connections (you probably didn't know these)
- `Privacy note: manual entries only` --semantically_similar_to--> `Manual entries only (no bank connection)`  [INFERRED] [semantically similar]
  public/index.html → README.md
- `createApp()` --calls--> `createNeonStore()`  [EXTRACTED]
  server.js → lib/store.js
- `createApp()` --calls--> `createStore()`  [EXTRACTED]
  server.js → lib/store.js
- `setup()` --calls--> `createBrain()`  [EXTRACTED]
  test/brain.test.js → lib/brain.js
- `createApp()` --calls--> `createBrain()`  [EXTRACTED]
  server.js → lib/brain.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Companion page depends on shared route contract** — public_index_companion_page, readme_api_brain, readme_api_health, readme_api_turns, readme_api_public_config [EXTRACTED 1.00]
- **Privacy and real-reply safeguards** — readme_safety_switches, readme_group_chat_ignored, readme_api_webhooks_linq, readme_json_store, public_index_start_button [INFERRED 0.75]

## Communities (15 total, 3 thin omitted)

### Community 0 - "Conversation and Money Math"
Cohesion: 0.10
Nodes (17): createNeonStore(), createStore(), fs, path, { Pool }, crypto, fs, http (+9 more)

### Community 1 - "Server Storage and Runtime"
Cohesion: 0.20
Nodes (17): createBrain(), logExpense(), respond(), inr(), itemKey(), itemStats(), median(), monthFmt (+9 more)

### Community 2 - "Linq Webhook Pipeline"
Cohesion: 0.12
Nodes (9): crypto, assert, boot(), crypto, fs, os, path, sign() (+1 more)

### Community 3 - "Product Concept and Docs"
Cohesion: 0.18
Nodes (5): HELP, clean(), findAmounts(), parse(), pickAmount()

### Community 4 - "CI Test Workflow"
Cohesion: 0.20
Nodes (13): bubble(), chart, empty, form, formatINR(), input, messages, proof (+5 more)

### Community 5 - "Server Test Harness"
Cohesion: 0.19
Nodes (11): Chat simulation card (composer + suggestions, SAFE MODE), Companion page (index.html), Privacy note: manual entries only, POST /api/brain (web test, returns reply/intent/simulation), lib/insights.js export contract (itemKey, inr, itemStats, recurringTotals, summary, monthKey), Merry Shipmas hackathon, Merry Shipmas ingest tracking (trackInbound placeholder), Pocket Thread (iMessage money manager) (+3 more)

### Community 6 - "Live Line Safety Rules"
Cohesion: 0.18
Nodes (11): dependencies, pg@^8.23.1, engines, node, name, private, scripts, start (+3 more)

### Community 7 - "Package Config"
Cohesion: 0.18
Nodes (10): jobs, test, name, on, run, uses, with, runs-on (+2 more)

### Community 8 - "Web Demo Chat Client"
Cohesion: 0.29
Nodes (8): { server, drain }, { server, drain }, createApp(), addTurn(), background(), onWebhook(), readBody(), respond()

### Community 9 - "Message Parser"
Cohesion: 0.20
Nodes (6): Text START button (disabled until LINQ_LINE_NUMBER), Status indicator (statusText), GET /api/health, GET /api/public-config (startUrl), POST /api/webhooks/linq (signed, replay window, dedupe), Linq (iMessage platform)

### Community 10 - "Redacted Turns Endpoint"
Cohesion: 0.28
Nodes (5): createNebius(), removePhoneNumbers(), assert, config, test

### Community 11 - "Currency and Timezone"
Cohesion: 0.25
Nodes (7): maxDuration, maxDuration, functions, api/[...path].js, api/webhooks/linq.js, regions, $schema

## Knowledge Gaps
- **7 isolated node(s):** `GET /api/turns (redacted last 5 turns)`, `INR currency and India-time months (MONEY_TZ)`, `Privacy note: manual entries only`, `POST /api/brain (web test, returns reply/intent/simulation)`, `Merry Shipmas ingest tracking (trackInbound placeholder)` (+2 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 87 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `pg` connect `Live Line Safety Rules` to `Conversation and Money Math`?**
  _High betweenness centrality (0.076) - this node is a cross-community bridge._
- **What connects `GET /api/turns (redacted last 5 turns)`, `INR currency and India-time months (MONEY_TZ)`, `Privacy note: manual entries only` to the rest of the system?**
  _7 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Conversation and Money Math` be split into smaller, more focused modules?**
  _Cohesion score 0.10153846153846154 - nodes in this community are weakly interconnected._
- **Why does `createApp()` connect `Web Demo Chat Client` to `Conversation and Money Math`, `Server Storage and Runtime`, `Redacted Turns Endpoint`, `Linq Webhook Pipeline`?**
  _High betweenness centrality (0.050) - this node is a cross-community bridge._
- **Should `Linq Webhook Pipeline` be split into smaller, more focused modules?**
  _Cohesion score 0.11695906432748537 - nodes in this community are weakly interconnected._
- **Why does `createBrain()` connect `Server Storage and Runtime` to `Conversation and Money Math`, `Web Demo Chat Client`, `Product Concept and Docs`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._