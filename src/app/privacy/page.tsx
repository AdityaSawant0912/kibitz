import type { Metadata } from "next";
import { APP_NAME } from "@/lib/core/app";

export const metadata: Metadata = {
  title: "Privacy & fair play",
  description: `What ${APP_NAME} stores, how it uses chess.com's public API, fair-play guarantees and licenses.`,
};

const H2 = "font-display mt-10 mb-3 text-xl font-semibold";

export default function PrivacyPage() {
  return (
    <main
      id="main"
      className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 leading-relaxed text-fg-dim"
    >
      <h1 className="font-display mb-4 text-3xl font-bold text-fg">Privacy &amp; fair play</h1>
      <p>
        {APP_NAME} has no accounts, no cookies and no third-party scripts. Your games and their
        analysis stay in your browser.
      </p>

      <h2 className={`${H2} text-fg`}>Usage analytics</h2>
      <p>
        To see how the site is used and fix problems, the site sends the following to the site
        owner&apos;s own analytics server:
      </p>
      <ul className="my-3 list-disc space-y-1 pl-5">
        <li>
          Pages you visit: time, title, address and the page or site you came from. Addresses can
          include chess.com usernames and game ids.
        </li>
        <li>
          A few actions, such as copying a PGN or FEN, turning on the engine, trying your own line
          or re-running a review.
        </li>
        <li>Page speed measurements, and the text of errors the site runs into.</li>
        <li>
          Device details: browser and operating system, screen and window size, language, time zone,
          touch support, number of processor cores, connection type, and dark-mode and
          reduced-motion preferences.
        </li>
        <li>
          Approximate location (country, region, city), worked out from your IP address. The IP
          address itself is not stored.
        </li>
        <li>
          Random visitor and session ids, kept in your browser&apos;s localStorage, which link your
          visits together. They are not tied to your name or an account.
        </li>
      </ul>
      <p>
        Moves, evaluations and reviews are never sent. This data is only for the owner&apos;s
        personal use: it is never sold or shared.
      </p>

      <h2 className={`${H2} text-fg`}>What is stored, and where</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Games you open, engine evaluations and reviews — in your browser&apos;s IndexedDB, on this
          device only.
        </li>
        <li>Your preferences (theme, analysis preset…) — in localStorage.</li>
        <li>
          The analytics ids above, and any analytics events not sent yet — in localStorage. Clearing
          this site&apos;s data in your browser removes them.
        </li>
        <li>
          You can export or delete your stored games and reviews from{" "}
          <a className="text-fg underline underline-offset-2" href="/settings">
            Settings
          </a>
          .
        </li>
      </ul>

      <h2 className={`${H2} text-fg`}>chess.com data</h2>
      <p>
        Game lists come from chess.com&apos;s public Published-Data API, called directly from your
        browser. We never ask for your chess.com password, never use cookies or log in, and never
        scrape private pages. Responses are cached locally to keep requests to a minimum. {APP_NAME}{" "}
        is not affiliated with chess.com or Lumi Chess.
      </p>

      <h2 className={`${H2} text-fg`}>Fair play</h2>
      <p className="rounded-[var(--radius)] border border-line bg-panel p-4 text-fg">
        {APP_NAME} is for reviewing <strong>finished</strong> games. Don&apos;t use engine
        assistance during live games — it breaks chess.com&apos;s fair-play rules.
      </p>
      <ul className="mt-3 list-disc space-y-1 pl-5">
        <li>
          The engine only loads on post-game pages (review, analyze, stats), or while a batch
          analysis you started is running.
        </li>
        <li>
          The browser extension contains no chess engine. While a game is in progress it only
          watches for the end of the game, and it acts only after two independent signals agree the
          game is over.
        </li>
        <li>
          The extension stores two options in your browser (your chess.com username, if you enter
          it, and whether to ask before opening a review). It sends nothing anywhere: opening a
          review puts the game id and the players&apos; usernames in the new tab&apos;s address, and
          the move list in the part of the address browsers never send to servers.
        </li>
        <li>It never reads the board of a live game.</li>
      </ul>

      <h2 id="licenses" className={`${H2} text-fg`}>
        Licenses
      </h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>{APP_NAME} is free software under the GNU GPL v3.</li>
        <li>
          Engine: Stockfish 19 (WebAssembly build of the <code>stockfish</code> npm package),
          GPL-3.0 —{" "}
          <a
            className="text-fg underline underline-offset-2"
            href="/licenses/stockfish-GPL-3.0.txt"
          >
            license text
          </a>
          .
        </li>
        <li>
          Pieces: &ldquo;cburnett&rdquo; by Colin M.L. Burnett, GPLv2+ —{" "}
          <a className="text-fg underline underline-offset-2" href="/licenses/cburnett-pieces.txt">
            details
          </a>
          .
        </li>
        <li>Opening names: lichess-org/chess-openings, CC0.</li>
        <li>
          Accuracy and phase detection follow Lichess&apos;s open-source methods (AGPL),
          re-implemented.
        </li>
        <li>Fonts: Space Grotesk, Inter, JetBrains Mono (SIL Open Font License).</li>
      </ul>
    </main>
  );
}
