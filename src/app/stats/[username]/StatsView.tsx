"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { LABEL_META, LabelGlyph } from "@/components/labels/LabelGlyph";
import { BarList, ChartCard, TrendChart } from "@/components/stats/charts";
import type { Label, TimeClass } from "@/lib/core/types";
import { db } from "@/lib/db";
import {
  bestWorst,
  clockBuckets,
  collect,
  filterGames,
  labelDistribution,
  openings,
  phaseWeakness,
  summarize,
  trend,
  type StatsFilter,
  type StatsGame,
} from "@/lib/stats";

const MIN_GAMES = 5;
const OPENINGS_SHOWN = 15;
const WINDOW = 10;
const LABEL_ORDER = Object.keys(LABEL_META) as Label[];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const f1 = (v?: number) => (v === undefined ? "—" : v.toFixed(1));
const fmtDate = (t: number) =>
  !t
    ? "date unknown" // PGN imports without a Date header
    : new Date(t * 1000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
const select =
  "rounded-[var(--radius-sm)] border border-line bg-panel px-2 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--focus)]";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[var(--radius)] border border-line bg-panel p-4">
      <p className="text-xs text-fg-dim">{label}</p>
      <p className="font-display mt-1 text-3xl font-bold tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-fg-faint">{sub}</p>}
    </div>
  );
}

