# Performance

## Engine build

- npm `stockfish@19.0.2` (pinned in `package.json` and `src/lib/engine/version.ts`; `scripts/copy-engine.ts` fails the build if they drift).
- Flavour: **Stockfish 19 Lite WASM, single-threaded** (`stockfish-19-lite-single.js` + `.wasm`, ≈ 1.9 MB). Reports `id name Stockfish 19 Lite WASM`.
- Why: runs without cross-origin isolation (no COOP/COEP, no SharedArrayBuffer), so it works on plain Vercel static hosting and in MV3 extension pages. The full net is ≈ 94 MB, too slow to download for a web app.
- Layout: copied on `postinstall`/`prebuild` to `public/engine/<version>/`. The worker JS looks for the `.wasm` next to itself (same basename). Served with `Cache-Control: immutable` (safe because the path is versioned) and `Content-Type: application/wasm`.
- Works in: Next.js page as `new Worker(url)` (verified in Brave, see below). Node (tests) as a child process (`tests/engine/nodePort.ts`); in-process loading under Vitest worker threads trips Emscripten's environment detection.

## Benchmark (`/dev/bench`)

Fixture: first 80 plies (40 moves) of a public chess.com blitz game → 81 positions, MultiPV 2.

Machine: AMD Ryzen 9 9955HX (16 cores / 32 threads), 15 GB RAM, Windows 11, Brave (Chromium), production build (`next start`). Date: 2026-12-19.

Note: Brave randomizes `navigator.hardwareConcurrency` (fingerprinting protection), so the app's default pool size there is based on a spoofed value; the sweep below sets the size explicitly.

| Preset   | Depth | Workers | Total s  | First result ms | Positions/s |
| -------- | ----- | ------- | -------- | --------------- | ----------- |
| Standard | 16    | 1       | 55.6     | 721             | 1.46        |
| Standard | 16    | 2       | 33.8     | 815             | 2.40        |
| Standard | 16    | 3       | 22.4     | 657             | 3.62        |
| Standard | 16    | 4       | **17.5** | 695             | 4.62        |
| Standard | 16    | 5       | 14.5     | 636             | 5.57        |
| Standard | 16    | 6       | 12.0     | 701             | 6.78        |
| Standard | 16    | 7       | 10.7     | 682             | 7.55        |
| Standard | 16    | 8       | **9.7**  | 739             | 8.37        |
| Fast     | 12    | 6       | 1.5      | 98              | 54.2        |
| Deep     | 20    | 6       | 60.3     | 2256            | 1.34        |

Single-worker speed: ≈ 390–400 kN/s (2 s `movetime` on an opening position).

### vs targets (spec §6.5)

| Target                         | Measured                               |            |
| ------------------------------ | -------------------------------------- | ---------- |
| 40-move game, 4 workers ≤ 20 s | 17.5 s                                 | met        |
| 40-move game, 8 workers ≤ 12 s | 9.7 s                                  | met        |
| Time to first label ≤ 3 s      | ≈ 0.7 s                                | met        |
| 60-move game, 4 workers ≤ 30 s | ≈ 26 s (extrapolated, 1.5 × positions) | likely met |

Caveat: this is a fast desktop-class laptop CPU. A typical 4-core laptop has slower cores, so expect roughly 1.5–2× these times; Standard stays usable there and Fast is always available.

Scaling is near-linear up to ~4 workers, then flattens (hash is per worker; positions are independent).

## Memory

`performance.memory` only sees the page's own JS heap (≈ 7–9 MB during runs); worker heaps are separate and `measureUserAgentSpecificMemory()` needs cross-origin isolation, which we deliberately avoid. Estimate per worker: 16 MB hash + lite net (≈ 2 MB) + WASM runtime → roughly 20–40 MB, far below the spec's pessimistic 250–300 MB. Default pool `clamp(hardwareConcurrency − 1, 1, 8)` therefore stays well under the 1.5 GB budget (8 × 40 MB ≈ 320 MB).

## Tuning decisions

- Defaults kept: Standard = depth 16, MultiPV 2, Hash 16 MB, pool `clamp(hc − 1, 1, 8)`. Targets are met without tuning.
- Watchdog: 15 s per position (`DEFAULT_TIMEOUT_MS`, applied by `analyzeGame`); cut-off evals are cached, and marked degraded only below depth 16.

## Lighthouse (Phase 8, 2026-12-19)

Lighthouse 12, local production build (`pnpm build && pnpm start`), headless Chromium.

| Page       | Desktop perf / a11y / BP / SEO | Mobile perf / a11y / BP / SEO |
| ---------- | ------------------------------ | ----------------------------- |
| `/`        | 100 / 100 / 100 / 100          | 88 / 100 / 100 / 100          |
| `/games`   | 100 / 100 / 100 / 100          | 89 / 100 / 100 / 100          |
| `/analyze` | 100 / 100 / 100 / 100          | 87 / 100 / 100 / 100          |
| `/stats`   | 100 / 100 / 100 / 100          | 89 / 100 / 100 / 100          |
| `/privacy` | —                              | 90 / 100 / 100 / 100          |

- No engine, worker or WASM request on any of these pages: Stockfish loads only when analysis
  starts. Charts are hand-written SVG (no chart library).
- Mobile performance is held below 90 by simulated LCP (slow 4G + 4× CPU) over ~225 KB of
  framework JS (React + Next runtime); observed LCP is 0.7 s and CLS 0. Only the body font is
  preloaded now (headings and mono swap in), which took the landing from 85 to 88.
