// Worker pool (spec §6.3): one single-threaded engine per worker, positions in parallel.
import {
  EngineCrashed,
  UciEngine,
  type EnginePort,
  type SearchLimits,
  type SearchResult,
} from "./uci";

export interface Job {
  index: number; // position index; used for ordering + priority
  fen: string;
  multipv: number;
}

export interface PoolOptions {
  size: number;
  createPort: () => EnginePort;
  hashMb?: number;
  idleMs?: number;
  maxRetries?: number;
  /** Visibility probe (tests inject one). Default: document hidden, or no document. */
  isHidden?: () => boolean;
}

const pageHidden = () => typeof document === "undefined" || document.visibilityState === "hidden";

interface Slot {
  engine: UciEngine;
  ready: Promise<void>;
  busy: boolean;
}

export function defaultPoolSize(): number {
  const hc = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2;
  // spec §6.3: clamp(hc - 1, 1, 8). Lite engine ≈ 20–40 MB per worker, well under 1.5 GB (docs/perf.md).
  return Math.max(1, Math.min(hc - 1, 8));
}

const abortError = (signal?: AbortSignal) =>
  signal?.reason ?? new DOMException("Aborted", "AbortError");

/** Reject as soon as `signal` aborts, even if `p` never settles. */
function abortable<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return p;
  if (signal.aborted) return Promise.reject(abortError(signal));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

export class EnginePool {
  private slots: Slot[] = [];
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  /** Settles when the last queued run has finished (runs are serialized). */
  private tail: Promise<void> = Promise.resolve();
  /** Bumped by terminate(); a run notices and stops respawning into a dead pool. */
  private generation = 0;
  engineName = "Stockfish";

  constructor(private opts: PoolOptions) {}

  get size() {
    return this.opts.size;
  }

  get hashMb() {
    return this.opts.hashMb;
  }

  /** Live worker count (for leak tests). */
  get workerCount() {
    return this.slots.length;
  }

  get busy() {
    return this.running;
  }

  /**
   * Change size / hash without tearing the pool down (no race with a warm→run in flight).
   * Takes effect at the next ensure(): extra workers are dropped, new ones get the new hash;
   * existing workers keep their hash until they are respawned (idle termination).
   */
  configure({ size, hashMb }: { size?: number; hashMb?: number }) {
    if (size !== undefined) this.opts.size = Math.max(1, size);
    if (hashMb !== undefined) this.opts.hashMb = hashMb;
  }

  private spawn(): Slot {
    const engine = new UciEngine(this.opts.createPort());
    const ready = engine.init({ hashMb: this.opts.hashMb }).then(() => {
      this.engineName = engine.name;
    });
    ready.catch(() => {}); // observed by whoever awaits; avoid unhandled-rejection noise
    return { engine, ready, busy: false };
  }

  private ensure() {
    clearTimeout(this.idleTimer);
    for (const s of this.slots) if (s.engine.isDead) s.engine.terminate();
    this.slots = this.slots.filter((s) => !s.engine.isDead);
    while (this.slots.length > this.opts.size) this.slots.pop()!.engine.terminate();
    while (this.slots.length < this.opts.size) this.slots.push(this.spawn());
  }

  /** Warm up workers and return the engine name (id name). Safe to call during a run. */
  async warm(): Promise<string> {
    if (this.running) {
      await Promise.allSettled(this.slots.map((s) => s.ready));
      return this.engineName;
    }
    this.ensure();
    try {
      await Promise.all(this.slots.map((s) => s.ready));
    } finally {
      this.scheduleIdle();
    }
    return this.engineName;
  }

  /**
   * Analyse jobs; resolves with results by job index.
   * `priority(index)` lower = sooner (e.g. distance from the viewed ply).
   */
  async run(
    jobs: Job[],
    limits: Omit<SearchLimits, "multipv">,
    {
      signal,
      onResult,
      priority,
      newGame = true,
    }: {
      signal?: AbortSignal;
      onResult?: (job: Job, r: SearchResult) => void;
      priority?: (index: number) => number;
      newGame?: boolean;
    } = {},
  ): Promise<Map<number, SearchResult>> {
    // One run at a time. A review and the batch queue share this pool, so a second caller waits
    // its turn. ponytail: FIFO without preemption (a review waits for the batch's current game).
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const prev = this.tail;
    this.tail = prev.then(() => mine);
    try {
      await abortable(prev, signal);
    } catch (e) {
      release();
      throw e;
    }
    this.running = true;
    const results = new Map<number, SearchResult>();
    const queue = [...jobs];
    const retries = new Map<number, number>();
    const maxRetries = this.opts.maxRetries ?? 2;
    let failed = false;

    const next = (): Job | undefined => {
      if (!queue.length || failed || signal?.aborted) return undefined;
      if (!priority) return queue.shift();
      let bi = 0;
      for (let i = 1; i < queue.length; i++)
        if (priority(queue[i].index) < priority(queue[bi].index)) bi = i;
      return queue.splice(bi, 1)[0];
    };

    const internal = new AbortController(); // stops siblings when one worker fails
    const runSignal = signal ? AbortSignal.any([signal, internal.signal]) : internal.signal;
    const generation = this.generation;

    const worker = async (slotIdx: number): Promise<void> => {
      let slot = this.slots[slotIdx];
      let spawnAttempts = 0;
      /** (Re)spawn until init succeeds or the retry budget is spent. */
      const prepare = async (respawnFirst: boolean) => {
        for (let fresh = respawnFirst; ; fresh = true) {
          if (fresh) {
            if (generation !== this.generation) throw abortError(runSignal); // pool terminated mid-run
            slot.engine.terminate();
            slot = this.slots[slotIdx] = this.spawn();
          }
          try {
            await abortable(slot.ready, runSignal);
            if (newGame) await abortable(slot.engine.newGame(), runSignal);
            return;
          } catch (e) {
            if (runSignal.aborted || !(e instanceof EngineCrashed) || ++spawnAttempts > maxRetries)
              throw e;
          }
        }
      };
      await prepare(false);
      for (let job = next(); job; job = next()) {
        slot.busy = true;
        try {
          const r = await slot.engine.search(
            job.fen,
            { ...limits, multipv: job.multipv },
            runSignal,
          );
          results.set(job.index, r);
          onResult?.(job, r);
        } catch (e) {
          if (runSignal.aborted) return;
          if (!(e instanceof EngineCrashed)) throw e;
          const n = (retries.get(job.index) ?? 0) + 1;
          retries.set(job.index, n);
          if (n > maxRetries) throw e;
          queue.unshift(job);
          await prepare(true);
        } finally {
          slot.busy = false;
        }
      }
    };

    try {
      this.ensure();
      await Promise.allSettled(
        this.slots.map((_, i) =>
          worker(i).catch((e) => {
            failed = true;
            internal.abort(e);
            throw e;
          }),
        ),
      );
      if (signal?.aborted) throw abortError(signal);
      if (internal.signal.aborted) throw internal.signal.reason; // first worker failure
      return results;
    } finally {
      this.running = false;
      this.scheduleIdle();
      release();
    }
  }

  private scheduleIdle() {
    clearTimeout(this.idleTimer);
    // spec §6.3: free workers after 60 s idle while the page is hidden; re-check while visible.
    this.idleTimer = setTimeout(() => {
      if (this.running) return;
      if ((this.opts.isHidden ?? pageHidden)()) this.terminate();
      else this.scheduleIdle();
    }, this.opts.idleMs ?? 60_000);
  }

  terminate() {
    this.generation++;
    clearTimeout(this.idleTimer);
    for (const s of this.slots) s.engine.terminate();
    this.slots = [];
  }
}
