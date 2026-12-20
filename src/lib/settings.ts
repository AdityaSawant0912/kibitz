"use client";
// User preferences (spec §8.6). Small and read on first paint (theme), so they live in
// localStorage via zustand/persist rather than IndexedDB; caches stay in Dexie.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_MULTIPV, PRESETS, type PresetId } from "@/lib/core/config";
import type { EngineSettings } from "@/lib/core/types";

export type Theme = "dark" | "light" | "system";
export type BoardTheme = "slate" | "wood" | "green" | "mono";

export interface Settings {
  preset: PresetId | "custom";
  /** Used when preset is "custom": depth, or movetime when set. */
  customDepth: number;
  customMovetimeMs?: number;
  /** 0 = automatic (cores − 1, max 8). */
  poolSize: number;
  hashMb: number;
  multipv: 2 | 3;
  theme: Theme;
  board: BoardTheme;
  coordinates: boolean;
  animations: boolean;
  /** Move sounds (review stepping, analyze board). */
  sounds: boolean;
}

export const DEFAULTS: Settings = {
  preset: "standard",
  customDepth: 18,
  poolSize: 0,
  hashMb: 16,
  multipv: DEFAULT_MULTIPV as 2,
  theme: "dark",
  board: "slate",
  coordinates: true,
  animations: true,
  sounds: true,
};

export const SETTINGS_KEY = "kibitz.settings";

interface Store extends Settings {
  set: (patch: Partial<Settings>) => void;
  reset: () => void;
}

/** Rehydration: stored values pass the same limits as new ones (e.g. older, larger limits). */
export const mergeStored = <T extends Settings>(stored: unknown, current: T): T => ({
  ...current,
  ...sanitize((stored ?? {}) as Partial<Settings>),
});

export const useSettings = create<Store>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (patch) => set(sanitize(patch)),
      reset: () => set(DEFAULTS),
    }),
    {
      name: SETTINGS_KEY,
      version: 1, // eslint-disable-next-line @typescript-eslint/no-unused-vars
      partialize: ({ set: _s, reset: _r, ...rest }) => rest,
      merge: (stored, current) => ({
        ...current,
        ...sanitize((stored ?? {}) as Partial<Settings>),
      }),
    },
  ),
);

// Function declaration (hoisted): persist rehydrates synchronously inside create(), above.
function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

/** Never let a bad value (old storage, devtools) reach the engine. */
export function sanitize(p: Partial<Settings>): Partial<Settings> {
  const out = { ...p };
  if (out.preset !== undefined && out.preset !== "custom" && !(out.preset in PRESETS))
    out.preset = "standard";
  if (out.theme !== undefined && !["dark", "light", "system"].includes(out.theme))
    out.theme = "dark";
  if (out.board !== undefined && !["slate", "wood", "green", "mono"].includes(out.board))
    out.board = "slate";
  if (out.customDepth !== undefined) out.customDepth = clamp(out.customDepth || 1, 6, 30);
  if (out.customMovetimeMs !== undefined)
    out.customMovetimeMs = out.customMovetimeMs
      ? clamp(out.customMovetimeMs, 50, 30_000)
      : undefined;
  // Memory budget: ≤ 8 workers × ≤ 64 MB hash (WASM memory per worker, docs/perf.md).
  if (out.poolSize !== undefined) out.poolSize = clamp(out.poolSize || 0, 0, 8);
  if (out.hashMb !== undefined) out.hashMb = clamp(out.hashMb || 16, 1, 64);
  if (out.multipv !== undefined) out.multipv = out.multipv === 3 ? 3 : 2; // Brilliant/Great need PV2
  return out;
}

export function engineSettings(
  s: Pick<Settings, "preset" | "customDepth" | "customMovetimeMs" | "multipv">,
): EngineSettings {
  if (s.preset === "custom")
    return s.customMovetimeMs
      ? { movetimeMs: s.customMovetimeMs, multipv: s.multipv }
      : { depth: s.customDepth, multipv: s.multipv };
  return { depth: (PRESETS[s.preset] ?? PRESETS.standard).depth, multipv: s.multipv === 3 ? 3 : 2 };
}

/** Apply theme / board / motion attributes on <html>. */
export function applyAppearance(s: Pick<Settings, "theme" | "board" | "animations">) {
  const el = document.documentElement;
  const light =
    s.theme === "light" ||
    (s.theme === "system" && matchMedia("(prefers-color-scheme: light)").matches);
  el.dataset.theme = light ? "light" : "dark";
  el.dataset.board = s.board;
  el.dataset.motion = s.animations ? "on" : "off";
}

/**
 * Inline pre-paint script (no flash of the wrong theme). Kept tiny and dependency-free; mirrors
 * applyAppearance for the persisted zustand shape {state: Settings}.
 */
export const APPEARANCE_SCRIPT = `try{var s=(JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}").state)||{};var e=document.documentElement;var l=s.theme==="light"||(s.theme==="system"&&matchMedia("(prefers-color-scheme: light)").matches);e.dataset.theme=l?"light":"dark";e.dataset.board=s.board||"slate";e.dataset.motion=s.animations===false?"off":"on"}catch(_){}`;
