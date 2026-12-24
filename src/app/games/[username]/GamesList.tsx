"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { clearFinished, enqueue, useQueue } from "@/lib/analysis/queue";
import { chesscom } from "@/lib/chesscom";
import type { Color, GameSummary, TimeClass } from "@/lib/core/types";
import { db } from "@/lib/db";
import { localDay } from "@/lib/stats";

type Outcome = "win" | "loss" | "draw";
type View = "cards" | "table";

const PAGE = 40;
const MAX_AUTO_LOADS = 2;
const TIME_CLASSES: TimeClass[] = ["bullet", "blitz", "rapid", "daily"];

function sideOf(g: GameSummary, user: string): Color {
  return g.black.name.toLowerCase() === user.toLowerCase() ? "b" : "w";
}
function outcomeOf(g: GameSummary, c: Color): Outcome {
  if (g.result === "1/2-1/2") return "draw";
  return (g.result === "1-0") === (c === "w") ? "win" : "loss";
}
const fmtDate = (t: number) =>
  new Date(t * 1000).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

const select =
  "rounded-[var(--radius-sm)] border border-line bg-panel px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--focus)]";

export function GamesList() {
  const { username } = useParams<{ username: string }>();
  const [games, setGames] = useState<GameSummary[]>([]);
  const [next, setNext] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [reviewed, setReviewed] = useState<Map<string, number | undefined>>(new Map());
  const [f, setF] = useState<{
    tc: TimeClass | "all";
    color: Color | "any";
    outcome: Outcome | "any";
    rated: boolean;
    q: string;
    /** Local calendar dates, inclusive, "YYYY-MM-DD"; "" = open. */
    from: string;
    to: string;
  }>({
    tc: "all",
    color: "any",
    outcome: "any",
    rated: false,
    q: "",
    from: "",
    to: "",
  });
  const lo = f.from ? localDay(f.from) : undefined;
  const hi = f.to ? localDay(f.to, true) : undefined;
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [view, setView] = useState<View>("cards");
  const queue = useQueue();
  const acRef = useRef<AbortController | null>(null);

  const loadMore = useCallback(
    async (offset: number) => {
      acRef.current?.abort();
      const ac = new AbortController();
      acRef.current = ac;
      setLoading(true);
      setError(undefined);
      try {
        const r = await chesscom.listGames(
          username,
          { limit: PAGE, monthOffset: offset, maxMonths: 2, from: lo, to: hi },
          ac.signal,
        );
        if (ac.signal.aborted) return;
        setGames((g) => {
          const seen = new Set(g.map((x) => x.id));
          return [...g, ...r.games.filter((x) => !seen.has(x.id))].sort(
            (a, b) => b.endTime - a.endTime,
          );
        });
        setNext(r.nextMonthOffset);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      } finally {
        if (!ac.signal.aborted) setLoading(false);
      }
    },
    [username, lo, hi],
  );

  useEffect(() => {
    setGames([]); // eslint-disable-line react-hooks/set-state-in-effect -- reset on username / date range change
    setNext(0);
    void loadMore(0);
    return () => acRef.current?.abort();
  }, [loadMore]);

  // Which games already have a review on this device (+ the user's accuracy in it).
  const doneCount = queue.rows.filter((r) => r.status === "done").length;
  useEffect(() => {
    if (!games.length) return;
    let current = true; // ignore results for a superseded `games` list
    const byId = new Map(games.map((g) => [g.id, g]));
    db()
      .reviews.where("gameId")
      .anyOf([...byId.keys()])
      .toArray()
      .then((rows) => {
        if (!current) return;
        const m = new Map<string, number | undefined>();
        for (const r of rows) {
          const g = byId.get(r.gameId);
          if (g) m.set(r.gameId, r.review.summary[sideOf(g, username)].accuracy);
        }
        setReviewed(m);
      })
      .catch(() => {
        /* IndexedDB unavailable (private mode): show games without reviewed state */
      });
    return () => {
      current = false;
    };
  }, [games, username, doneCount]);

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return games.filter((g) => {
      const c = sideOf(g, username);
      const opp = c === "w" ? g.black : g.white;
      return (
        (f.tc === "all" || g.timeClass === f.tc) &&
        (f.color === "any" || c === f.color) &&
        (f.outcome === "any" || outcomeOf(g, c) === f.outcome) &&
        (!f.rated || g.rated) &&
        (lo === undefined || g.endTime >= lo) &&
        (hi === undefined || g.endTime < hi) &&
        (!q || opp.name.toLowerCase().includes(q))
      );
    });
  }, [games, f, username, lo, hi]);
  const shownCount = shown.length;
  // Dates don't count here: they already limit which months get fetched.
  const filtered =
    f.tc !== "all" || f.color !== "any" || f.outcome !== "any" || f.rated || f.q.trim() !== "";
  const autoLoads = useRef(0);
  useEffect(() => {
    autoLoads.current = 0;
  }, [f]);

  // Infinite scroll: load the next months when the sentinel comes into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    // While filtered, auto-load only if something shows; otherwise a filter matching nothing
    // would page through the whole archive. The "Load older games" button still works.
    if (!el || next === null || loading || error || (filtered && shownCount === 0)) return;
    // With a filter active, a narrow filter could still page through the whole archive:
    // allow a few automatic loads per filter change, then fall back to the button.
    if (filtered && autoLoads.current >= MAX_AUTO_LOADS) return;
    const io = new IntersectionObserver(
      (e) => {
        if (!e[0].isIntersecting) return;
        autoLoads.current++;
        void loadMore(next);
      },
      {
        rootMargin: "400px",
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [next, loading, error, loadMore, shownCount, filtered]);

  const queueErrors = new Map(queue.rows.map((r) => [r.gameId, r.error]));
  const queuedStatus = useMemo(
    () => new Map(queue.rows.map((r) => [r.gameId, r.status])),
    [queue.rows],
  );
  const toAnalyze = shown.filter(
    (g) =>
      g.rules === "chess" &&
      !reviewed.has(g.id) &&
      (!queuedStatus.has(g.id) || queuedStatus.get(g.id) === "error"),
  );
  // Only what is on screen runs: a selected game hidden by a filter waits until it shows again.
  const picked = toAnalyze.filter((g) => selected.has(g.id));
  const batch = picked.length ? picked : toAnalyze;
  const selectable = new Set(toAnalyze.map((g) => g.id));
  const checkbox = (g: GameSummary) => {
    const ok = selectable.has(g.id);
    const opp = sideOf(g, username) === "w" ? g.black : g.white;
    return (
      // Enabled: sits above the card's stretched link, padded so a near miss doesn't open the game.
      <label className={`-m-2 flex p-2 ${ok ? "relative z-10 cursor-pointer" : ""}`}>
        <input
          type="checkbox"
          aria-label={`Select game vs ${opp.name}, ${fmtDate(g.endTime)}`}
          disabled={!ok}
          checked={ok && selected.has(g.id)}
          onChange={(e) => {
            const s = new Set(selected);
            if (e.target.checked) s.add(g.id);
            else s.delete(g.id);
            setSelected(s);
          }}
          className="accent-[var(--accent)] disabled:opacity-40"
        />
      </label>
    );
  };
  const href = (g: GameSummary) =>
    `/review/${encodeURIComponent(g.id)}?u=${encodeURIComponent(username)}&t=${g.endTime}`;

  const status = (g: GameSummary) => {
    if (g.rules !== "chess")
      return <span className="text-fg-faint">{g.rules} · not supported</span>;
    const acc = reviewed.get(g.id);
    if (reviewed.has(g.id))
      return (
        <span className="text-[var(--label-best)]">
          ✓ Reviewed
          {acc !== undefined && (
            <span className="ml-1 font-mono tabular-nums">{acc.toFixed(1)}</span>
          )}
        </span>
      );
    const q = queuedStatus.get(g.id);
    if (q === "running") return <span className="text-accent">Analyzing…</span>;
    if (q === "pending") return <span className="text-fg-dim">Queued</span>;
    if (q === "error")
      return (
        <span className="relative z-10 flex items-center gap-2">
          <span className="text-[var(--danger)]" title={queueErrors.get(g.id)}>
            Failed
          </span>
          <button
            type="button"
            onClick={() => enqueue([g], username)}
            className="underline underline-offset-2 hover:text-fg"
            aria-label={`Retry analysis of game vs ${(sideOf(g, username) === "w" ? g.black : g.white).name}`}
          >
            Retry
          </button>
        </span>
      );
    if (g.accuracies) {
      const a = sideOf(g, username) === "w" ? g.accuracies.white : g.accuracies.black;
      return (
        <span className="text-fg-dim" title="Accuracy reported by chess.com (not ours)">
          <span className="font-mono tabular-nums">{a.toFixed(1)}</span>{" "}
          <span className="text-xs text-fg-faint">chess.com</span>
        </span>
      );
    }
    return <span className="text-fg-faint">Not reviewed</span>;
  };

  const resultChip = (g: GameSummary) => {
    const o = outcomeOf(g, sideOf(g, username));
    const cls =
      o === "win"
        ? "text-[var(--label-best)]"
        : o === "loss"
          ? "text-[var(--label-blunder)]"
          : "text-fg-dim";
    return (
      <span className={`font-mono text-xs font-semibold uppercase ${cls}`}>
        {o === "win" ? "Won" : o === "loss" ? "Lost" : "Draw"}
      </span>
    );
  };

  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const notFound = error && /No chess.com player/.test(error);

  return (
    <>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-wide text-fg-faint uppercase">chess.com</p>
          <h1 className="font-display text-3xl font-bold">{username}</h1>
        </div>
        <Link
          href={`/stats/${encodeURIComponent(username)}`}
          className="text-sm text-fg-dim underline underline-offset-4 hover:text-fg"
        >
          Stats →
        </Link>
      </header>

      {notFound ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border border-line bg-panel p-6">
          <p className="font-medium">No chess.com player called “{username}”.</p>
          <Link
            href="/games"
            className="mt-3 inline-block text-sm text-accent underline underline-offset-4"
          >
            Try another username
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
            <input
              type="search"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value })}
              placeholder="Opponent"
              aria-label="Search opponent"
              className={`${select} w-40`}
            />
            <select
              aria-label="Time control"
              value={f.tc}
              onChange={(e) => setF({ ...f, tc: e.target.value as TimeClass | "all" })}
              className={select}
            >
              <option value="all">All time controls</option>
              {TIME_CLASSES.map((t) => (
                <option key={t} value={t}>
                  {t[0].toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
            <select
              aria-label="Colour"
              value={f.color}
              onChange={(e) => setF({ ...f, color: e.target.value as Color | "any" })}
              className={select}
            >
              <option value="any">Both colours</option>
              <option value="w">As White</option>
              <option value="b">As Black</option>
            </select>
            <select
              aria-label="Result"
              value={f.outcome}
              onChange={(e) => setF({ ...f, outcome: e.target.value as Outcome | "any" })}
              className={select}
            >
              <option value="any">Any result</option>
              <option value="win">Wins</option>
              <option value="loss">Losses</option>
              <option value="draw">Draws</option>
            </select>
            <label className="flex items-center gap-1.5 text-sm text-fg-dim">
              From
              <input
                type="date"
                value={f.from}
                max={f.to || undefined}
                onChange={(e) => setF({ ...f, from: e.target.value })}
                className={select}
              />
            </label>
            <label className="flex items-center gap-1.5 text-sm text-fg-dim">
              To
              <input
                type="date"
                value={f.to}
                min={f.from || undefined}
                onChange={(e) => setF({ ...f, to: e.target.value })}
                className={select}
              />
            </label>
            <label className="flex items-center gap-1.5 text-sm text-fg-dim">
              <input
                type="checkbox"
                checked={f.rated}
                onChange={(e) => setF({ ...f, rated: e.target.checked })}
                className="accent-[var(--accent)]"
              />
              Rated only
            </label>
            <div
              role="radiogroup"
              aria-label="View"
              className="ml-auto inline-flex rounded-[var(--radius-sm)] border border-line p-0.5"
            >
              {(["cards", "table"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={`rounded-[calc(var(--radius-sm)-2px)] px-3 py-1 text-sm capitalize ${view === v ? "bg-panel-2 text-fg" : "text-fg-dim"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius)] border border-line bg-panel px-4 py-3 text-sm">
            <label className="flex items-center gap-1.5 text-fg-dim">
              <input
                type="checkbox"
                disabled={!toAnalyze.length}
                checked={picked.length > 0 && picked.length === toAnalyze.length}
                ref={(el) => {
                  if (el) el.indeterminate = picked.length > 0 && picked.length < toAnalyze.length;
                }}
                onChange={(e) =>
                  setSelected(new Set(e.target.checked ? toAnalyze.map((g) => g.id) : []))
                }
                className="accent-[var(--accent)] disabled:opacity-40"
              />
              Select all
            </label>
            <span className="text-fg-dim">
              {plural(shown.length, "game")} shown ·{" "}
              {shown.filter((g) => reviewed.has(g.id)).length} reviewed
            </span>
            {queue.rows.some((r) => r.status === "done" || r.status === "error") && (
              <button
                type="button"
                onClick={clearFinished}
                className="text-fg-faint underline underline-offset-2 hover:text-fg"
              >
                Clear finished from queue
              </button>
            )}
            <button
              type="button"
              disabled={!toAnalyze.length}
              onClick={() => {
                void enqueue(batch, username);
                setSelected(new Set());
              }}
              className="ml-auto rounded-[var(--radius-sm)] bg-accent px-3 py-1.5 font-medium text-[var(--accent-fg)] disabled:opacity-40"
            >
              {picked.length ? "Analyze selected" : "Analyze all shown"}
              {batch.length ? ` (${batch.length})` : ""}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-center gap-3 rounded-[var(--radius)] border border-line bg-panel p-4 text-sm"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => loadMore(next ?? 0)}
                className="ml-auto underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          )}

          {view === "cards" ? (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {shown.map((g) => {
                const c = sideOf(g, username);
                const opp = c === "w" ? g.black : g.white;
                const ok = g.rules === "chess";
                return (
                  <li
                    key={g.id}
                    className={`relative rounded-[var(--radius)] border border-line bg-panel p-4 transition-colors duration-[var(--dur-fast)] ${ok ? "hover:border-line-strong" : "opacity-60"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        {checkbox(g)}
                        <span
                          role="img"
                          aria-label={c === "w" ? "You played White" : "You played Black"}
                          className={`size-3 shrink-0 rounded-sm border border-line-strong ${c === "w" ? "bg-[var(--eval-white)]" : "bg-[var(--eval-black)]"}`}
                        />
                        {ok ? (
                          <Link
                            href={href(g)}
                            className="truncate font-medium after:absolute after:inset-0 hover:text-accent"
                          >
                            vs {opp.name}
                          </Link>
                        ) : (
                          <span className="truncate font-medium">vs {opp.name}</span>
                        )}
                        {opp.rating && (
                          <span className="font-mono text-xs text-fg-dim tabular-nums">
                            {opp.rating}
                          </span>
                        )}
                      </span>
                      {resultChip(g)}
                    </div>
                    <p className="mt-1 truncate text-sm text-fg-dim">
                      {g.openingName ?? g.eco ?? "—"}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-fg-faint capitalize">
                        {g.timeClass} · {fmtDate(g.endTime)}
                      </span>
                      <span className="text-sm">{status(g)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="overflow-x-auto rounded-[var(--radius)] border border-line">
              <table className="w-full text-sm">
                <thead className="bg-panel text-left text-xs text-fg-dim">
                  <tr>
                    <th className="w-8 px-3 py-2">
                      <span className="sr-only">Select</span>
                    </th>
                    <th className="px-3 py-2 font-medium">Opponent</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    <th className="hidden px-3 py-2 font-medium md:table-cell">Opening</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="hidden px-3 py-2 font-medium sm:table-cell">Date</th>
                    <th className="px-3 py-2 font-medium">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {shown.map((g) => {
                    const c = sideOf(g, username);
                    const opp = c === "w" ? g.black : g.white;
                    return (
                      <tr
                        key={g.id}
                        className={g.rules === "chess" ? "hover:bg-panel" : "opacity-60"}
                      >
                        <td className="px-3 py-2">{checkbox(g)}</td>
                        <td className="px-3 py-2">
                          <span className="flex items-center gap-2">
                            <span
                              role="img"
                              aria-label={c === "w" ? "White" : "Black"}
                              className={`size-2.5 shrink-0 rounded-sm border border-line-strong ${c === "w" ? "bg-[var(--eval-white)]" : "bg-[var(--eval-black)]"}`}
                            />
                            {g.rules === "chess" ? (
                              <Link href={href(g)} className="hover:text-accent hover:underline">
                                {opp.name}
                              </Link>
                            ) : (
                              opp.name
                            )}
                            <span className="font-mono text-xs text-fg-faint">{opp.rating}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2">{resultChip(g)}</td>
                        <td className="hidden max-w-64 truncate px-3 py-2 text-fg-dim md:table-cell">
                          {g.openingName ?? g.eco ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-fg-dim capitalize">{g.timeClass}</td>
                        <td className="hidden px-3 py-2 text-fg-dim sm:table-cell">
                          {fmtDate(g.endTime)}
                        </td>
                        <td className="px-3 py-2">{status(g)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {loading && (
            <ul
              className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
              aria-busy="true"
              aria-label="Loading games"
            >
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="h-28 animate-pulse rounded-[var(--radius)] bg-panel" />
              ))}
            </ul>
          )}
          {!loading && !error && games.length > 0 && shown.length === 0 && (
            <p className="py-8 text-center text-fg-dim">No games match these filters.</p>
          )}
          {!loading && !error && games.length === 0 && next === null && (
            <p className="py-8 text-center text-fg-dim">
              {f.from || f.to
                ? "No games match these filters."
                : "No public games found for this player."}
            </p>
          )}
          <div ref={sentinel} className="h-8" />
          {next !== null && !loading && !error && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => loadMore(next)}
                className="rounded-[var(--radius-sm)] border border-line px-4 py-2 text-sm hover:bg-panel-2"
              >
                Load older games
              </button>
            </div>
          )}
          <p role="status" className="sr-only">
            {loading ? "Loading games" : `${plural(shown.length, "game")} shown`}
          </p>
        </>
      )}
    </>
  );
}
