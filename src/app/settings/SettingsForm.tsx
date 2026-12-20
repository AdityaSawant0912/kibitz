"use client";

import { useEffect, useState } from "react";
import { PRESETS, type PresetId } from "@/lib/core/config";
import { db } from "@/lib/db";
import { type BoardTheme, type Settings, type Theme, useSettings } from "@/lib/settings";

const card = "rounded-[var(--radius-lg)] border border-line bg-panel p-5";
const h2 = "font-display mb-4 text-lg font-semibold";
const row = "flex flex-wrap items-center justify-between gap-3 py-2";
const input =
  "rounded-[var(--radius-sm)] border border-line bg-panel-2 px-3 py-1.5 font-mono text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--focus)]";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { v: T; name: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-[var(--radius-sm)] border border-line bg-panel-2 p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={`rounded-[calc(var(--radius-sm)-2px)] px-3 py-1 text-sm ${value === o.v ? "bg-accent font-medium text-[var(--accent-fg)]" : "text-fg-dim hover:text-fg"}`}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors duration-[var(--dur-fast)] ${checked ? "bg-accent" : "bg-line-strong"}`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-[var(--panel)] shadow transition-transform duration-[var(--dur-fast)] ${checked ? "translate-x-5.5" : "translate-x-0.5"}`}
      />
    </button>
  );
}

