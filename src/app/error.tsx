"use client";

import Link from "next/link";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-xl flex-1 p-8">
      <h1 className="font-display mb-2 text-3xl font-bold">Something went wrong</h1>
      <p className="mb-6 text-fg-dim">
        {error instanceof Error && error.message ? error.message : "An unexpected error occurred."}
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 font-medium text-[var(--accent-fg)]"
        >
          Try again
        </button>
        <Link href="/" className="rounded-[var(--radius-sm)] border border-line px-4 py-2">
          Home
        </Link>
      </div>
    </main>
  );
}
