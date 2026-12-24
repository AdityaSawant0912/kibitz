import type { EnginePort } from "@/lib/engine/uci";

export interface FakeStats {
  searches: number;
  spawned: number;
  alive: number;
}

/** Scripted fake UCI engine: answers instantly with a deterministic eval per FEN. */
export function fakeEngineFactory(
  opts: {
    delayMs?: number;
    crashOnFen?: string;
    crashTimes?: number;
    score?: (fen: string) => number;
    depth?: (fen: string) => number;
    /** First N spawned engines crash during the `uci` handshake. */
    crashOnInit?: number;
    /** Ignore `stop` (simulates a hung worker). */
    ignoreStop?: boolean;
    throwOnCreate?: boolean;
    /** Answer `bestmove` without any `info` line. */
    noInfo?: boolean;
  } = {},
) {
  const stats: FakeStats = { searches: 0, spawned: 0, alive: 0 };
  let crashes = 0;
  const create = (): EnginePort => {
    if (opts.throwOnCreate) throw new Error("no workers");
    stats.spawned++;
    const crashInit = stats.spawned <= (opts.crashOnInit ?? 0);
    stats.alive++;
    let lineCb: (l: string) => void = () => {};
    let errCb: (e: unknown) => void = () => {};
    let fen = "";
    let multipv = 1;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let dead = false;
    const emit = (l: string) => queueMicrotask(() => !dead && lineCb(l));
    const finish = () => {
      const s = opts.score?.(fen) ?? 10;
      const d = opts.depth?.(fen) ?? 5;
      for (let k = 1; k <= (opts.noInfo ? 0 : multipv); k++) {
        emit(
          `info depth ${d} seldepth 7 multipv ${k} score cp ${s - (k - 1) * 50} nodes 1000 nps 50000 pv e2e4 e7e5`,
        );
      }
      emit("bestmove e2e4");
    };
    return {
      post(cmd) {
        if (dead) return;
        if (cmd === "uci") {
          if (crashInit) {
            queueMicrotask(() => errCb(new Error("init boom")));
            return;
          }
          emit("id name FakeFish 1");
          emit("uciok");
        } else if (cmd === "isready") emit("readyok");
        else if (cmd.startsWith("setoption name MultiPV value "))
          multipv = Number(cmd.split(" ").pop());
        else if (cmd.startsWith("position fen ")) fen = cmd.slice(13);
        else if (cmd.startsWith("go")) {
          stats.searches++;
          if (opts.crashOnFen === fen && crashes < (opts.crashTimes ?? 1)) {
            crashes++;
            queueMicrotask(() => errCb(new Error("boom")));
            return;
          }
          pending = setTimeout(finish, opts.delayMs ?? 0);
        } else if (cmd === "stop") {
          if (pending && !opts.ignoreStop) {
            clearTimeout(pending);
            pending = undefined;
            finish();
          }
        }
      },
      onLine: (cb) => (lineCb = cb),
      onError: (cb) => (errCb = cb),
      terminate() {
        if (!dead) stats.alive--;
        dead = true;
        clearTimeout(pending);
      },
    };
  };
  return { create, stats };
}
