import Link from "next/link";
import { APP_NAME } from "@/lib/core/app";
import { Logo } from "./Logo";
import { Suspense } from "react";
import { NavLinks, NavLinksInner } from "./NavLinks";
import { QueueIndicator } from "./QueueIndicator";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_oklab,var(--bg)_86%,transparent)] backdrop-blur">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-[var(--accent-fg)]"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center gap-6 px-4 lg:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-lg font-bold tracking-tight"
        >
          <Logo size={24} />
          {APP_NAME}
        </Link>
        <Suspense fallback={<NavLinksInner path="" />}>
          <NavLinks />
        </Suspense>
        <QueueIndicator />
      </div>
    </header>
  );
}
