"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { chesscom } from "@/lib/chesscom";
import type { GameSummary } from "@/lib/core/types";

export function GamesList() {
  const { username } = useParams<{ username: string }>();
  const [state, setState] = useState<{ games?: GameSummary[]; error?: string }>({});

  useEffect(() => {
    const ac = new AbortController();
    chesscom
      .listGames(username, { limit: 30 }, ac.signal)
      .then(({ games }) => setState({ games }))
      .catch((e: Error) => e.name !== "AbortError" && setState({ error: e.message }));
    return () => ac.abort();
  }, [username]);

  return (
    <>
      <h1 className="font-display mb-4 text-3xl font-bold">{username}</h1>
      {state.error && <p role="alert">{state.error}</p>}
      {!state.games && !state.error && (
        <p role="status" className="text-fg-dim">
          Loading games…
        </p>
      )}
      <ul className="divide-line divide-y">
        {state.games?.map((g) => (
          <li
            key={g.id}
            aria-disabled={g.rules !== "chess" || undefined}
            className={`flex justify-between gap-4 py-2 font-mono text-sm ${g.rules !== "chess" ? "opacity-50" : ""}`}
          >
            <span>
              {g.white.name} vs {g.black.name}
            </span>
            <span className="text-fg-dim">
              {g.result} · {g.timeClass} · {g.rules === "chess" ? "" : `${g.rules} (unsupported)`}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
