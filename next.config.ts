import type { NextConfig } from "next";

// Enforced CSP (spec §8.9). 'wasm-unsafe-eval' for Stockfish; workers are same-origin files.
// 'unsafe-inline' scripts: Next's inline RSC bootstrap needs it on prerendered (PPR /
// cacheComponents) pages, and nonces require fully dynamic rendering (see
// node_modules/next/dist/docs/app/guides/content-security-policy.md). Everything else is
// locked to 'self'; no third-party origins except the chess.com API, its avatar CDN and the
// owner's analytics collector when configured.
// Optional analytics collector (owner's self-hosted Vantage), origin only; unset = no analytics.
const vantage = (() => {
  try {
    return process.env.NEXT_PUBLIC_VANTAGE_ENDPOINT
      ? new URL(process.env.NEXT_PUBLIC_VANTAGE_ENDPOINT).origin
      : undefined;
  } catch {
    return undefined;
  }
})();
const csp = [
  "default-src 'self'",
  // Dev only: React's dev build uses eval for error overlays and stack reconstruction.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.chesscomfiles.com",
  "font-src 'self'",
  `connect-src 'self' https://api.chess.com${vantage ? ` ${vantage}` : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/engine/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/engine/:file*.wasm",
        headers: [{ key: "Content-Type", value: "application/wasm" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
