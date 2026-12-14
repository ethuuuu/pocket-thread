@AGENTS.md

# Claude Code's role here: planning

Ethan and Esther build with Codex. Claude Code plans, so Codex has something exact to build from:

- Write each plan to `plans/YYYY-MM-DD-<topic>.md`, so Codex reads a file instead of chat history.
- A plan names the owner (Ethan or Esther), the branch (`ethan/<topic>` or `esther/<topic>`) and the exact files to change, all inside that owner's area. It ends with a checklist of steps and the tests to add or update.
- Check each plan against AGENTS.md: ownership, API contracts and safety rules.
- Don't implement unless asked. If asked, follow AGENTS.md exactly like Codex would.
- Commit the plan on its own branch and PR, or hand it to whoever runs Codex.
