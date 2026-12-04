"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-16">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Something went wrong</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Your saved tasks are safe. You can try this screen again or go back to today.
        </p>
        {error.digest ? (
          <p className="mt-2 text-xs text-[var(--text-faint)]">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={reset} className="btn-primary">
            Try again
          </button>
          <Link href="/dashboard" className="btn-secondary">
            Go to today
          </Link>
        </div>
      </div>
    </div>
  );
}
