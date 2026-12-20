import Link from "next/link";
import { APP_NAME } from "@/lib/core/app";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto grid w-full max-w-[1400px] gap-6 px-4 py-8 text-sm text-fg-dim sm:grid-cols-[1fr_auto] lg:px-6">
        <div className="space-y-1">
          <p>
            <span className="font-display font-semibold text-fg">{APP_NAME}</span> — free game
            review that runs in your browser.
          </p>
          <p>
            Analysis by{" "}
            <a
              className="underline underline-offset-2 hover:text-fg"
              href="https://stockfishchess.org"
              rel="noopener noreferrer"
              target="_blank"
            >
              Stockfish
            </a>{" "}
            (GPL-3.0). Not affiliated with chess.com or Lumi Chess.
          </p>
          <p className="text-fg-faint">
            Post-game analysis only. Don&apos;t use engine assistance during live games.
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="flex flex-wrap gap-x-4 gap-y-1 sm:flex-col sm:items-end"
        >
          <Link className="hover:text-fg" href="/privacy">
            Privacy &amp; fair play
          </Link>
          <Link className="hover:text-fg" href="/privacy#licenses">
            Licenses
          </Link>
          <Link className="hover:text-fg" href="/settings">
            Settings
          </Link>
        </nav>
      </div>
    </footer>
  );
}
