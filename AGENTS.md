# Frontend instructions for Codex and Claude Code

Before editing, read this file and the canonical product spec in the sibling repo: ../hackathon-ai-backend/docs/PROJECT_SPEC.md. Also read ../hackathon-ai-backend/docs/PROGRESS.md and docs/FRONTEND_STATUS.md. If these repositories are not side by side, ask the user to open both in one VS Code workspace or fetch the spec before coding.

- This is the React + TypeScript + Vite frontend for the UTTC AI-course student reuse marketplace.
- Existing source currently contains a feed/post UI and WebSocket integration. Inspect before editing. Keep useful Firebase Authentication setup if compatible, but do not assume the old feed, tweet, or WebSocket features belong in the marketplace.
- The agreed MVP: auth, product list/detail, create listing with price estimate, similar products, simulated purchase. Use JSON HTTPS calls to the Python API.
- Do one assigned feature at a time and use a focused branch. Do not overlap another agent editing the same files.
- Keep the existing Vercel project/build setup unless a concrete issue requires a change. Confirm its root directory and deployed branch before changing deployment settings.
- Never commit .env, API keys, Firebase private keys, or service-account files. Use placeholder examples only. Never use personal billing/API keys.
- Keep the interface simple and demo-ready. Do not add cart, chat, reviews, student verification, or other extras until mandatory flows work.
- On completion report changed files, behavior, verification, unresolved issues, and branch/commit.


First agent prompts and task boundaries: https://github.com/yusukekaneda0105-debug/hackathon-ai-backend/blob/main/docs/AGENT_HANDOFF.md
