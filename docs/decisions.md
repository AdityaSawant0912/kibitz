# Decisions

One line each: decision — why.

- Only `main` deploys, two layers: `vercel.json` `git.deploymentEnabled` (`main: true`, `**: false`; one matching `true` is enough, so `main` wins) plus `ignoreCommand` that exits 0 (skip) when `VERCEL_GIT_COMMIT_REF` is set and not `main` — belt and braces in case one layer is ignored or misconfigured.
- License GPL-3.0 — Stockfish (bundled as WASM) is GPLv3; repo must stay public/compliant.
- Next.js 16.5.3 from `create-next-app` (App Router, Turbopack, `cacheComponents`, `partialPrefetching` kept as scaffolded) — latest stable at bootstrap.
- Node 24 (`.nvmrc`) and pnpm 11 (`packageManager`) — current LTS / installed toolchain.
- Production domain `https://kibitz.adityasawant.dev` — default for `NEXT_PUBLIC_APP_URL` (metadata base, extension default app domain; spec §15.8).
- `typecheck` runs `next typegen` first — global route types (`LayoutProps`) are generated, not committed.
- `AGENTS.md` committed — `next dev` re-creates it; committing keeps tree clean.
- Favicon reused from owner's portfolio (`R:/adityasawant`, same file as optimus) — owner request; replaces Next default.