function GameLinks({ title, games }: { title: string; games: StatsGame[] }) {
  return (
    <section className="rounded-[var(--radius-lg)] border border-line bg-panel p-4">
      <h2 className="font-display mb-2 font-semibold">{title}</h2>
      <ol className="flex flex-col">
        {games.map((g) => (
          <li key={g.id}>
            <Link
              href={`/review/${encodeURIComponent(g.id)}`}
              className="flex items-center gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-sm hover:bg-panel-2"
            >
              <span className="w-12 font-mono font-semibold tabular-nums">{f1(g.accuracy)}</span>
              <span className="min-w-0 flex-1 truncate">vs {g.opponent}</span>
              <span className="text-xs text-fg-faint">{fmtDate(g.endTime)}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StatsView() {
  const { username } = useParams<{ username: string }>();
  const [all, setAll] = useState<StatsGame[] | null>(null);
  const [f, setF] = useState<StatsFilter>({
    timeClass: "all",
    color: "any",
    outcome: "any",
    rated: false,
  });

  const [reloadTick, setReloadTick] = useState(0);
  useEffect(() => {
    const on = () => document.visibilityState === "visible" && setReloadTick((t) => t + 1);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  useEffect(() => {
    let alive = true;
    (async () => {
      const database = db();
      // Only this player's games, then only their reviews (not the whole cache).
      const u = username.toLowerCase();
      const games = await database.games
        .filter(
          (g) => g.game.white.name.toLowerCase() === u || g.game.black.name.toLowerCase() === u,
        )
        .toArray();
      const reviews = await database.reviews
        .where("gameId")
        .anyOf(games.map((g) => g.id))
        .toArray();
      const byId = new Map(games.filter((g) => g).map((g) => [g!.id, g!]));
      const rows = reviews.flatMap((r) => {
        const game = byId.get(r.gameId);
        return game ? [{ game, review: r.review }] : [];
      });
      if (alive) setAll(collect(rows, username));
    })().catch(() => alive && setAll([])); // IndexedDB unavailable: show the empty state, not a skeleton forever
    return () => {
      alive = false;
    };
  }, [username, reloadTick]);

  const games = useMemo(() => (all ? filterGames(all, f) : []), [all, f]);
  const d = useMemo(() => {
    const labels = new Map(labelDistribution(games).map((x) => [x.label, x]));
    return {
      s: summarize(games),
      trend: trend(games, WINDOW),
      labels: LABEL_ORDER.filter((l) => labels.has(l)).map((l) => labels.get(l)!),
      phases: phaseWeakness(games),
      openings: openings(games),
      clock: clockBuckets(games),
      bw: bestWorst(games),
    };
  }, [games]);

  const header = (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="font-display grid size-14 place-items-center rounded-full border border-line bg-panel text-xl font-bold uppercase"
        >
          {username.slice(0, 2)}
        </span>
        <div>
          <p className="font-mono text-xs tracking-wide text-fg-faint uppercase">Stats</p>
          <h1 className="font-display text-3xl font-bold">{username}</h1>
          <p className="text-sm text-fg-dim">
            {all === null
              ? "Loading…"
              : `${all.length} analyzed game${all.length === 1 ? "" : "s"} on this device`}
          </p>
        </div>
      </div>
      <Link
        href={`/games/${encodeURIComponent(username)}`}
        className="text-sm text-fg-dim underline underline-offset-4 hover:text-fg"
      >
        Games →
      </Link>
    </header>
  );

  if (all === null)
    return (
      <>
        {header}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-[var(--radius)] bg-panel" />
          ))}
        </div>
      </>
    );

  if (all.length < MIN_GAMES)
    return (
      <>
        {header}
        <div className="rounded-[var(--radius-lg)] border border-line bg-panel p-8 text-center">
          <p className="font-display text-xl font-semibold">
            {all.length
              ? `Only ${all.length} analyzed game${all.length === 1 ? "" : "s"} so far`
              : "No analyzed games yet"}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-fg-dim">
            Stats are computed from reviews stored in this browser. Analyze at least {MIN_GAMES}{" "}
            games to see trends.
          </p>
          <Link
            href={`/games/${encodeURIComponent(username)}`}
            className="mt-5 inline-block rounded-[var(--radius-sm)] bg-accent px-4 py-2 text-sm font-medium text-[var(--accent-fg)]"
          >
            Analyze games
          </Link>
        </div>
      </>
    );

  const s = d.s;
  return (
    <>
      {header}
      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
        <select
          aria-label="Time control"
          value={f.timeClass}
          onChange={(e) => setF({ ...f, timeClass: e.target.value as TimeClass | "all" })}
          className={select}
        >
          <option value="all">All time controls</option>
          {(["bullet", "blitz", "rapid", "daily"] as const).map((t) => (
            <option key={t} value={t}>
              {cap(t)}
            </option>
          ))}
        </select>
        <select
          aria-label="Colour"
          value={f.color}
          onChange={(e) => setF({ ...f, color: e.target.value as StatsFilter["color"] })}
          className={select}
        >
          <option value="any">Both colours</option>
          <option value="w">As White</option>
          <option value="b">As Black</option>
        </select>
        <select
          aria-label="Result"
          value={f.outcome}
          onChange={(e) => setF({ ...f, outcome: e.target.value as StatsFilter["outcome"] })}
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
            value={f.from ?? ""}
            max={f.to}
            onChange={(e) => setF({ ...f, from: e.target.value || undefined })}
            className={select}
          />
        </label>
        <label className="flex items-center gap-1.5 text-sm text-fg-dim">
          To
          <input
            type="date"
            value={f.to ?? ""}
            min={f.from}
            onChange={(e) => setF({ ...f, to: e.target.value || undefined })}
            className={select}
          />
        </label>
        <label className="flex items-center gap-1.5 text-sm text-fg-dim">
          <input
            type="checkbox"
            checked={!!f.rated}
            onChange={(e) => setF({ ...f, rated: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Rated only
        </label>
        <p role="status" className="ml-auto text-sm text-fg-dim">
          {games.length} of {all.length} games
          {f.rated && all.some((g) => g.rated === undefined) && (
            <span className="block text-xs text-fg-faint">
              {all.filter((g) => g.rated === undefined).length} imported games have no rated info
              and are hidden
            </span>
          )}
        </p>
      </div>

      {games.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border border-line bg-panel p-8 text-center text-fg-dim">
          No analyzed games match these filters.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Average accuracy"
              value={f1(s.accuracy)}
              sub={`Over ${games.filter((g) => g.accuracy !== undefined).length} games · score ${Math.round(s.score * 100)}%`}
            />
            <Stat label="Blunders per game" value={s.blundersPerGame.toFixed(2)} />
            <Stat label="Misses per 100 moves" value={s.missRate.toFixed(1)} />
            <Stat
              label="Best game"
              value={f1(s.best?.accuracy)}
              sub={s.best ? `vs ${s.best.opponent}, ${fmtDate(s.best.endTime)}` : undefined}
            />
          </div>

          <ChartCard
            title="Accuracy over time"
            note={`Each dot is one game; the line is the average of the last ${WINDOW}.`}
            table={[
              ["Date", "Accuracy", `${WINDOW}-game avg`, "Review"],
              ...d.trend.map((p) => [
                fmtDate(p.t),
                p.accuracy.toFixed(1),
                p.rolling.toFixed(1),
                <Link
                  key={p.id}
                  href={`/review/${encodeURIComponent(p.id)}`}
                  className="underline underline-offset-2"
                >
                  Open<span className="sr-only"> review of game on {fmtDate(p.t)}</span>
                </Link>,
              ]),
            ]}
          >
            {d.trend.length ? (
              <TrendChart points={d.trend} window={WINDOW} />
            ) : (
              <p className="text-sm text-fg-dim">No accuracy data.</p>
            )}
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Accuracy by phase"
              note="Average of per-game phase accuracy."
              table={[
                ["Phase", "Accuracy", "Mistakes+blunders /100 moves", "Moves"],
                ...d.phases.map((p) => [cap(p.phase), f1(p.accuracy), f1(p.errorRate), p.moves]),
              ]}
            >
              <BarList
                max={100}
                rows={d.phases.map((p) => ({
                  key: cap(p.phase),
                  label: cap(p.phase),
                  value: p.accuracy,
                  text: f1(p.accuracy),
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Mistakes by phase"
              note="Mistakes and blunders per 100 moves (book and forced moves excluded)."
              table={[
                ["Phase", "Rate", "Moves"],
                ...d.phases.map((p) => [cap(p.phase), f1(p.errorRate), p.moves]),
              ]}
            >
              <BarList
                rows={d.phases.map((p) => ({
                  key: cap(p.phase),
                  label: cap(p.phase),
                  value: p.errorRate,
                  text: f1(p.errorRate),
                  sub: `${p.moves} moves`,
                  color: "var(--label-mistake)",
                }))}
              />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard
              title="Move labels"
              note="Share of your moves."
              table={[
                ["Label", "Moves", "%"],
                ...d.labels.map((l) => [LABEL_META[l.label].name, l.count, l.pct.toFixed(1)]),
              ]}
            >
              <BarList
                rows={d.labels.map((l) => ({
                  key: LABEL_META[l.label].name,
                  label: (
                    <>
                      <LabelGlyph label={l.label} size={16} />
                      {LABEL_META[l.label].name}
                    </>
                  ),
                  value: l.pct,
                  text: `${l.pct.toFixed(1)}%`,
                  color: `var(--label-${l.label})`,
                }))}
              />
            </ChartCard>
            <ChartCard
              title="Mistakes by clock"
              note="Mistakes and blunders per 100 moves, by time left before the move."
              table={[
                ["Clock", "Rate", "Moves"],
                ...d.clock.map((b) => [b.id, f1(b.rate), b.moves]),
              ]}
            >
              {d.clock.some((b) => b.moves) ? (
                <BarList
                  rows={d.clock.map((b) => ({
                    key: b.id,
                    label: `${b.id} (${b.moves})`,
                    value: b.rate,
                    text: f1(b.rate),
                    sub: `${b.moves} moves`,
                    color: "var(--label-mistake)",
                  }))}
                />
              ) : (
                <p className="text-sm text-fg-dim">No clock data in these games.</p>
              )}
            </ChartCard>
          </div>

          <section className="rounded-[var(--radius-lg)] border border-line bg-panel p-4">
            <h2 className="font-display mb-2 font-semibold">Openings</h2>
            {d.openings.length > OPENINGS_SHOWN && (
              <p className="-mt-1 mb-2 text-xs text-fg-dim">
                Top {OPENINGS_SHOWN} of {d.openings.length} by games played.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-fg-dim">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Opening</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Games</th>
                    <th className="py-1.5 pr-3 text-right font-medium">Score</th>
                    <th className="py-1.5 text-right font-medium">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {d.openings.slice(0, OPENINGS_SHOWN).map((o) => (
                    <tr key={o.name}>
                      <td className="max-w-80 truncate py-1.5 pr-3">{o.name}</td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums">{o.games}</td>
                      <td className="py-1.5 pr-3 text-right font-mono tabular-nums">
                        {Math.round(o.score)}%
                      </td>
                      <td className="py-1.5 text-right font-mono tabular-nums">{f1(o.accuracy)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <GameLinks title="Best games" games={d.bw.best} />
            {d.bw.worst.length > 0 && <GameLinks title="Toughest games" games={d.bw.worst} />}
          </div>
        </div>
      )}
    </>
  );
}
