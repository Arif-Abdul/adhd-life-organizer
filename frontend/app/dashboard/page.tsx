"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import TaskCard from "@/components/TaskCard";
import {
  ApiError,
  completeTask,
  createTask,
  getCalendarEvents,
  getDailyPlan,
  getWeeklySummary,
  listTasks,
  uncompleteTask,
  updateTask,
  type CalendarEvent,
  type DailyPlan,
  type Task,
  type WeeklySummary,
} from "@/lib/api";

const PRIORITY_ORDER: Record<string, number> = { Urgent: 0, High: 1, Normal: 2, Low: 3 };

function isToday(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

function formatDueShort(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function DashboardPage() {
  const router = useRouter();
  const [thought, setThought] = useState("");
  const [captured, setCaptured] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [summary, setSummary] = useState<WeeklySummary | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [skippedIds, setSkippedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const [taskList, dailyPlan, weekly, calEvents] = await Promise.all([
        listTasks(),
        getDailyPlan().catch(() => null),
        getWeeklySummary().catch(() => null),
        getCalendarEvents(todayIso, todayIso).catch(() => []),
      ]);
      setTasks(taskList);
      setPlan(dailyPlan);
      setSummary(weekly);
      setEvents(calEvents);
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load tasks");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setNow(new Date());
    void load();
  }, [load]);

  const hour = now ? now.getHours() : 9;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = now
    ? now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : "";

  const openTasks = useMemo(
    () => tasks.filter((t) => t.status !== "Completed" && t.status !== "Archived"),
    [tasks],
  );
  const rankedOpen = useMemo(
    () =>
      [...openTasks]
        .filter((t) => t.status !== "Postponed")
        .sort((a, b) => {
          const priority = (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2);
          if (priority !== 0) return priority;
          const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
          const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
          return aDue - bDue;
        }),
    [openTasks],
  );

  const overdueCount = useMemo(() => {
    if (!now) return 0;
    const nowMs = now.getTime();
    return openTasks.filter((t) => {
      if (!t.due_at || t.status === "Postponed") return false;
      const dueMs = new Date(t.due_at).getTime();
      return Number.isFinite(dueMs) && dueMs < nowMs;
    }).length;
  }, [openTasks, now]);

  const defaultNext = plan?.focus_task ?? rankedOpen[0] ?? openTasks[0];
  const nextAction = useMemo(() => {
    const candidates = rankedOpen.length > 0 ? rankedOpen : openTasks;
    const unskipped = candidates.find((t) => !skippedIds.includes(t.id));
    if (skippedIds.length === 0 && defaultNext) return defaultNext;
    return unskipped ?? candidates[0] ?? defaultNext;
  }, [defaultNext, openTasks, rankedOpen, skippedIds]);

  const todayTasks = plan
    ? plan.today_tasks
    : openTasks.filter((t) => t.status === "In progress" || isToday(t.due_at));
  const upcomingDeadlines = plan?.upcoming_deadlines ?? [];
  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const progressPct = tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0;

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    setError(null);
    try {
      const created = await createTask({
        title: thought.trim().slice(0, 120),
        // Priority 2: single capture point; captured items land in to-do,
        // not a separate inbox room. Schedule onto calendar in place.
        status: "To do",
        source_text: thought.trim(),
      });
      setTasks((prev) => [created, ...prev]);
      setThought("");
      setCaptured(true);
      setTimeout(() => setCaptured(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not capture thought");
    }
  }

  async function onComplete(task: Task) {
    try {
      const updated = await completeTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSkippedIds((prev) => prev.filter((id) => id !== task.id));
      void load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  async function onUncomplete(task: Task) {
    try {
      const updated = await uncompleteTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSkippedIds((prev) => prev.filter((id) => id !== task.id));
      void load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo task");
    }
  }

  async function onStartFocus(task: Task) {
    try {
      if (task.status !== "In progress") {
        await updateTask(task.id, { status: "In progress" });
      }
      router.push(`/focus?taskId=${task.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start task");
    }
  }

  async function onPostpone(task: Task) {
    try {
      const updated = await updateTask(task.id, { status: "Postponed" });
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSkippedIds((prev) => [...prev, task.id]);
      void load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not postpone task");
    }
  }

  function onAnotherSuggestion(task: Task) {
    const candidates = rankedOpen.length > 0 ? rankedOpen : openTasks;
    const nextSkipped = [...skippedIds, task.id];
    const remaining = candidates.filter((t) => !nextSkipped.includes(t.id));
    setSkippedIds(remaining.length > 0 ? nextSkipped : []);
  }

  return (
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <section className="flex flex-col gap-1 pt-1">
          {today ? <span className="section-kicker text-[var(--accent)]">{today}</span> : null}
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">{greeting}</h1>
          <p className="text-sm text-[var(--text-muted)]">
            One calm step at a time. You have{" "}
            <span className="font-semibold text-[var(--text)]">{openTasks.length}</span> open task
            {openTasks.length === 1 ? "" : "s"}.
          </p>
        </section>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        ) : null}

        {overdueCount > 0 ? (
          <section className="card-muted flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--text)]">
                Plans change — {overdueCount} item{overdueCount === 1 ? " is" : "s are"} past due.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                No guilt. Gently reschedule or simplify the rest of today.
              </p>
            </div>
            <Link href="/recovery" className="btn-secondary h-9 px-4 text-xs">
              Simplify today
            </Link>
          </section>
        ) : null}

        {/* Recommended next action */}
        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold text-white"
                style={{ background: "linear-gradient(135deg, var(--accent), var(--purple))" }}
              >
                1
              </span>
              <h2 className="section-kicker">Your next step</h2>
            </div>
            {nextAction ? (
              <Link href={`/tasks/${nextAction.id}`} className="text-xs font-medium text-[var(--accent)] hover:underline">
                View task →
              </Link>
            ) : null}
          </div>

          <div className="card-muted p-4">
            {loading ? (
              <p className="text-sm text-[var(--text-muted)]">Finding your next step…</p>
            ) : nextAction ? (
              <div className="flex flex-col gap-3">
                <div>
                  <Link href={`/tasks/${nextAction.id}`} className="block">
                    <p className="text-lg font-semibold leading-snug text-[var(--text)]">{nextAction.title}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span className="pill">{nextAction.priority} priority</span>
                      <span>{nextAction.category}</span>
                      {nextAction.estimated_duration_minutes ? (
                        <span>· {nextAction.estimated_duration_minutes} min</span>
                      ) : null}
                      {nextAction.due_at ? <span>· Due {formatDueShort(nextAction.due_at)}</span> : null}
                    </div>
                  </Link>
                  {plan?.reason && nextAction.id === plan.focus_task?.id ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">{plan.reason}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void onStartFocus(nextAction)}
                    className="btn-primary h-9 px-4 text-xs"
                  >
                    Start focus
                  </button>
                  <button
                    type="button"
                    onClick={() => void onComplete(nextAction)}
                    className="btn-secondary h-9 px-4 text-xs"
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => void onPostpone(nextAction)}
                    className="btn-ghost h-9 px-3 text-xs"
                  >
                    Postpone
                  </button>
                  {openTasks.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => onAnotherSuggestion(nextAction)}
                      className="btn-ghost h-9 px-3 text-xs"
                    >
                      Another step
                    </button>
                  ) : null}
                  <Link
                    href={`/ai?prompt=${encodeURIComponent(`Help me get started on "${nextAction.title}"`)}`}
                    className="btn-ghost h-9 px-3 text-xs text-[var(--accent)]"
                  >
                    Ask AI
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">
                Nothing waiting — capture a thought below when something comes up.
              </p>
            )}
          </div>
        </section>

        {/* Quick capture */}
        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-kicker">Quick capture</h2>
            <Link href="/tasks" className="text-xs font-medium text-[var(--accent)] hover:underline">
              Open tasks
            </Link>
          </div>
          <form onSubmit={onCapture} className="flex flex-col gap-3">
            <textarea
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder="e.g. Dentist, Tue 3 PM, Park St clinic — add time, place, date & other details; leave any out"
              className="input min-h-24"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!thought.trim()} className="btn-primary">
                {captured ? "Captured!" : "Capture thought"}
              </button>
              <Link href="/inbox" className="btn-ghost text-xs">
                Structure with AI in Inbox →
              </Link>
            </div>
          </form>
        </section>

        {/* Today's tasks */}
        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-kicker">Today&apos;s tasks</h2>
            <Link href="/tasks" className="text-xs font-medium text-[var(--accent)] hover:underline">
              All tasks →
            </Link>
          </div>
          <div className="flex flex-col gap-2.5">
            {loading ? (
              <p className="text-sm text-[var(--text-muted)]">Loading…</p>
            ) : todayTasks.length === 0 ? (
              <div className="card-muted py-6 text-center">
                <p className="text-sm text-[var(--text-muted)]">Nothing scheduled for today.</p>
              </div>
            ) : (
              todayTasks.map((task) => <TaskCard key={task.id} task={task} onComplete={onComplete} onUncomplete={onUncomplete} />)
            )}
          </div>
        </section>

        {/* Upcoming appointments from Google Calendar (when connected) */}
        {events.length > 0 ? (
          <section className="card p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="section-kicker">Today&apos;s calendar</h2>
              <Link href="/settings" className="text-xs font-medium text-[var(--accent)] hover:underline">
                Calendar settings
              </Link>
            </div>
            <ul className="flex flex-col gap-2">
              {events.map((ev) => (
                <li key={ev.id} className="card-muted flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-[var(--text)]">{ev.summary}</span>
                  <span className="shrink-0 text-xs text-[var(--text-muted)]">
                    {new Date(ev.start_time).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Upcoming deadlines */}
        {upcomingDeadlines.length > 0 ? (
          <section className="card p-5 sm:p-6">
            <h2 className="section-kicker mb-3">Coming up this week</h2>
            <ul className="flex flex-col gap-1.5">
              {upcomingDeadlines.map((task) => (
                <li key={task.id}>
                  <Link
                    href={`/tasks/${task.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm transition hover:bg-[var(--surface-muted)]"
                  >
                    <span className="font-medium text-[var(--text)]">{task.title}</span>
                    <span className="shrink-0 text-xs text-[var(--text-faint)]">
                      {task.due_at ? formatDueShort(task.due_at) : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Calm Progress */}
        <section className="card p-5 sm:p-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="section-kicker">Progress</h2>
            <span className="text-xs font-semibold text-[var(--accent-ink)]">{progressPct}%</span>
          </div>
          <p className="text-sm text-[var(--text-muted)]">
            {completedCount} completed · {openTasks.length} open
          </p>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${progressPct}%`,
                background: "linear-gradient(90deg, var(--accent), var(--purple))",
              }}
            />
          </div>
          {summary ? (
            <p className="mt-3 text-xs text-[var(--text-muted)]">{summary.encouragement}</p>
          ) : null}
        </section>
      </main>
    </div>
  );
}
