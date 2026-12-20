"use client";
// Landing hero: Morphy's Opera Game finish (1858, public domain) with label badges popping in.
// FENs are precomputed so this page ships no chess logic. Pauses under reduced motion.
import { useEffect, useState } from "react";
import { Board } from "@/components/board/Board";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import type { Label } from "@/lib/core/types";

const START = "r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R";
const SEQ: { fen: string; uci: string; san: string; label?: Label; no: string }[] = [
  { fen: "r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R", uci: "e1c1", san: "O-O-O", no: "12." },
  { fen: "3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R", uci: "a8d8", san: "Rd8", no: "12…" },
  {
    fen: "3rkb1r/p2Rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R",
    uci: "d1d7",
    san: "Rxd7",
    label: "brilliant",
    no: "13.",
  },
  { fen: "4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R", uci: "d8d7", san: "Rxd7", no: "13…" },
  {
    fen: "4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4",
    uci: "h1d1",
    san: "Rd1",
    label: "great",
    no: "14.",
  },
  { fen: "4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4", uci: "e7e6", san: "Qe6", no: "14…" },
  { fen: "4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4", uci: "b5d7", san: "Bxd7+", no: "15." },
  { fen: "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4", uci: "f6d7", san: "Nxd7", no: "15…" },
  {
    fen: "1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4",
    uci: "b3b8",
    san: "Qb8+",
    label: "brilliant",
    no: "16.",
  },
  {
    fen: "1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4",
    uci: "d7b8",
    san: "Nxb8",
    label: "forced",
    no: "16…",
  },
  {
    fen: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5",
    uci: "d1d8",
    san: "Rd8#",
    label: "best",
    no: "17.",
  },
];

export function DemoBoard() {
  const [i, setI] = useState(-1);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setI(8); // eslint-disable-line react-hooks/set-state-in-effect -- static frame: the queen sac
      setPaused(true);
      return;
    }
  }, []);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(
      () => setI((x) => (x + 1 >= SEQ.length + 2 ? -1 : x + 1)),
      i === SEQ.length - 1 ? 2600 : 1300,
    );
    return () => clearTimeout(t);
  }, [i, paused]);
  const step = SEQ[Math.min(i, SEQ.length - 1)];
  const cur = i < 0 ? undefined : step;
  return (
    <figure className="w-full">
      <div className="overflow-hidden rounded-[var(--radius)] shadow-[var(--shadow)] ring-1 ring-line">
        <Board
          fen={cur?.fen ?? START}
          lastMove={cur ? { from: cur.uci.slice(0, 2), to: cur.uci.slice(2, 4) } : undefined}
          badge={cur?.label ? { square: cur.uci.slice(2, 4), label: cur.label } : undefined}
          label="Demo: Morphy's Opera Game, 1858, final moves"
        />
      </div>
      <figcaption className="mt-3 flex min-h-8 items-center gap-2 text-sm text-fg-dim">
        {cur ? (
          <>
            {cur.label && <LabelGlyph label={cur.label} size={20} />}
            <span className="font-mono text-fg tabular-nums">
              {cur.no} {cur.san}
            </span>
            {cur.label && (
              <span style={{ color: `var(--label-${cur.label})` }}>
                {LABEL_META[cur.label].name}
              </span>
            )}
          </>
        ) : (
          <span>Morphy vs the Duke &amp; the Count, Paris 1858</span>
        )}
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="ml-auto rounded-[var(--radius-sm)] px-2 py-1 text-xs text-fg-faint hover:text-fg"
          aria-label="Pause demo animation"
          aria-pressed={paused}
        >
          <span aria-hidden="true">{paused ? "Play" : "Pause"}</span>
        </button>
      </figcaption>
    </figure>
  );
}
