"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { normalizeUsername } from "@/lib/chesscom/normalize";

export function UsernameForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          router.push(`/games/${normalizeUsername(value)}`);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <label htmlFor="username" className="text-fg-dim text-sm">
        chess.com username
      </label>
      <div className="flex gap-2">
        <input
          id="username"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          className="border-line bg-panel flex-1 rounded-md border px-3 py-2"
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? "username-error" : undefined}
        />
        <button className="bg-accent rounded-md px-4 py-2 font-semibold text-black">
          Review my games
        </button>
      </div>
      {error && (
        <p id="username-error" role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}
