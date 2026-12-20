"use client";
// Reads the last /dev/bench Standard result (if this device ran one). Key duplicated on purpose:
// importing the bench module would pull engine code into the landing bundle.
import { useSyncExternalStore } from "react";

const KEY = "kibitz.bench";
const read = () => localStorage.getItem(KEY);
const subscribe = (cb: () => void) => {
  addEventListener("storage", cb);
  return () => removeEventListener("storage", cb);
};

export function BenchTeaser() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  let r: { positions: number; seconds: number; poolSize: number; npsPerWorker: number } | null =
    null;
  try {
    r = raw ? JSON.parse(raw) : null;
  } catch {
    r = null;
  }
  return (
    <p className="font-mono text-sm text-fg-dim tabular-nums">
      {r ? (
        <>
          This device:{" "}
          <span className="text-fg">
            {r.positions} positions in {r.seconds.toFixed(1)} s
          </span>{" "}
          · {r.poolSize} workers · {Math.round(r.npsPerWorker / 1000)}k nodes/s each
        </>
      ) : (
        <>
          Typical laptop: <span className="text-fg">40-move game in ~12–20 s</span> at Standard
          depth
        </>
      )}
    </p>
  );
}
