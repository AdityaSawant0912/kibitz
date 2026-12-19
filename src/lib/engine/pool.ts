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
}

interface Slot {
  engine: UciEngine;
  ready: Promise<void>;
  busy: boolean;
}

export function defaultPoolSize(): number {
  const hc = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2;
  // ponytail: ~250 MB/worker pessimistic → cap 6 keeps < 1.5 GB. Measured in /dev/bench.
  return Math.max(1, Math.min(hc - 1, 6));
}

export class EnginePool {
  private slots: Slot[] = [];
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  engineName = "Stockfish";

  constructor(private opts: PoolOptions) {}

  get size() {
    return this.opts.size;
  }

  /** Live worker count (for leak tests). */
  get workerCount() {
    return this.slots.length;
  }

  resize(size: number) {
    if (this.running) throw new Error("Cannot resize while analysing");
    this.opts.size = Math.max(1, size);
    this.terminate();
  }

  private spawn(): Slot {
    const engine = new UciEngine(this.opts.createPort());
    const ready = engine.init({ hashMb: this.opts.hashMb }).then(() => {
      this.engineName = engine.name;
    });
    return { engine, ready, busy: false };
  }

  private ensure() {
    clearTimeout(this.idleTimer);
    this.slots = this.slots.filter((s) => !s.engine.isDead);
    while (this.slots.length < this.opts.size) this.slots.push(this.spawn());
  }

  /** Warm up workers and return the engine name (id name). */
  async warm(): Promise<string> {
    this.ensure();
    await Promise.all(this.slots.map((s) => s.ready));
    this.scheduleIdle();
    return this.engineName;
  }

  /**
   * Analyse jobs; resolves with results ordered by job index.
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
    if (this.running) throw new Error("Pool busy");
    this.running = true;
    this.ensure();
    const results = new Map<number, SearchResult>();
    const queue = [...jobs];
    const retries = new Map<number, number>();
    const maxRetries = this.opts.maxRetries ?? 2;

    const next = (): Job | undefined => {
      if (!queue.length) return undefined;
      if (!priority) return queue.shift();
      let bi = 0;
      for (let i = 1; i < queue.length; i++)
        if (priority(queue[i].index) < priority(queue[bi].index)) bi = i;
      return queue.splice(bi, 1)[0];
    };

    const worker = async (slotIdx: number): Promise<void> => {
      let slot = this.slots[slotIdx];
      await slot.ready;
      if (newGame) await slot.engine.newGame();
      for (let job = next(); job && !signal?.aborted; job = next()) {
        slot.busy = true;
        try {
          const r = await slot.engine.search(job.fen, { ...limits, multipv: job.multipv }, signal);
          results.set(job.index, r);
          onResult?.(job, r);
        } catch (e) {
          if (signal?.aborted) break;
          if (!(e instanceof EngineCrashed)) throw e;
          const n = (retries.get(job.index) ?? 0) + 1;
          retries.set(job.index, n);
          if (n > maxRetries) throw e;
          queue.unshift(job);
          slot.engine.terminate();
          slot = this.slots[slotIdx] = this.spawn();
          await slot.ready;
        } finally {
          slot.busy = false;
        }
      }
    };

    try {
      await Promise.all(this.slots.map((_, i) => worker(i)));
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
      return results;
    } finally {
      this.running = false;
      this.scheduleIdle();
    }
  }

  private scheduleIdle() {
    clearTimeout(this.idleTimer);
    // ponytail: terminate after idle regardless of visibility; respawn costs ~100 ms.
    this.idleTimer = setTimeout(() => this.terminate(), this.opts.idleMs ?? 60_000);
  }

  terminate() {
    clearTimeout(this.idleTimer);
    for (const s of this.slots) s.engine.terminate();
    this.slots = [];
  }
}
