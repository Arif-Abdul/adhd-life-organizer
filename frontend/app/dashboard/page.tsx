"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import TaskCard from "@/components/TaskCard";
import { ApiError, completeTask, createTask, getDailyPlan, listTasks, type DailyPlan, type Task } from "@/lib/api";

const PRIORITY_ORDER: Record<string, number> = { Urgent: 0, High: 1, Normal: 2, Low: 3 };

function isToday(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const now = new Date();
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
}

export default function DashboardPage() {
  const [thought, setThought] = useState("");
  const [captured, setCaptured] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError(null);
    try {
      const [taskList, dailyPlan] = await Promise.all([listTasks(), getDailyPlan().catch(() => null)]);
      setTasks(taskList);
      setPlan(dailyPlan);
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

  const openTasks = useMemo(() => tasks.filter((t) => t.status !== "Completed" && t.status !== "Archived"), [tasks]);
  const localNextAction = useMemo(
    () =>
      [...openTasks].sort((a, b) => {
        const priority = (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2);
        if (priority !== 0) return priority;
        const aDue = a.due_at ? new Date(a.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.due_at ? new Date(b.due_at).getTime() : Number.MAX_SAFE_INTEGER;
        return aDue - bDue;
      })[0],
    [openTasks],
  );
  const nextAction = plan?.focus_task ?? localNextAction;
  const todayTasks = plan
    ? plan.today_tasks
    : openTasks.filter((t) => t.status === "In progress" || isToday(t.due_at));
  const upcomingDeadlines = plan?.upcoming_deadlines ?? [];
  const completedCount = tasks.filter((t) => t.status === "Completed").length;

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    setError(null);
    try {
      const created = await createTask({
        title: thought.trim().slice(0, 120),
        status: "Inbox",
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
      void load(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Today</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">{today}</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        <section>
          <h1 className="text-2xl font-semibold tracking-tight">{greeting}</h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            One calm step at a time. You have {openTasks.length} open task{openTasks.length === 1 ? "" : "s"}.
          </p>
        </section>

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Your next step</h2>
          <div className="mt-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
            {loading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Finding your next step…</p>
            ) : nextAction ? (
              <div>
                <Link href={`/tasks/${nextAction.id}`} className="block">
                  <p className="text-lg font-medium">{nextAction.title}</p>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                    {nextAction.priority} priority · {nextAction.category}
                    {nextAction.estimated_duration_minutes ? ` · ${nextAction.estimated_duration_minutes} min` : ""}
                  </p>
                </Link>
                {plan?.reason ? (
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{plan.reason}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Nothing waiting. Capture a thought below when something comes up.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Quick capture</h2>
          <form onSubmit={onCapture} className="mt-3 flex flex-col gap-3">
            <textarea
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder="e.g. I need to finish the website, buy groceries, call my friend, and study Python. The website should be finished before Thursday."
              className="min-h-24 w-full rounded-xl border border-zinc-300 p-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={!thought.trim()}
                className="h-11 w-fit rounded-full bg-zinc-900 px-5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {captured ? "Captured!" : "Capture thought"}
              </button>
              <Link href="/inbox" className="text-sm font-medium underline">
                Open inbox
              </Link>
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Today&apos;s tasks</h2>
            <Link href="/tasks" className="text-xs font-medium underline">
              All tasks
            </Link>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            {loading ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
            ) : todayTasks.length === 0 ? (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">Nothing scheduled for today.</p>
            ) : (
              todayTasks.map((task) => <TaskCard key={task.id} task={task} onComplete={onComplete} />)
            )}
          </div>
        </section>

        {upcomingDeadlines.length > 0 ? (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
            <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Coming up this week</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {upcomingDeadlines.map((task) => (
                <li key={task.id}>
                  <Link href={`/tasks/${task.id}`} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-medium">{task.title}</span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {task.due_at ? new Date(task.due_at).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Progress</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            {completedCount} completed · {openTasks.length} open
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0}%` }}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
