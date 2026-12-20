import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex max-w-xl flex-1 flex-col justify-center p-8">
      <p className="font-mono text-sm text-fg-faint">404</p>
      <h1 className="font-display mt-1 mb-2 text-3xl font-bold">That square is empty.</h1>
      <p className="mb-6 text-fg-dim">The page you were looking for doesn&apos;t exist.</p>
      <div className="flex gap-3">
        <Link
          href="/games"
          className="rounded-[var(--radius-sm)] bg-accent px-4 py-2 font-medium text-[var(--accent-fg)]"
        >
          Review your games
        </Link>
        <Link href="/" className="rounded-[var(--radius-sm)] border border-line px-4 py-2">
          Home
        </Link>
      </div>
    </main>
  );
}
