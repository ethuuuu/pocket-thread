# Pocket Thread: agent guide

Shared context for Ethan's and Esther's coding agents. Product, endpoints, file ownership and team rules are in README.md, so read it first.

## Before you change code

- Check that you're in your owner's area (README → Team workflow). Don't edit files owned by the other person. If a change needs one, say so and stop.
- Work on a branch named `ethan/<topic>` or `esther/<topic>`, never on `main`. main is protected: it needs a PR and a passing `npm test`.
- Run `npm test` before you push.
- Don't change the shared contracts (API response shapes, `lib/insights.js` exports) except by adding to them.

## Never

- Put secrets, phone numbers or message text in code, logs, commits, PRs or chat. Secrets live only in each person's `.env`.
- Commit `data/` (real money records) or `.env`.
- Turn on real iMessage replies or spend money. Real replies need `REAL_REPLIES_ENABLED=true`, and only Ethan runs the live Linq server.

## Codebase map

`graphify-out/GRAPH_REPORT.md` and `graphify-out/graph.json` hold a knowledge graph of the repo. Use them for "where is X / what calls Y" questions before searching by hand. They go stale after big changes, so refresh with `/graphify . --update`.

## Merry Shipmas

The hackathon project is "Its Right there". Each person connects their own agent at https://app.merryshipmas.com/mcp. `.mcp.json` lists the server, and Claude Code asks each of you to approve it. Tracking keys never go in the repo.

## Agent files (remove before final submission)

These files exist only for agents while we build. In the last PR before submission, run:

```bash
git tag agent-history            # keeps the full agent context reachable forever
git push origin agent-history
git rm -r CLAUDE.md .mcp.json .claude .impeccable graphify-out
```

Then remove the "Agent files" block from `.gitignore`, open the PR, and merge it.
