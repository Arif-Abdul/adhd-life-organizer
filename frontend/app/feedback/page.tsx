"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import { ApiError, listFeedback, me, type FeedbackItem } from "@/lib/api";

/** Admin-only feedback inbox. `is_admin` grants feedback viewing only. */
export default function FeedbackAdminPage() {
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const user = await me();
      const admin = Boolean(user.is_admin);
      setIsAdmin(admin);
      if (admin) setItems(await listFeedback());
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load feedback");
      }
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="pb-24 md:pb-10">
      <AppNav />
      <main className="app-shell flex flex-col gap-5 py-6">
        <section className="flex flex-col gap-1 pt-1">
          <span className="section-kicker text-[var(--accent)]">Admin</span>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Feedback</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Tester feedback + auto-logged context. Admin grants viewing only; no task data.
          </p>
        </section>

        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : isAdmin === false ? (
          <div className="card p-6 text-center">
            <p className="text-sm text-[var(--text)] font-medium">Admin only.</p>
            <p className="mt-1 text-sm text-[var(--text-muted)]">You need feedback-admin access to see this.</p>
            <Link href="/dashboard" className="btn-secondary mt-4 inline-block">Go to Today</Link>
          </div>
        ) : error ? (
          <p className="text-sm text-[var(--danger)]">{error}</p>
        ) : items.length === 0 ? (
          <div className="card-muted p-6 text-center text-sm text-[var(--text-muted)]">No feedback yet.</div>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((f) => (
              <li key={f.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-faint)]">
                  <span>
                    <span className="font-medium text-[var(--text-muted)]">{f.feature ?? "—"}</span>
                    {f.page ? ` · ${f.page}` : ""}
                  </span>
                  <span>{new Date(f.created_at).toLocaleString()}{f.user_id != null ? ` · user #${f.user_id}` : " · anonymous"}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-[var(--text)]">{f.feedback}</p>
                {f.device ? <p className="mt-2 text-xs text-[var(--text-muted)] break-all">{f.device}</p> : null}
                <div className="mt-1 text-[11px] text-[var(--text-faint)]">
                  {[f.user_agent, f.language, f.timezone, f.screen, f.url].filter(Boolean).join(" · ")}
                  {f.client_timestamp ? ` · client ${new Date(f.client_timestamp).toLocaleString()}` : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
