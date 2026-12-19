# Kibitz

Free, self-owned chess game review. Enter a chess.com username, pick a finished game, get move labels, accuracy (overall and by phase), an eval graph and key moments. Stockfish runs as WebAssembly **in your browser**: no server engine, no account, no tracking.

> Work in progress. See [`docs/spec.md`](docs/spec.md) and [`docs/plan.md`](docs/plan.md).

## Scripts

| Command                        | What                                                               |
| ------------------------------ | ------------------------------------------------------------------ |
| `pnpm dev`                     | Dev server                                                         |
| `pnpm build` / `pnpm start`    | Production build / serve                                           |
| `pnpm typecheck`               | `next typegen` + `tsc --noEmit`                                    |
| `pnpm lint`                    | ESLint                                                             |
| `pnpm test`                    | Unit tests (Vitest)                                                |
| `pnpm test:e2e`                | E2E (Playwright; run `pnpm exec playwright install chromium` once) |
| `pnpm format` / `format:check` | Prettier                                                           |

Requires Node 24 (`.nvmrc`) and pnpm.

## Deploying

Vercel, production domain `kibitz.adityasawant.dev`. **Only `main` deploys** — `vercel.json` disables every other branch and its `ignoreCommand` skips any non-`main` build as a second guard.

Verify once after connecting the repo:

1. In Vercel project settings, Production Branch is `main`.
2. Push a throwaway branch: `git switch -c test/no-deploy && git push -u origin test/no-deploy`.
3. Confirm Vercel shows no deployment for it, then delete the branch.

Env vars (optional, see `.env.example`): `NEXT_PUBLIC_APP_URL`, `CHESSCOM_CONTACT`.

## Fair play

Kibitz is for **post-game** review only. Don't use engine assistance during live games. The browser extension is built so engine code cannot load while a game is in progress (spec §9.2).

## License

GPL-3.0 (see `LICENSE`). Powered by Stockfish (GPLv3). Not affiliated with chess.com or Lumi Chess.
