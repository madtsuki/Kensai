"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient, authErrorMessage } from "@/lib/authClient";

interface DevAdminOverlayProps {
  readonly email: string;
  readonly password: string;
}

/** `next dev` only (rendered by app/layout.tsx): one-click sign-in as the seeded dev admin. */
export function DevAdminOverlay({ email, password }: DevAdminOverlayProps) {
  const { data: session } = authClient.useSession();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedInAsAdmin = session?.user.email.toLowerCase() === email;

  async function signIn(): Promise<void> {
    setBusy(true);
    setError(null);
    const result = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (result.error) {
      setError(authErrorMessage(result.error, "Sign-in failed. Is the database up and seeded?"));
      return;
    }
    window.location.reload();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-3 right-3 z-[100] rounded border border-fuchsia-500/60 bg-black/80 px-2 py-1 font-mono text-xs text-fuchsia-300"
      >
        DEV
      </button>
    );
  }

  return (
    <div className="fixed bottom-3 right-3 z-[100] w-64 rounded border border-fuchsia-500/60 bg-black/90 p-3 font-mono text-xs text-zinc-200 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold text-fuchsia-300">DEV ADMIN</span>
        <button type="button" onClick={() => setOpen(false)} className="text-zinc-400 hover:text-white" aria-label="Hide dev admin panel">
          ×
        </button>
      </div>
      <div className="mb-2 space-y-0.5 text-zinc-400">
        <div>{email}</div>
        <div>{password}</div>
      </div>
      {signedInAsAdmin ? (
        <div className="flex gap-2">
          <Link href="/admin" className="flex-1 rounded bg-fuchsia-600 px-2 py-1 text-center text-white hover:bg-fuchsia-500">
            Open admin
          </Link>
          <button
            type="button"
            onClick={() => void authClient.signOut().then(() => window.location.reload())}
            className="rounded border border-zinc-600 px-2 py-1 hover:bg-zinc-800"
          >
            Sign out
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => void signIn()}
          className="w-full rounded bg-fuchsia-600 px-2 py-1 text-white hover:bg-fuchsia-500 disabled:opacity-50"
        >
          {busy ? "Signing in…" : "Sign in as admin"}
        </button>
      )}
      {error !== null && <div className="mt-2 text-red-400">{error}</div>}
    </div>
  );
}
