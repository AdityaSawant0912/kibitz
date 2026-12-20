import { Suspense } from "react";
import { GamesList } from "./GamesList";

export default function UserGamesPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 lg:px-6">
      <Suspense fallback={<p className="text-fg-dim">Loading…</p>}>
        <GamesList />
      </Suspense>
    </main>
  );
}
