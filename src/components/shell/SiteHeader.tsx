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
      <div className="mx-auto flex min-h-14 w-full max-w-[1400px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:gap-x-6 lg:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-display text-lg font-bold tracking-tight"
        >
          <Logo size={24} />
          {/* Name hides on very narrow phones so the four nav links fit; the logo keeps a label. */}
          <span className="max-[419px]:sr-only">{APP_NAME}</span>
        </Link>
        <Suspense fallback={<NavLinksInner path="" />}>
          <NavLinks />
        </Suspense>
        <QueueIndicator />
      </div>
    </header>
  );
}
