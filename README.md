# 学生向けリユースフリマ — Frontend

UTTC AIコースの個人開発プロジェクトです。教科書・参考書・電卓・PC周辺機器などを学生間で売買し、出品時の価格目安と類似商品の提示を行います。

## Stack
- React + TypeScript + Vite
- Firebase Authentication (existing setup; confirm before reuse)
- Python API: see ../hackathon-ai-backend/docs/PROJECT_SPEC.md
- Deployment target: Vercel

## Start locally
1. Install Node.js LTS.
2. Copy .env.example to .env if it exists, then fill only approved frontend configuration values.
3. Run npm install.
4. Run npm run dev.

Never commit .env or secrets. Keep organizer-provided API keys out of the frontend bundle; Gemini requests must go through the backend.

## Agent context
Read AGENTS.md and docs/FRONTEND_STATUS.md here, plus the canonical product specification and progress notes in the sibling hackathon-ai-backend repository. Keep both repositories open in the same VS Code workspace.

## Deadline
Form deadline: 2026-12-09 (Wed) 23:59 JST. Demo Day: 2026-12-12.
