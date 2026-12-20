"use client";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { useEffect } from "react";
import { pageview, track } from "@/lib/analytics";

/** Pageview per route, Web Vitals. Renders nothing; inert without an endpoint. */
export function Analytics() {
  const path = usePathname();
  useEffect(() => pageview(), [path]);
  useReportWebVitals((m) =>
    track("perf.vital", {
      metric: m.name,
      value: Math.round(m.value * 1000) / 1000,
      rating: m.rating ?? null,
    }),
  );
  return null;
}
