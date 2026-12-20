// Calibration harness (spec §15.4): our accuracy vs chess.com's `accuracies` field.
// Run: pnpm calibrate            (CAL_USER=<name> to pick the player, default "hikaru")
// Writes docs/calibration.md and tests/fixtures/calibration/candidates.json (games with
// brilliant/great/miss labels, for golden fixtures).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "vitest";
import { createClient } from "@/lib/chesscom/client";
import { CLASSIFIER_VERSION } from "@/lib/core/config";
import { parsePgn } from "@/lib/core/pgn";
import { buildReview, LABELS } from "@/lib/core/review";
import type { Label } from "@/lib/core/types";
import { analyzeGame } from "@/lib/engine/analyzeGame";
import { EnginePool } from "@/lib/engine/pool";
import { nodePort } from "./nodePort";

const root = join(import.meta.dirname, "..", "..");
const enabled = process.env.npm_lifecycle_event === "calibrate" || !!process.env.CALIBRATE;

test.runIf(enabled)("calibrate vs chess.com accuracies", { timeout: 3_600_000 }, async () => {
  const user = process.env.CAL_USER ?? "hikaru";
  const n = Number(process.env.CAL_GAMES ?? 30);
  const depth = Number(process.env.CAL_DEPTH ?? 14);
  const openings = JSON.parse(readFileSync(join(root, "public", "data", "openings.json"), "utf8"));
  const client = createClient({
    fetch: (url, init) =>
      fetch(url, { ...init, headers: { ...init?.headers, "User-Agent": "kibitz-calibrate/1.0" } }),
  });
  const { games } = await client.listGames(user, { limit: n * 2, maxMonths: 3 });
  const picked = games.filter((g) => g.rules === "chess" && g.accuracies && g.pgn).slice(0, n);
  const pool = new EnginePool({
    size: 8,
    createPort: nodePort,
    idleMs: 1000,
    isHidden: () => true,
  });
  const engine = await pool.warm();
  const rows: {
    id: string;
    tc: string;
    ours: [number, number];
    theirs: [number, number];
    plies: number;
  }[] = [];
  const totals = Object.fromEntries(LABELS.map((l) => [l, 0])) as Record<Label, number>;
  const candidates: {
    id: string;
    pgn: string;
    plies: { ply: number; label: Label; san: string }[];
  }[] = [];
  for (const g of picked) {
    const game = parsePgn(g.pgn, { id: g.id, source: "chesscom" });
    const evals = await analyzeGame(pool, game, { depth, multipv: 2 });
    const r = buildReview({
      game,
      evals,
      engine: { name: engine, version: "cal" },
      settings: { depth, multipv: 2 },
      openings,
    });
    if (r.summary.w.accuracy === undefined || r.summary.b.accuracy === undefined) continue;
    rows.push({
      id: g.id,
      tc: g.timeClass,
      ours: [r.summary.w.accuracy, r.summary.b.accuracy],
      theirs: [g.accuracies!.white, g.accuracies!.black],
      plies: game.plies.length,
    });
    for (const m of r.moves) totals[m.label]++;
    const special = r.moves.filter((m) => ["brilliant", "great", "miss"].includes(m.label));
    if (special.length)
      candidates.push({
        id: g.id,
        pgn: g.pgn,
        plies: special.map((m) => ({ ply: m.ply, label: m.label, san: m.san })),
      });
    console.log(g.id, rows.at(-1));
  }
  pool.terminate();

  const diffs = rows.flatMap((r) => [r.ours[0] - r.theirs[0], r.ours[1] - r.theirs[1]]);
  const mae = diffs.reduce((s, d) => s + Math.abs(d), 0) / diffs.length;
  const bias = diffs.reduce((s, d) => s + d, 0) / diffs.length;
  const within5 = diffs.filter((d) => Math.abs(d) <= 5).length / diffs.length;
  const ranks = (xs: number[]) => {
    const idx = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
    const out = new Array<number>(xs.length);
    idx.forEach(([, i], r) => (out[i] = r));
    return out;
  };
  const ours = rows.flatMap((r) => r.ours);
  const theirs = rows.flatMap((r) => r.theirs);
  const ro = ranks(ours);
  const rt = ranks(theirs);
  const nn = ours.length;
  const spearman = 1 - (6 * ro.reduce((s, r, i) => s + (r - rt[i]) ** 2, 0)) / (nn * (nn * nn - 1));
  const totalMoves = Object.values(totals).reduce((s, v) => s + v, 0);

  const md = `# Calibration

Our accuracy vs chess.com's own \`accuracies\` field (Published-Data API), same games.

- Player: \`${user}\` (public games; the owner's username can be used with \`CAL_USER=<name> pnpm calibrate\`)
- Games: ${rows.length} standard games, ${nn} player-accuracies, newest first
- Engine: ${engine}, depth ${depth}, MultiPV 2 · classifier v${CLASSIFIER_VERSION}
- Date: ${new Date().toISOString().slice(0, 10)}

## Accuracy agreement

| Metric | Value |
| --- | --- |
| Mean absolute difference | ${mae.toFixed(1)} points |
| Mean signed difference (ours − chess.com) | ${bias >= 0 ? "+" : ""}${bias.toFixed(1)} points |
| Within ±5 points | ${(within5 * 100).toFixed(0)}% |
| Rank correlation (Spearman) | ${spearman.toFixed(2)} |

Our accuracy uses the published Lichess method (volatility-weighted + harmonic mean of per-move
accuracy); chess.com's formula is not public. Expect differences of a few points, larger in short
or one-sided games. We do not claim the numbers are identical.

## Label distribution (all moves)

| Label | Count | Share |
| --- | --- | --- |
${LABELS.map((l) => `| ${l} | ${totals[l]} | ${((totals[l] / totalMoves) * 100).toFixed(1)}% |`).join("\n")}

## Per game

| Game | Class | Plies | White ours / chess.com | Black ours / chess.com |
| --- | --- | --- | --- | --- |
${rows.map((r) => `| ${r.id} | ${r.tc} | ${r.plies} | ${r.ours[0].toFixed(1)} / ${r.theirs[0].toFixed(1)} | ${r.ours[1].toFixed(1)} / ${r.theirs[1].toFixed(1)} |`).join("\n")}
`;
  writeFileSync(join(root, "docs", "calibration.md"), md);
  mkdirSync(join(root, "tests", "fixtures", "calibration"), { recursive: true });
  writeFileSync(
    join(root, "tests", "fixtures", "calibration", "candidates.json"),
    JSON.stringify(candidates, null, 1),
  );
  console.log({ mae, bias, within5, spearman, totals });
});
