import type { Metadata } from "next";
import { Suspense } from "react";
import { ReviewView } from "./ReviewView";

export const metadata: Metadata = { title: "Game review" };

export default function ReviewPage() {
  return (
    <Suspense fallback={<p className="p-8 text-fg-dim">Loading…</p>}>
      <ReviewView />
    </Suspense>
  );
}
