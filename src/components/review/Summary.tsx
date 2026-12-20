import type { Color, GameReview, Label, ParsedGame, Phase } from "@/lib/core/types";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { AccuracyRing } from "./AccuracyRing";
import { fmtAcc } from "./format";

const TALLY: Label[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
];
const PHASES: Phase[] = ["opening", "middlegame", "endgame"];

export function Summary({
  review,
  game,
  graph,
}: {
  review?: GameReview;
  game: ParsedGame;
  /** Compact eval graph, shown under the accuracy cards. */
  graph?: React.ReactNode;
}) {
  const side = (c: Color) => (c === "w" ? game.white : game.black);
  const s = review?.summary;
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3">
        {(["w", "b"] as const).map((c) => (
          <div
            key={c}
            className="flex flex-col items-center gap-1 rounded-[var(--radius)] bg-panel-2 p-3"
          >
            <span className="flex max-w-full items-center gap-1.5 truncate text-sm font-medium">
              <span
                aria-hidden
                className={`inline-block size-2.5 shrink-0 rounded-full border border-line-strong ${c === "w" ? "bg-[var(--eval-white)]" : "bg-[var(--eval-black)]"}`}
              />
              <span className="truncate">{side(c).name}</span>
            </span>
            <AccuracyRing value={s?.[c].accuracy} label={`${side(c).name} accuracy`} />
            <span className="text-xs text-fg-dim">Accuracy</span>
            <dl className="mt-1 grid w-full grid-cols-2 gap-x-2 font-mono text-xs tabular-nums">
              <dt className="text-fg-faint">ACPL</dt>
              <dd className="text-right">
                {s?.[c].acpl === undefined ? "—" : Math.round(s[c].acpl!)}
              </dd>
              <dt className="text-fg-faint" title="Rough estimate from accuracy, not a rating">
                Est.
              </dt>
              <dd className="text-right">{s?.[c].estimatedRating ?? "—"}</dd>
            </dl>
          </div>
        ))}
      </div>

      {graph}

      <section aria-labelledby="phase-h">
        <h3 id="phase-h" className="mb-2 text-xs font-semibold tracking-wide text-fg-dim uppercase">
          Accuracy by phase
        </h3>
        <table className="w-full text-sm">
          <thead className="sr-only">
            <tr>
              <th>Phase</th>
              <th>{game.white.name}</th>
              <th>{game.black.name}</th>
            </tr>
          </thead>
          <tbody>
            {PHASES.map((ph) => (
              <tr key={ph} className="h-8">
                <th scope="row" className="w-24 text-left font-normal capitalize text-fg-dim">
                  {ph}
                </th>
                {(["w", "b"] as const).map((c) => {
                  const v = s?.[c].accuracyByPhase[ph];
                  return (
                    <td key={c} className="px-1">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2">
                          <div
                            className="h-full rounded-full bg-accent transition-[width] duration-[var(--dur-slow)]"
                            style={{ width: `${v ?? 0}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs tabular-nums">
                          {fmtAcc(v)}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="tally-h">
        <h3 id="tally-h" className="mb-2 text-xs font-semibold tracking-wide text-fg-dim uppercase">
          Moves
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-fg-faint">
              <th className="text-left font-normal">
                <span className="sr-only">Label</span>
              </th>
              <th className="w-14 text-right font-normal">White</th>
              <th className="w-14 text-right font-normal">Black</th>
            </tr>
          </thead>
          <tbody>
            {TALLY.map((l) => (
              <tr key={l} className="h-7">
                <th scope="row" className="text-left font-normal">
                  <span className="flex items-center gap-2">
                    <LabelGlyph label={l} size={18} />
                    {LABEL_META[l].name}
                  </span>
                </th>
                {(["w", "b"] as const).map((c) => (
                  <td
                    key={c}
                    className="text-right font-mono tabular-nums"
                    style={{ color: s?.[c].counts[l] ? `var(--label-${l})` : "var(--fg-faint)" }}
                  >
                    {s ? s[c].counts[l] : "·"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
