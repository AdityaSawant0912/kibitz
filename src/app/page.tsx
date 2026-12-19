import { APP_NAME } from "@/lib/core/app";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
      <h1 className="font-display text-6xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-fg-dim">Chess game review, on your device. Work in progress.</p>
    </main>
  );
}
