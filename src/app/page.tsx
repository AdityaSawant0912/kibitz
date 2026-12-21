import Link from "next/link";
import { DemoBoard } from "@/components/landing/DemoBoard";
import { LabelGlyph } from "@/components/labels/LabelGlyph";
import { BenchTeaser } from "@/components/landing/BenchTeaser";
import { APP_NAME, EXTENSION_NAME } from "@/lib/core/app";
import type { Label } from "@/lib/core/types";
import { UsernameForm } from "./games/UsernameForm";

const STEPS = [
  {
    n: "01",
    t: "Fetch",
    d: "Type a chess.com username. Recent games load straight from chess.com's public API.",
  },
  {
    n: "02",
    t: "Analyze on your device",
    d: "Stockfish 19 runs in your browser across all your CPU cores. Nothing is uploaded.",
  },
  {
    n: "03",
    t: "Review",
    d: "Every move labelled, accuracy per phase, the eval graph and the moments that decided the game.",
  },
];

const FEATURES: { t: string; d: string; label: Label }[] = [
  {
    t: "Move labels",
    d: "Brilliant to Blunder, with Great and Miss — each with its own shape, not just a colour.",
    label: "brilliant",
  },
  {
    t: "Accuracy by phase",
    d: "Opening, middlegame and endgame scored separately, using the published Lichess method.",
    label: "best",
  },
  {
    t: "Eval graph",
    d: "Win chances over the whole game with phase bands. Click any point to jump there.",
    label: "great",
  },
  {
    t: "Key moments",
    d: "First blunder, turning points and missed wins. Step through them with J and K.",
    label: "miss",
  },
  {
    t: "Stats across games",
    d: "Average accuracy, blunders per game and your weakest phase, computed locally.",
    label: "excellent",
  },
  {
    t: "Browser extension",
    d: `${EXTENSION_NAME} opens a review when a game ends. It stays idle while you play.`,
    label: "book",
  },
];

const FAQ = [
  {
    q: "Is this allowed by chess.com's fair-play rules?",
    a: `${APP_NAME} only reviews finished games. The engine never loads during a live game, and the extension does nothing until a game is confirmed over. Never use engine help during live games.`,
  },
  {
    q: "Will my accuracy match chess.com's?",
    a: "Close, not identical. chess.com's formula isn't public, so we use Lichess's open method. On 30 test games we averaged 4.8 points off (we read about 3 points higher), and 60% of games were within 5 points.",
  },
  {
    q: "How fast is it?",
    a: "On our 16-core test machine a 40-move game took about 10 seconds at the Standard preset with 8 engine workers, and 17.5 seconds with 4. Expect roughly 1.5–2× that on a typical 4-core laptop. You can browse the game while it runs, and results are cached.",
  },
  {
    q: "What do you store?",
    a: "Nothing on any server. Games, evaluations and reviews live in your browser's storage. You can export or delete them in Settings.",
  },
  {
    q: "Which engine is it?",
    a: `Stockfish 19, compiled to WebAssembly (GPL-3.0). ${APP_NAME} itself is open source under the GPL too.`,
  },
];

export const metadata = {
  title: { absolute: `${APP_NAME} · Free chess game review in your browser` },
  description:
    "Move labels, accuracy by phase, eval graph and key moments for your chess.com games, computed by Stockfish in your browser. No account, no upload.",
};

