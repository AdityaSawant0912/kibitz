import type { Metadata } from "next";
import { Analyzer } from "./Analyzer";

export const metadata: Metadata = {
  title: "Analyze",
  description:
    "Paste a PGN or FEN, set up any position, and analyse it with Stockfish in your browser.",
};

export default function AnalyzePage() {
  return <Analyzer />;
}
