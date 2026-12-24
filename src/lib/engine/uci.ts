// Typed UCI client over a line-based port (Web Worker in the browser, stockfish.js in Node).
import { PRESETS } from "@/lib/core/config";
import type { EngineLine } from "@/lib/core/types";

/** Minimal line transport. Browser: wrap a Worker. Node: wrap stockfish.js. */
export interface EnginePort {
  post(cmd: string): void;
  onLine(cb: (line: string) => void): void;
  onError(cb: (err: unknown) => void): void;
  terminate(): void;
}

export function workerPort(url: string): EnginePort {
  const w = new Worker(url);
  return {
    post: (cmd) => w.postMessage(cmd),
    onLine: (cb) => {
      w.onmessage = (e: MessageEvent) => cb(String(e.data));
    },
    onError: (cb) => {
      w.onerror = (e) => cb(e);
    },
    terminate: () => w.terminate(),
  };
}

export interface SearchLimits {
  depth?: number;
  movetimeMs?: number;
  multipv: number;
  /** Watchdog: send `stop` after this many ms and take what we have. */
  timeoutMs?: number;
}

export interface SearchResult {
  lines: EngineLine[];
  bestMove?: string;
  nodes: number;
  nps: number;
  depth: number;
  degraded: boolean;
}

export class EngineCrashed extends Error {
  constructor(cause: unknown) {
    super("Engine crashed");
    this.name = "EngineCrashed";
    this.cause = cause;
  }
}

export interface InfoLine {
  depth: number;
  multipv: number;
  scoreCp?: number;
  mate?: number;
  bound: boolean;
  nodes?: number;
  nps?: number;
  pv: string[];
}

/** Parse a UCI `info` line. Scores are side-to-move perspective (raw). */
export function parseInfo(line: string): InfoLine | null {
  if (!line.startsWith("info ") || !line.includes(" score ")) return null;
  const t = line.split(/\s+/);
  const out: InfoLine = { depth: 0, multipv: 1, bound: false, pv: [] };
  for (let i = 1; i < t.length; i++) {
    switch (t[i]) {
      case "depth":
        out.depth = Number(t[++i]);
        break;
      case "multipv":
        out.multipv = Number(t[++i]);
        break;
      case "nodes":
        out.nodes = Number(t[++i]);
        break;
      case "nps":
        out.nps = Number(t[++i]);
        break;
      case "score": {
        const kind = t[++i];
        const v = Number(t[++i]);
        if (kind === "cp") out.scoreCp = v;
        else if (kind === "mate") out.mate = v;
        if (t[i + 1] === "lowerbound" || t[i + 1] === "upperbound") {
          out.bound = true;
          i++;
        }
        break;
      }
      case "pv":
        out.pv = t.slice(i + 1).filter(Boolean);
        i = t.length;
        break;
    }
  }
  return out;
}

/** Flip a side-to-move score to white perspective. */
export function toWhitePerspective(info: InfoLine, stm: "w" | "b"): EngineLine {
  const s = stm === "w" ? 1 : -1;
  return {
    multipv: info.multipv,
    depth: info.depth,
    scoreCp: info.scoreCp !== undefined ? info.scoreCp * s : undefined,
    mate: info.mate !== undefined ? info.mate * s : undefined,
    pv: info.pv,
  };
}

type Waiter = {
  match: (line: string) => boolean;
  resolve: (line: string) => void;
  reject: (e: unknown) => void;
};

/** How long to wait for `bestmove` after `stop` before declaring the worker hung. */
const STOP_GRACE_MS = 2000;

export class UciEngine {
  name = "Stockfish";
  private waiters: Waiter[] = [];
  private listeners = new Set<(line: string) => void>();
  private multipv = 0;
  private dead = false;
  /** Settles when the running search has answered `bestmove`. */
  private searching: Promise<void> | null = null;

  constructor(private port: EnginePort) {
    port.onLine((line) => {
      for (const l of this.listeners) l(line);
      const i = this.waiters.findIndex((w) => w.match(line));
      if (i >= 0) this.waiters.splice(i, 1)[0].resolve(line);
    });
    port.onError((e) => this.fail(new EngineCrashed(e)));
  }

