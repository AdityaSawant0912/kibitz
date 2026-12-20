import { Bench } from "./Bench";

export const metadata = { title: "Benchmark", robots: { index: false } };

export default function BenchPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-4xl flex-1 p-8">
      <h1 className="font-display mb-2 text-3xl font-bold">Engine benchmark</h1>
      <p className="text-fg-dim mb-6 text-sm">
        Fixed 40-move game, analysed on this device. Results stay in this browser.
      </p>
      <Bench />
    </main>
  );
}
