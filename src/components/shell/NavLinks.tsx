"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/games", name: "Games" },
  { href: "/analyze", name: "Analyze" },
  { href: "/stats", name: "Stats" },
  { href: "/settings", name: "Settings" },
];

export function NavLinks() {
  return <NavLinksInner path={usePathname()} />;
}

/** Also the Suspense fallback (no active state) for prerendered dynamic routes. */
export function NavLinksInner({ path }: { path: string }) {
  return (
    <nav
      aria-label="Main"
      className="-mr-2 ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto text-sm sm:gap-1"
    >
      {LINKS.map((l) => {
        const active =
          path === l.href ||
          path.startsWith(`${l.href}/`) ||
          (l.href === "/games" && path.startsWith("/review"));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-[var(--radius-sm)] px-2.5 py-1.5 sm:px-3 whitespace-nowrap transition-colors duration-[var(--dur-fast)] ${
              active ? "bg-panel-2 text-fg" : "text-fg-dim hover:text-fg"
            }`}
          >
            {l.name}
          </Link>
        );
      })}
    </nav>
  );
}
