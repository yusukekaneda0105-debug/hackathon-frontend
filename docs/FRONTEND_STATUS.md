# Frontend repository status

Updated: 2026-12-03

- Repository: https://github.com/yusukekaneda0105-debug/hackathon-frontend
- Default branch: main
- Stack: React + TypeScript + Vite.
- Current source includes a feed/post/profile UI, Firebase Auth code, and WebSocket calls. This is not yet the student reuse marketplace.
- Product/API contract: ../hackathon-ai-backend/docs/PROJECT_SPEC.md
- Current verified feature status: no hackathon product listing or purchase flow has been confirmed.
- Vercel project linkage, production URL, branch, root directory, and env vars have not been verified from this repository snapshot.

Next:
1. Open this repo and ../hackathon-ai-backend together in VS Code.
2. Verify git status before editing.
3. Confirm the Vercel project deployment source and preserve it while replacing the app behavior.
4. Build only against the API contract in the canonical spec.

## Work branch prepared
- Branch: feat/marketplace-shell (not merged, not deployed).
- Replaces src/App.tsx, src/App.css, src/main.tsx, and index.html on that branch. Adds a sample marketplace UI, local filtering/search, and a product detail modal.
- Mock data only. Authentication, product API, purchase, price estimate, and clustering are not connected.
- Build/lint has not been run. Review this branch in VS Code before merging.
