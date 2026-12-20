import { UsernameForm } from "../games/UsernameForm";

export const metadata = { title: "Stats" };

export default function StatsIndexPage() {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-16"
    >
      <div>
        <h1 className="font-display text-4xl font-bold">Stats</h1>
        <p className="mt-2 text-fg-dim">
          Trends across the games you&apos;ve analyzed on this device.
        </p>
      </div>
      <UsernameForm autoFocus base="/stats" />
    </main>
  );
}
