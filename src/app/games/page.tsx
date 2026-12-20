import { UsernameForm } from "./UsernameForm";

export const metadata = { title: "Games" };

export default function GamesPage() {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-4 py-16"
    >
      <h1 className="font-display text-4xl font-bold">Your games</h1>
      <UsernameForm autoFocus />
    </main>
  );
}
