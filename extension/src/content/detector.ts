// Game-over detector (spec §9.2, §10.3). Tiny and engine-free: it only watches for the end of
// the game. It never reads the board and never computes anything about the position.
import { q, qa } from "./selectors";

export const RESULT_RE = /^(1-0|0-1|½-½|1\/2-1\/2)$/;
export const CLOCK_IDLE_MS = 3000;
/** Every clock shows a running time ("0:42", "1:05:10"), not daily text like "3 days". */
const TIME_RE = /^\d+:\d{2}(:\d{2})?(\.\d)?$/;

/** Game id from a chess.com game URL, or null if this isn't a single-game page. */
export type GameKind = "live" | "daily" | "unknown";

export function gameIdFromUrl(href: string): { id: string; kind: GameKind } | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  if (u.hostname !== "www.chess.com") return null;
  // chess.com uses several shapes: /game/live/<id>, /live/game/<id>, /game/daily/<id>,
  // /daily/game/<id>, and /game/<id> while playing (kind unknown from the URL).
  const p = u.pathname;
  const m =
    p.match(/^\/game\/(live|daily)\/(\d{1,20})\/?$/) ??
    p.match(/^\/(live|daily)\/game\/(\d{1,20})\/?$/);
  if (m) return { id: m[2], kind: m[1] as "live" | "daily" };
  const bare = p.match(/^\/game\/(\d{1,20})\/?$/);
  return bare ? { id: bare[1], kind: "unknown" } : null;
}

export interface Signals {
  modal: boolean;
  result: string | null;
  clocksIdle: boolean;
}

/** Read the two DOM signals (the clock signal needs time, see ClockWatch). */
export function readSignals(root: ParentNode): Omit<Signals, "clocksIdle"> {
  const r = q(root, "resultRow")?.textContent?.trim() ?? "";
  const modal = q(root, "gameOverModal");
  // A pre-rendered, hidden panel is not a signal (checkVisibility: Chrome 121+ for these options).
  const shown =
    !!modal &&
    (modal.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true);
  return { modal: shown, result: RESULT_RE.test(r) ? r : null };
}

/** ≥ 2 independent signals required. */
export function isConfirmed(s: Signals): boolean {
  return Number(s.modal) + Number(!!s.result) + Number(s.clocksIdle) >= 2;
}

/**
 * True once timed clocks that were seen ticking have stopped for CLOCK_IDLE_MS. Static clocks
 * (daily games, a finished game opened later) never count: they prove nothing.
 */
export class ClockWatch {
  private last = "";
  private since = 0;
  private ticked = false;
  constructor(private now: () => number = Date.now) {}
  sample(root: ParentNode): boolean {
    const text = qa(root, "clock")
      .map((c) => c.textContent?.trim() ?? "")
      .join("|");
    const t = this.now();
    if (text !== this.last) {
      if (this.last) this.ticked = true;
      this.last = text;
      this.since = t;
      return false;
    }
    const timed = text !== "" && text.split("|").every((c) => TIME_RE.test(c));
    return timed && this.ticked && t - this.since >= CLOCK_IDLE_MS;
  }
}

export interface DetectorOptions {
  root?: Document;
  onGameOver: (info: { id: string; kind: GameKind; result: string | null }) => void;
  now?: () => number;
  /** Polling interval for the clock signal and SPA URL changes. */
  intervalMs?: number;
}

/**
 * Watches the current page. Fires `onGameOver` once per game id when confirmed; follows SPA
 * navigation (new game id → fresh state). Returns a cleanup function.
 */
export function startDetector({
  root = document,
  onGameOver,
  now,
  intervalMs = 1000,
}: DetectorOptions) {
  let game = gameIdFromUrl(location.href);
  let clocks = new ClockWatch(now);
  let fired = new Set<string>();
  let pending: ReturnType<typeof setTimeout> | undefined;

  const check = () => {
    const g = gameIdFromUrl(location.href);
    if (g?.id !== game?.id) {
      game = g;
      clocks = new ClockWatch(now);
    }
    if (!game || fired.has(game.id)) return;
    const s: Signals = { ...readSignals(root), clocksIdle: clocks.sample(root) };
    if (isConfirmed(s)) {
      fired.add(game.id);
      onGameOver({ ...game, result: s.result });
    }
  };
  // Debounced reaction to DOM changes, plus a slow tick for clocks and SPA navigation.
  const observer = new MutationObserver(() => {
    clearTimeout(pending);
    pending = setTimeout(check, 250);
  });
  observer.observe(root.body, { childList: true, subtree: true });
  const timer = setInterval(check, intervalMs);
  check();
  return () => {
    observer.disconnect();
    clearInterval(timer);
    clearTimeout(pending);
    fired = new Set();
  };
}
