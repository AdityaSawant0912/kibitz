import { ImageResponse } from "next/og";
import { APP_NAME } from "@/lib/core/app";

export const alt = `${APP_NAME} — free chess game review in your browser`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SQ = ["#c9d3e3", "#6c7d9c"];
const BADGES: Record<number, { c: string; t: string }> = {
  19: { c: "#22c7bf", t: "!!" },
  42: { c: "#eb4d4b", t: "??" },
  29: { c: "#4c8dff", t: "!" },
};

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: "#0a0e15",
        color: "#e8ecf4",
        padding: 72,
        alignItems: "center",
        gap: 64,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 24 }}>
        <div
          style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "#c2f54a",
              display: "flex",
            }}
          />
          {APP_NAME}
        </div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>
          Review every game. Locally.
        </div>
        <div style={{ fontSize: 30, color: "#95a0b5" }}>
          Move labels, accuracy and key moments — Stockfish runs in your browser. Free, no account.
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          width: 400,
          height: 400,
          borderRadius: 12,
          overflow: "hidden",
        }}
      >
        {Array.from({ length: 64 }, (_, i) => (
          <div
            key={i}
            style={{
              width: 50,
              height: 50,
              background: SQ[(i + Math.floor(i / 8)) % 2],
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {BADGES[i] && (
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  background: BADGES[i].c,
                  color: "#0a0e15",
                  fontSize: 20,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {BADGES[i].t}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>,
    size,
  );
}
