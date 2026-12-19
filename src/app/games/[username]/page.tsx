import { Suspense } from "react";
import { GamesList } from "./GamesList";

export default function UserGamesPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 p-8">
      <Suspense fallback={<p className="text-fg-dim">Loading…</p>}>
        <GamesList />
      </Suspense>
    </main>
  );
}
