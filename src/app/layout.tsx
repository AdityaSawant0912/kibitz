import type { Metadata } from "next";
import { Suspense } from "react";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { Analytics } from "@/components/shell/Analytics";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { APP_NAME } from "@/lib/core/app";
import { APPEARANCE_SCRIPT } from "@/lib/settings";
import "./globals.css";

const display = Space_Grotesk({
  variable: "--font-display-src",
  subsets: ["latin"],
  display: "swap",
  preload: false, // headings only; swaps in. Body (Inter) is the LCP text and stays preloaded.
});
const body = Inter({ variable: "--font-body-src", subsets: ["latin"], display: "swap" });
const mono = JetBrains_Mono({
  variable: "--font-mono-src",
  subsets: ["latin"],
  display: "swap",
  preload: false, // small labels and numbers only
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://kibitz.adityasawant.dev"),
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description:
    "Free chess game review that runs in your browser: move labels, accuracy by phase, eval graph and key moments for your chess.com games.",
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: APP_NAME, url: "./" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        {/* Pre-paint theme/board/motion from saved settings (avoids a flash of the wrong theme). */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        <SiteHeader />
        {children}
        <SiteFooter />
        <Suspense fallback={null}>
          <Analytics />
        </Suspense>
      </body>
    </html>
  );
}
