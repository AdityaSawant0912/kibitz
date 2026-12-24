"use client";
// Vantage analytics: the owner's self-hosted collector (R:/vantage-collector), for the owner's own
// use only. Off unless NEXT_PUBLIC_VANTAGE_ENDPOINT is set at build time (its origin is also added
// to the CSP connect-src in next.config.ts). Never loaded by the extension.
import type { Tracker } from "@usevantage/tracker";

export const ENDPOINT = process.env.NEXT_PUBLIC_VANTAGE_ENDPOINT;
let tracker: Tracker | null = null;
let started: Promise<void> | null = null;
const early: [string, Record<string, unknown> | undefined][] = []; // before the tracker loads

type Props = Record<string, string | number | boolean | null>;

/** Records a custom event (lowercase dotted name, e.g. "pgn.copy"). Safe to call anywhere. */
export function track(name: string, props?: Props) {
  if (tracker) tracker.track(name, props);
  else if (ENDPOINT && early.length < 50) early.push([name, props]);
}

/** Starts the tracker once per page load; later calls record a pageview (client navigation). */
export function pageview() {
  if (!ENDPOINT) return;
  if (tracker) return tracker.trackPageview(pageUrl(), context());
  started ??= (async () => {
    const { createTracker } = await import("@usevantage/tracker");
    const t = createTracker({ endpoint: ENDPOINT, autoPageview: false, persistQueue: true });
    t.trackPageview(pageUrl(), context());
    tracker = t;
    for (const [n, p] of early.splice(0)) t.track(n, p as Props);
    const onError = (e: ErrorEvent | PromiseRejectionEvent) =>
      track("js.error", {
        message: clip("message" in e ? e.message : String(e.reason?.message ?? e.reason), 300),
        source: "filename" in e ? clip(e.filename, 300) : null,
      });
    addEventListener("error", onError);
    addEventListener("unhandledrejection", onError);
  })().catch((e) => console.warn("analytics off:", e));
}

/** Address without the hash: the extension passes the move list there, and moves are never sent. */
const pageUrl = () => location.href.split("#")[0];

const clip = (s: unknown, n = 200) => (s == null ? null : String(s).slice(0, n));

function context(): Props {
  const c = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection;
  const props: Props = {
    title: clip(document.title),
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: devicePixelRatio,
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    touch_points: navigator.maxTouchPoints,
    cpu_cores: navigator.hardwareConcurrency ?? null,
    conn: c?.effectiveType ?? null,
    dark: matchMedia("(prefers-color-scheme: dark)").matches,
    reduced_motion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  const q = new URLSearchParams(location.search);
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "ref", "src"])
    if (q.get(k)) props[k] = clip(q.get(k));
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v != null)) as Props;
}