function fmtBytes(b: number) {
  return b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`;
}

export function SettingsForm() {
  const s = useSettings();
  const [hydrated, setHydrated] = useState(false);
  const [storage, setStorage] = useState<{ usage?: number; reviews: number; games: number }>();
  const [msg, setMsg] = useState<string>();

  useEffect(() => {
    // zustand/persist hydrates synchronously from localStorage on the client; this only gates
    // first render to avoid a server/client mismatch.
    setHydrated(true); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  const loadStorage = async () => {
    const est = await navigator.storage?.estimate?.();
    setStorage({
      usage: est?.usage,
      reviews: await db().reviews.count(),
      games: await db().games.count(),
    });
  };
  useEffect(() => {
    void loadStorage(); // eslint-disable-line react-hooks/set-state-in-effect -- async, sets after await
  }, []);

  if (!hydrated)
    return (
      <div className="h-96 animate-pulse rounded-[var(--radius-lg)] bg-panel" aria-busy="true" />
    );
  const set = (p: Partial<Settings>) => s.set(p);

  const exportAll = async () => {
    const data = {
      app: "kibitz",
      version: 1,
      exportedAt: new Date().toISOString(),
      games: await db().games.toArray(),
      reviews: await db().reviews.toArray(),
      evals: await db().evals.toArray(),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: `kibitz-export-${data.exportedAt.slice(0, 10)}.json`,
    });
    a.click();
    URL.revokeObjectURL(url);
  };
  const importAll = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== "kibitz" || !Array.isArray(data.games) || !Array.isArray(data.reviews))
        throw new Error("Not a Kibitz export file.");
      const database = db();
      await database.transaction(
        "rw",
        database.games,
        database.reviews,
        database.evals,
        async () => {
          await database.games.bulkPut(data.games);
          await database.reviews.bulkPut(data.reviews);
          if (Array.isArray(data.evals)) await database.evals.bulkPut(data.evals);
        },
      );
      setMsg(`Imported ${data.games.length} games and ${data.reviews.length} reviews.`);
      await loadStorage();
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  };
  const clearCache = async () => {
    const database = db();
    await Promise.all([
      database.reviews.clear(),
      database.evals.clear(),
      database.archives.clear(),
      database.games.clear(),
      database.queue.clear(),
    ]);
    setMsg("All stored games, reviews and caches were deleted.");
    await loadStorage();
  };

  return (
    <div className="flex flex-col gap-6">
      <section className={card} aria-labelledby="h-analysis">
        <h2 id="h-analysis" className={h2}>
          Analysis
        </h2>
        <div className={row}>
          <span>Preset</span>
          <Segmented<PresetId | "custom">
            label="Analysis preset"
            value={s.preset}
            onChange={(preset) => set({ preset })}
            options={[
              ...(Object.keys(PRESETS) as PresetId[]).map((v) => ({
                v,
                name: `${PRESETS[v].label} · d${PRESETS[v].depth}`,
              })),
              { v: "custom", name: "Custom" },
            ]}
          />
        </div>
        {s.preset === "custom" && (
          <div className={row}>
            <label htmlFor="depth">Depth (6–30) or time per position</label>
            <span className="flex items-center gap-2">
              <input
                id="depth"
                type="number"
                min={6}
                max={30}
                value={s.customDepth}
                disabled={!!s.customMovetimeMs}
                onChange={(e) => set({ customDepth: Number(e.target.value) })}
                className={`${input} w-20`}
              />
              <span className="text-fg-faint">or</span>
              <input
                aria-label="Milliseconds per position"
                type="number"
                min={0}
                step={100}
                placeholder="ms"
                value={s.customMovetimeMs ?? ""}
                onChange={(e) => set({ customMovetimeMs: Number(e.target.value) || undefined })}
                className={`${input} w-24`}
              />
            </span>
          </div>
        )}
        <div className={row}>
          <label htmlFor="pool">
            Engine workers{" "}
            <span className="text-fg-faint">
              (0 = auto, {Math.min(8, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))} here)
            </span>
          </label>
          <input
            id="pool"
            type="number"
            min={0}
            max={16}
            value={s.poolSize}
            onChange={(e) => set({ poolSize: Number(e.target.value) })}
            className={`${input} w-20`}
          />
        </div>
        <div className={row}>
          <label htmlFor="hash">Hash per worker (MB)</label>
          <input
            id="hash"
            type="number"
            min={1}
            max={256}
            value={s.hashMb}
            onChange={(e) => set({ hashMb: Number(e.target.value) })}
            className={`${input} w-20`}
          />
        </div>
        <div className={row}>
          <span>Engine lines (MultiPV)</span>
          <Segmented<"2" | "3">
            label="Engine lines"
            value={String(s.multipv) as "2" | "3"}
            onChange={(v) => set({ multipv: Number(v) as 2 | 3 })}
            options={[
              { v: "2", name: "2" },
              { v: "3", name: "3" },
            ]}
          />
        </div>
        <p className="mt-2 text-xs text-fg-faint">
          Changing analysis settings re-analyses games the next time you open them; earlier results
          stay cached.
        </p>
      </section>

      <section className={card} aria-labelledby="h-appearance">
        <h2 id="h-appearance" className={h2}>
          Appearance
        </h2>
        <div className={row}>
          <span>Theme</span>
          <Segmented<Theme>
            label="Theme"
            value={s.theme}
            onChange={(theme) => set({ theme })}
            options={[
              { v: "dark", name: "Dark" },
              { v: "light", name: "Light" },
              { v: "system", name: "System" },
            ]}
          />
        </div>
        <div className={row}>
          <span>Board</span>
          <Segmented<BoardTheme>
            label="Board theme"
            value={s.board}
            onChange={(board) => set({ board })}
            options={[
              { v: "slate", name: "Slate" },
              { v: "wood", name: "Wood" },
              { v: "green", name: "Green" },
              { v: "mono", name: "Mono" },
            ]}
          />
        </div>
        <div className={row}>
          <span id="l-coords">Board coordinates</span>
          <Toggle
            label="Board coordinates"
            checked={s.coordinates}
            onChange={(coordinates) => set({ coordinates })}
          />
        </div>
        <div className={row}>
          <span>
            Animations <span className="text-fg-faint">(always off with reduced motion)</span>
          </span>
          <Toggle
            label="Animations"
            checked={s.animations}
            onChange={(animations) => set({ animations })}
          />
        </div>
      </section>

      <section className={card} aria-labelledby="h-data">
        <h2 id="h-data" className={h2}>
          Your data
        </h2>
        <p className="mb-4 text-sm text-fg-dim">
          Stored on this device only:{" "}
          {storage ? `${storage.games} games, ${storage.reviews} reviews` : "…"}
          {storage?.usage !== undefined && ` · ${fmtBytes(storage.usage)} used`}
          {storage?.usage !== undefined && storage.usage > 200e6 && (
            <strong className="text-[var(--danger)]"> — consider clearing old reviews</strong>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportAll}
            className="rounded-[var(--radius-sm)] border border-line px-3 py-1.5 text-sm hover:bg-panel-2"
          >
            Export all (JSON)
          </button>
          <label className="cursor-pointer rounded-[var(--radius-sm)] border border-line px-3 py-1.5 text-sm hover:bg-panel-2 focus-within:outline-2 focus-within:outline-[var(--focus)]">
            Import…
            <input
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => e.target.files?.[0] && importAll(e.target.files[0])}
            />
          </label>
          <ConfirmButton onConfirm={clearCache}>Delete all stored data</ConfirmButton>
          <button
            type="button"
            onClick={() => {
              s.reset();
              setMsg("Preferences reset to defaults.");
            }}
            className="rounded-[var(--radius-sm)] px-3 py-1.5 text-sm text-fg-dim hover:text-fg"
          >
            Reset preferences
          </button>
        </div>
        <p role="status" className="mt-3 min-h-5 text-sm text-fg-dim">
          {msg}
        </p>
      </section>
    </div>
  );
}

/** Two-step inline confirm (no modal dialog). */
function ConfirmButton({
  onConfirm,
  children,
}: {
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="flex items-center gap-2 text-sm">
      <span className="text-[var(--danger)]">This can&apos;t be undone.</span>
      <button
        type="button"
        onClick={() => {
          setArmed(false);
          onConfirm();
        }}
        className="rounded-[var(--radius-sm)] bg-[var(--danger)] px-3 py-1.5 font-medium text-[var(--accent-fg)]"
      >
        Delete
      </button>
      <button
        type="button"
        onClick={() => setArmed(false)}
        className="px-2 py-1.5 text-fg-dim hover:text-fg"
      >
        Cancel
      </button>
    </span>
  ) : (
    <button
      type="button"
      onClick={() => setArmed(true)}
      className="rounded-[var(--radius-sm)] border border-line px-3 py-1.5 text-sm text-[var(--danger)] hover:bg-panel-2"
    >
      {children}
    </button>
  );
}
