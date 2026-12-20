"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { normalizeUsername } from "@/lib/chesscom/normalize";

const LAST_USER = "kibitz.lastUser";

export function UsernameForm({
  autoFocus = false,
  size = "md",
  base = "/games",
}: {
  autoFocus?: boolean;
  size?: "md" | "lg";
  base?: "/games" | "/stats";
}) {
  const router = useRouter();
  // Uncontrolled: text typed before hydration (slow devices) must survive it.
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const last = localStorage.getItem(LAST_USER);
    if (last && input.current && !input.current.value) input.current.value = last;
  }, []);
  const pad = size === "lg" ? "px-4 py-3 text-base" : "px-3 py-2";
  return (
    <form
      className="flex w-full flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const u = normalizeUsername(input.current?.value ?? "");
          localStorage.setItem(LAST_USER, u);
          router.push(`${base}/${u}`);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <label htmlFor="username" className="text-sm text-fg-dim">
        chess.com username
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="username"
          ref={input}
          autoFocus={autoFocus}
          onChange={() => setError(null)}
          placeholder="e.g. hikaru"
          className={`min-w-0 flex-1 rounded-[var(--radius-sm)] border border-line bg-panel placeholder:text-fg-faint ${pad}`}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? "username-error" : undefined}
        />
        <button
          className={`rounded-[var(--radius-sm)] bg-accent font-semibold text-[var(--accent-fg)] hover:brightness-110 ${pad}`}
        >
          Review my games
        </button>
      </div>
      {error && (
        <p id="username-error" role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </form>
  );
}
