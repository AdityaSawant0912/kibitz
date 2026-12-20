import { Suspense } from "react";
import { StatsView } from "./StatsView";

export const metadata = { title: "Stats" };

export default function StatsPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 lg:px-6">
      <Suspense fallback={<p className="text-fg-dim">Loading…</p>}>
        <StatsView />
      </Suspense>
    </main>
  );
}
