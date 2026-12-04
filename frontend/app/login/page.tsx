"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { forgotPassword, login, resetPassword } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [showReset, setShowReset] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login({ email, password });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setLoading(false);
    }
  }

  async function onRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResetNotice(null);
    setResetBusy(true);
    try {
      const res = await forgotPassword(resetEmail);
      if (res.reset_token) {
        setResetToken(res.reset_token);
        setResetNotice("Development reset token generated below. Choose your new password.");
      } else {
        setResetNotice(res.detail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not request password reset");
    } finally {
      setResetBusy(false);
    }
  }

  async function onConfirmReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResetNotice(null);
    setResetBusy(true);
    try {
      const res = await resetPassword(resetToken, newPassword);
      setResetNotice(`${res.detail} You can now log in.`);
      setShowReset(false);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
    } finally {
      setResetBusy(false);
    }
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-4 py-16">
      <div className="card w-full max-w-md p-8">
        <Link href="/" className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">
          ADHD Life Organizer
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--text)]">
          {showReset ? "Reset password" : "Welcome back"}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          {showReset
            ? "Request a reset token and set a new password."
            : "Log in to your private organizer."}
        </p>

        {!showReset ? (
          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
              />
            </label>

            {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
            {resetNotice ? <p className="text-sm text-[var(--success)]">{resetNotice}</p> : null}

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? "Logging in…" : "Log in"}
            </button>

            {/* Shared disposable tester account (no admin, no real data). */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
              <p className="font-semibold text-[var(--text)]">Demo tester account (this instance)</p>
              <p className="mt-1">
                Email: <code className="rounded bg-[var(--surface)] px-1 py-0.5 text-[var(--text)]">tester@example.com</code>
              </p>
              <p className="mt-0.5">
                Password: <code className="rounded bg-[var(--surface)] px-1 py-0.5 text-[var(--text)]">tester-pass-123</code>
              </p>
              <button
                type="button"
                onClick={() => {
                  setEmail("tester@example.com");
                  setPassword("tester-pass-123");
                  setError(null);
                }}
                className="mt-2 font-medium text-[var(--accent)] hover:underline"
              >
                Fill in tester details
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowReset(true);
                setResetEmail(email);
                setError(null);
              }}
              className="text-center text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              Forgot your password?
            </button>
          </form>
        ) : (
          <div className="mt-6 flex flex-col gap-4">
            <form onSubmit={onRequestReset} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
                Account email
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className="input"
                />
              </label>
              <button type="submit" disabled={resetBusy} className="btn-secondary w-full">
                {resetBusy ? "Requesting…" : "Request reset token"}
              </button>
            </form>

            <form onSubmit={onConfirmReset} className="flex flex-col gap-3 border-t pt-4">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
                Reset token
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="input"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
                New password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input"
                />
              </label>
              {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
              {resetNotice ? <p className="text-sm text-[var(--success)]">{resetNotice}</p> : null}
              <button type="submit" disabled={resetBusy || !resetToken || newPassword.length < 8} className="btn-primary w-full">
                Save new password
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setShowReset(false);
                setError(null);
              }}
              className="text-center text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              Back to log in
            </button>
          </div>
        )}

        <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
