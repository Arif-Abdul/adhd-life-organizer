"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import { ApiError, getRecoveryPlan, updateTask, type RecoveryPlan, type Task } from "@/lib/api";

export default function RecoveryPage() {
  const [plan, setPlan] = useState<RecoveryPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlan(await getRecoveryPlan());
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load recovery plan");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function moveToToday(task: Task) {
    setBusyId(task.id);
    setError(null);
    try {
      const todayEvening = new Date();
      todayEvening.setHours(17, 0, 0, 0);
      await updateTask(task.id, { due_at: todayEvening.toISOString(), status: "To do" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reschedule task");
    } finally {
      setBusyId(null);
    }
  }

  async function setStatus(task: Task, status: "Postponed" | "Archived") {
    setBusyId(task.id);
    setError(null);
    try {
      await updateTask(task.id, { status });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update task");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div>
            <span className="section-kicker text-[var(--accent)]">Recovery Mode</span>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Make a simpler plan</h1>
          </div>
          <Link href="/dashboard" className="btn-secondary h-9 px-4 text-xs">
            Back to Today
          </Link>
        </div>

        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

        {loading ? (
          <div className="card p-6 text-sm text-[var(--text-muted)]">Looking at your schedule…</div>
        ) : plan ? (
          <>
            <section className="card p-5 sm:p-6">
              <p className="text-base font-medium text-[var(--text)]">{plan.message}</p>
              {plan.recommended_next ? (
                <div className="card-muted mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <span className="section-kicker">One small next step</span>
                    <p className="mt-1 text-base font-semibold text-[var(--text)]">{plan.recommended_next.title}</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{plan.reason}</p>
                  </div>
                  <Link href={`/focus?taskId=${plan.recommended_next.id}`} className="btn-primary h-9 px-4 text-xs">
                    Start focus
                  </Link>
                </div>
              ) : null}
            </section>

            {plan.fixed_commitments.length > 0 ? (
              <section className="card p-5 sm:p-6">
                <h2 className="section-kicker mb-3">Fixed today</h2>
                <ul className="flex flex-col gap-2">
                  {plan.fixed_commitments.map((task) => (
                    <li key={task.id} className="card-muted flex items-center justify-between gap-3 px-4 py-3 text-sm">
                      <Link href={`/tasks/${task.id}`} className="font-medium text-[var(--text)] hover:text-[var(--accent)]">
                        {task.title}
                      </Link>
                      <span className="text-xs text-[var(--text-muted)]">
                        {task.scheduled_start
                          ? new Date(task.scheduled_start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="card p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="section-kicker">Needs a gentler plan</h2>
                <span className="text-xs text-[var(--text-muted)]">{plan.overdue_tasks.length} overdue</span>
              </div>

              {plan.overdue_tasks.length === 0 ? (
                <div className="card-muted py-6 text-center text-sm text-[var(--text-muted)]">
                  Nothing overdue. You can pick any task from Today whenever you&apos;re ready.
                </div>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {plan.overdue_tasks.map((task) => (
                    <li key={task.id} className="card-muted flex flex-col gap-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/tasks/${task.id}`} className="font-medium text-[var(--text)] hover:text-[var(--accent)]">
                          {task.title}
                        </Link>
                        <span className="pill shrink-0">{task.priority}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === task.id}
                          onClick={() => void moveToToday(task)}
                          className="btn-primary h-8 px-3 text-xs"
                        >
                          Move to today
                        </button>
                        <button
                          type="button"
                          disabled={busyId === task.id}
                          onClick={() => void setStatus(task, "Postponed")}
                          className="btn-secondary h-8 px-3 text-xs"
                        >
                          Postpone
                        </button>
                        <Link href={`/focus?taskId=${task.id}`} className="btn-ghost h-8 px-3 text-xs">
                          Focus now
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === task.id}
                          onClick={() => void setStatus(task, "Archived")}
                          className="btn-ghost h-8 px-3 text-xs"
                        >
                          Let go (archive)
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