  /** Mark dead and reject every pending wait (init, ready, search). */
  private fail(err: EngineCrashed) {
    if (!this.dead) {
      this.dead = true;
      try {
        this.port.terminate(); // a hung worker must not keep burning CPU
      } catch {
        /* already gone */
      }
    }
    const ws = this.waiters;
    this.waiters = [];
    for (const w of ws) w.reject(err);
  }

  private send(cmd: string) {
    this.port.post(cmd);
  }

  private waitFor(match: (line: string) => boolean): Promise<string> {
    if (this.dead) return Promise.reject(new EngineCrashed("dead"));
    return new Promise((resolve, reject) => this.waiters.push({ match, resolve, reject }));
  }

  async init(opts: { hashMb?: number } = {}): Promise<void> {
    const idLine = this.waitFor((l) => l.startsWith("id name "));
    const ok = this.waitFor((l) => l === "uciok");
    this.send("uci");
    const [id] = await Promise.all([idLine, ok]);
    this.name = id.slice("id name ".length).trim();
    this.send("setoption name Threads value 1");
    this.send(`setoption name Hash value ${opts.hashMb ?? 16}`);
    await this.ready();
  }

  async ready(): Promise<void> {
    const p = this.waitFor((l) => l === "readyok");
    this.send("isready");
    await p;
  }

  async newGame(): Promise<void> {
    this.send("ucinewgame");
    await this.ready();
  }

  get isDead() {
    return this.dead;
  }

  /**
   * Analyse one position. Rejects with EngineCrashed if the worker dies. One search at a time: a
   * stopped one still prints its last lines, so the next waits for its `bestmove` (else those
   * lines would be read as evals of the new position).
   */
  async search(fen: string, limits: SearchLimits, signal?: AbortSignal): Promise<SearchResult> {
    const check = () => {
      if (this.dead) throw new EngineCrashed("dead");
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
    };
    check();
    while (this.searching) {
      await this.searching;
      check();
    }
    let finished!: () => void;
    this.searching = new Promise((r) => (finished = r));
    if (limits.multipv !== this.multipv) {
      this.send(`setoption name MultiPV value ${limits.multipv}`);
      this.multipv = limits.multipv;
    }
    const stm = fen.split(" ")[1] === "b" ? "b" : "w";
    const best = new Map<number, InfoLine>();
    let nodes = 0;
    let nps = 0;
    let timedOut = false;

    const onLine = (line: string) => {
      const info = parseInfo(line);
      if (!info || info.bound || info.pv.length === 0) return;
      const prev = best.get(info.multipv);
      if (!prev || info.depth >= prev.depth) best.set(info.multipv, info);
      if (info.nodes) nodes = info.nodes;
      if (info.nps) nps = info.nps;
    };
    this.listeners.add(onLine);
    const done = this.waitFor((l) => l.startsWith("bestmove"));
    let grace: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (this.dead || grace) return;
      this.send("stop");
      grace = setTimeout(
        () => this.fail(new EngineCrashed("no bestmove after stop")),
        STOP_GRACE_MS,
      );
    };
    signal?.addEventListener("abort", stop, { once: true });
    const timer = limits.timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          stop();
        }, limits.timeoutMs)
      : undefined;

    try {
      this.send(`position fen ${fen}`);
      this.send(
        limits.movetimeMs ? `go movetime ${limits.movetimeMs}` : `go depth ${limits.depth ?? 16}`,
      );
      const bestLine = await done;
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
      // Last info per multipv. After a stop mid-iteration PV2 may be one depth shallower than PV1;
      // that is fine for the PV2 gap heuristics (spec §7.3).
      const lines = [...best.values()]
        .sort((a, b) => a.multipv - b.multipv)
        .map((i) => toWhitePerspective(i, stm));
      const depth = lines[0]?.depth ?? 0;
      const bm = bestLine.split(/\s+/)[1];
      return {
        lines,
        bestMove: bm && bm !== "(none)" ? bm : undefined,
        nodes,
        nps,
        depth,
        // Cut short, but at least as deep as a Standard search: a good eval, not a degraded one
        // (a deep custom depth hits the watchdog on nearly every position).
        degraded: timedOut && depth < PRESETS.standard.depth,
      };
    } finally {
      clearTimeout(timer);
      clearTimeout(grace);
      this.listeners.delete(onLine);
      signal?.removeEventListener("abort", stop);
      this.searching = null;
      finished();
    }
  }

  terminate() {
    this.fail(new EngineCrashed("terminated"));
  }
}
