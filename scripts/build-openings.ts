// NOTE: after regenerating public/data/openings.json, bump CLASSIFIER_VERSION (cached reviews embed book labels).
// Builds public/data/openings.json from the lichess-org/chess-openings dataset (CC0).
// Every position along every named line is indexed by EPD (FEN without move counters) so
// transpositions match. Value: [eco, name] for named positions, 0 for in-book intermediates.
// Usage: node scripts/build-openings.ts   (output is committed; rerun to refresh)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Chess } from "chess.js";

const COMMIT = "48a8c0e733facfdc9a3723fe882e51ec28014074";
const base = `https://raw.githubusercontent.com/lichess-org/chess-openings/${COMMIT}`;
const epd = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

const index: Record<string, [string, string] | 0> = {};
let lines = 0;
for (const f of ["a", "b", "c", "d", "e"]) {
  const res = await fetch(`${base}/${f}.tsv`);
  if (!res.ok) throw new Error(`${f}.tsv: HTTP ${res.status}`);
  const rows = (await res.text()).trim().split("\n").slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split("\t");
    const chess = new Chess();
    chess.loadPgn(pgn);
    const replay = new Chess();
    for (const san of chess.history()) {
      replay.move(san);
      const k = epd(replay.fen());
      if (!(k in index)) index[k] = 0;
    }
    const k = epd(replay.fen());
    // Prefer the shortest (most general) name when several lines reach the same position.
    const cur = index[k];
    if (!cur || name.length < cur[1].length) index[k] = [eco, name];
    lines++;
  }
}
const out = join(import.meta.dirname, "..", "public", "data", "openings.json");
writeFileSync(out, JSON.stringify(index));
console.log(`openings: ${lines} lines, ${Object.keys(index).length} positions → ${out}`);
