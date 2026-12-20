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
      className="-mr-2 ml-auto flex items-center gap-1 overflow-x-auto text-sm"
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
            className={`rounded-[var(--radius-sm)] px-3 py-1.5 whitespace-nowrap transition-colors duration-[var(--dur-fast)] ${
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
