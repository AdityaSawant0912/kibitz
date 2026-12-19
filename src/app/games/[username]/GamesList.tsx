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

  if (state.error) return <p role="alert">{state.error}</p>;
  if (!state.games) return <p className="text-fg-dim">Loading games…</p>;
  return (
    <>
      <h1 className="font-display mb-4 text-3xl font-bold">{username}</h1>
      <ul className="divide-line divide-y">
        {state.games.map((g) => (
          <li key={g.id} className="flex justify-between gap-4 py-2 font-mono text-sm">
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