export default function Home() {
  return (
    <main id="main" className="flex-1">
      <section className="mx-auto grid w-full max-w-[1200px] items-center gap-10 px-4 pt-12 pb-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16 lg:px-6 lg:pt-20">
        <div>
          <p className="mb-4 font-mono text-xs tracking-[0.2em] text-fg-faint uppercase">
            Free chess game review
          </p>
          <h1 className="font-display text-5xl leading-[1.02] font-bold tracking-tight text-balance sm:text-6xl">
            Review every game. <span className="text-accent">Locally.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-fg-dim">
            Move-by-move labels, accuracy and key moments for your chess.com games — computed by
            Stockfish right in your browser. No account, no upload.
          </p>
          <div className="mt-8 max-w-xl">
            <UsernameForm size="lg" />
            <p className="mt-3 text-sm text-fg-dim">
              or{" "}
              <Link
                href="/analyze"
                className="text-fg underline underline-offset-4 hover:text-accent"
              >
                paste a PGN
              </Link>
            </p>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[520px]">
          <DemoBoard />
        </div>
      </section>

      <section aria-labelledby="how" className="border-y border-line bg-panel">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-14 lg:px-6">
          <h2 id="how" className="font-display mb-8 text-2xl font-semibold">
            How it works
          </h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="border-t border-line-strong pt-4">
                <span className="font-mono text-sm text-accent">{s.n}</span>
                <h3 className="font-display mt-1 text-lg font-semibold">{s.t}</h3>
                <p className="mt-1 text-fg-dim">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section
        aria-labelledby="features"
        className="mx-auto w-full max-w-[1200px] px-4 py-16 lg:px-6"
      >
        <h2 id="features" className="font-display mb-8 text-2xl font-semibold">
          What you get
        </h2>
        <ul className="grid gap-px overflow-hidden rounded-[var(--radius-lg)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <li key={f.t} className="bg-bg p-6">
              <LabelGlyph label={f.label} size={28} />
              <h3 className="font-display mt-4 text-lg font-semibold">{f.t}</h3>
              <p className="mt-1 text-fg-dim">{f.d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="Privacy and speed"
        className="mx-auto w-full max-w-[1200px] px-4 lg:px-6"
      >
        <div className="flex flex-col gap-6 rounded-[var(--radius-lg)] border border-line bg-panel p-8 md:flex-row md:items-center md:justify-between">
          <p className="font-display text-2xl font-semibold text-balance">
            Runs in your browser. <span className="text-fg-dim">No servers. No account.</span>
          </p>
          <BenchTeaser />
        </div>
      </section>

      <section
        aria-labelledby="ext"
        className="mx-auto grid w-full max-w-[1200px] items-center gap-10 px-4 py-16 md:grid-cols-2 lg:px-6"
      >
        <div>
          <h2 id="ext" className="font-display text-2xl font-semibold">
            {EXTENSION_NAME}
          </h2>
          <p className="mt-3 text-fg-dim">
            Finish a game on chess.com and get one-click access to its full review. The extension
            only runs on chess.com, stays completely idle while a game is in progress, and loads
            nothing engine-related until the game is over.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href="https://chromewebstore.google.com/detail/kibitz-for-chesscom/pmjhjkjlomlhmnciljinkknnfhnicaac"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 font-medium text-[var(--accent-fg)]"
            >
              Get it on the Chrome Web Store
            </a>
            <span className="px-1 py-2 text-sm text-fg-dim">Free. Chrome, Brave and Edge.</span>
          </div>
        </div>
        <div
          className="rounded-[var(--radius-lg)] border border-line bg-panel p-5"
          aria-hidden="true"
        >
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-fg-dim">Game over · 1-0</span>
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-[var(--accent-fg)]">
              Review with {APP_NAME}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(["w", "b"] as const).map((c, k) => (
              <div key={c} className="rounded-[var(--radius)] bg-panel-2 p-3">
                <div className="font-mono text-2xl font-semibold tabular-nums">
                  {k ? "84.1" : "97.7"}
                </div>
                <div className="text-xs text-fg-dim">accuracy</div>
                <div className="mt-2 flex gap-1">
                  {(k
                    ? ["inaccuracy", "mistake", "best"]
                    : ["brilliant", "great", "brilliant"]
                  ).map((l, i) => (
                    <LabelGlyph key={i} label={l as Label} size={18} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="faq" className="mx-auto w-full max-w-[800px] px-4 pb-8 lg:px-6">
        <h2 id="faq" className="font-display mb-6 text-2xl font-semibold">
          FAQ
        </h2>
        <div className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {f.q}
                <span
                  aria-hidden
                  className="font-mono text-fg-faint transition-transform duration-[var(--dur-fast)] group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-2 text-fg-dim">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
