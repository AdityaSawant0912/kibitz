import { UsernameForm } from "./UsernameForm";

export const metadata = { title: "Games" };

export default function GamesPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-8">
      <h1 className="font-display text-4xl font-bold">Your games</h1>
      <UsernameForm />
    </main>
  );
}
