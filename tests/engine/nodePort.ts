import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import type { EnginePort } from "@/lib/engine/uci";

const require = createRequire(import.meta.url);
const enginePath = (require("stockfish") as { findEngine: (k: string) => string }).findEngine(
  "lite-single",
);

/** stockfish.js lite single-threaded as a child process speaking UCI over stdio. */
export function nodePort(): EnginePort {
  const child = spawn(process.execPath, [enginePath], { stdio: ["pipe", "pipe", "inherit"] });
  const rl = createInterface({ input: child.stdout });
  let errCb: (e: unknown) => void = () => {};
  child.on("error", (e) => errCb(e));
  return {
    post: (cmd) => child.stdin.write(cmd + "\n"),
    onLine: (cb) => rl.on("line", cb),
    onError: (cb) => (errCb = cb),
    terminate: () => child.kill(),
  };
}
