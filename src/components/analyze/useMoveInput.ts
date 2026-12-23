"use client";
// Playing moves on a board (Analyze and Review): selection, drag, promotion choice, legality.
// Spread `overlay` into SquareOverlay, `promotion` into PromotionPicker, `dragging` → Board `hide`.
import { Chess, type Move, type Square } from "chess.js";
import { useMemo, useState } from "react";

interface Input {
  /** Position this input belongs to; any other position voids it. */
  fen: string | null;
  selected?: string;
  dragging?: string;
  /** A promotion waiting for its piece choice. */
  promo?: { from: string; to: string; dropped: boolean };
}

/**
 * `fen` null = moves disabled. `onMove` gets legal moves only; `dropped`: the piece was dragged
 * there, so it lands without sliding.
 */
export function useMoveInput(fen: string | null, onMove: (mv: Move, dropped: boolean) => void) {
  const chess = useMemo(() => (fen ? new Chess(fen) : null), [fen]);
  const [state, setState] = useState<Input>({ fen });
  if (state.fen !== fen) setState({ fen }); // position changed: start over
  const { selected, dragging, promo } = state;

  const movesFrom = (sq: string) => chess?.moves({ square: sq as Square, verbose: true }) ?? [];
  const canMove = (sq: string) => !!chess && chess.get(sq as Square)?.color === chess.turn();
  const targets = selected ? new Set<string>(movesFrom(selected).map((m) => m.to)) : undefined;

  const play = (from: string, to: string, dropped: boolean, promotion?: string) => {
    const options = movesFrom(from).filter((m) => m.to === to);
    // Ask which piece first.
    if (options[0]?.promotion && !promotion) return setState({ fen, promo: { from, to, dropped } });
    setState({ fen });
    const mv = options.find((m) => m.promotion === promotion);
    if (mv) onMove(mv, dropped);
  };

  return {
    dragging,
    overlay: {
      selected,
      targets,
      onSquare: (sq: string) => {
        if (selected && targets?.has(sq)) play(selected, sq, false);
        else setState({ fen, selected: canMove(sq) && sq !== selected ? sq : undefined });
      },
      canDrag: canMove,
      // Selecting too shows the legal targets while dragging.
      onDragStart: (sq: string) => setState({ fen, selected: sq, dragging: sq }),
      onDragEnd: () => setState((s) => ({ ...s, dragging: undefined })),
      onDrag: (from: string, to: string) => play(from, to, true),
    },
    promotion: promo &&
      chess && {
        color: chess.turn(),
        onPick: (piece: string) => play(promo.from, promo.to, promo.dropped, piece),
        onCancel: () => setState({ fen }),
      },
  };
}
