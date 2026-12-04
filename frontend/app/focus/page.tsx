"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ApiError,
  completeTask,
  getRecommendNext,
  getTask,
  listSubtasks,
  uncompleteTask,
  updateSubtask,
  updateTask,
  type Subtask,
  type Task,
} from "@/lib/api";

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function FocusContent() {
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("taskId");

  const [task, setTask] = useState<Task | null>(null);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [timerMode, setTimerMode] = useState<"focus" | "break">("focus");
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [secondsLeft, setSecondsLeft] = useState<number>(10 * 60);
  const [running, setRunning] = useState(false);
  // Custom blank field: user types any time (minutes); preset options below stay.
  const [customMinutes, setCustomMinutes] = useState<string>("");

  const loadFocusTask = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      let chosen: Task | null = null;
      if (requestedId && Number.isFinite(Number(requestedId))) {
        chosen = await getTask(Number(requestedId));
      } else {
        const rec = await getRecommendNext();
        chosen = rec.task;
      }
      setTask(chosen);
      if (chosen) {
        const subs = await listSubtasks(chosen.id);
        setSubtasks(subs);
        const suggestedMins = chosen.estimated_duration_minutes && chosen.estimated_duration_minutes <= 30
          ? chosen.estimated_duration_minutes
          : 10;
        setDurationMinutes(suggestedMins);
        setSecondsLeft(suggestedMins * 60);
      } else {
        setSubtasks([]);
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load focus task");
      }
    } finally {
      setLoading(false);
    }
  }, [requestedId]);

  useEffect(() => {
    void loadFocusTask();
  }, [loadFocusTask]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setNotice(
            timerMode === "focus"
              ? "Timer finished! Take a breath — you can stop here or take a short break."
              : "Break finished. Ready when you are.",
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, timerMode]);

  const nextSubtask = useMemo(
    () => subtasks.find((s) => s.status !== "Completed") ?? null,
    [subtasks],
  );

  function selectTimer(mins: number, mode: "focus" | "break" = "focus") {
    setRunning(false);
    setTimerMode(mode);
    setDurationMinutes(mins);
    setSecondsLeft(mins * 60);
    setNotice(null);
  }

  function applyCustomTimer(e?: React.FormEvent) {
    e?.preventDefault();
    const mins = Number(customMinutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    // Round to nearest whole minute; allow any custom time.
    selectTimer(Math.max(1, Math.round(mins)), timerMode);
    setCustomMinutes("");
  }

  async function onToggleNextSubtask() {
    if (!nextSubtask) return;
    try {
      const updated = await updateSubtask(nextSubtask.id, { status: "Completed" });
      setSubtasks((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setNotice("Nice step! Keep going or take a pause.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update step");
    }
  }

  async function onCompleteMainTask() {
    if (!task) return;
    setRunning(false);
    try {
      const updated = await completeTask(task.id);
      setTask(updated);
      setNotice("Task completed! Take a moment to enjoy finishing that.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  async function onUncompleteMainTask() {
    if (!task) return;
    setRunning(false);
    try {
      const updated = await uncompleteTask(task.id);
      setTask(updated);
      setNotice("Got it — we put the task back on your list.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo task");
    }
  }

  async function onPauseForLater() {
    if (!task) return;
    setRunning(false);
    try {
      const updated = await updateTask(task.id, { status: "Postponed" });
      setTask(updated);
      setNotice("Paused without pressure. You can come back to it anytime.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not pause task");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-5">
        <Link href="/dashboard" className="btn-ghost px-3 text-sm">
          ← Back to Today
        </Link>
        <span className="pill">Focus Mode</span>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 pb-16">
        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
        {notice ? (
          <div className="card-muted px-4 py-3 text-center text-sm text-[var(--text)]">{notice}</div>
        ) : null}

        {loading ? (
          <div className="card p-8 text-center text-sm text-[var(--text-muted)]">Preparing a quiet space…</div>
        ) : !task ? (
          <div className="card p-8 text-center">
            <h1 className="text-xl font-semibold text-[var(--text)]">Nothing open right now</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              You don&apos;t have an active task waiting. Capture something when it comes up, or enjoy the quiet.
            </p>
            <Link href="/dashboard" className="btn-primary mt-6">
              Go to Today
            </Link>
          </div>
        ) : (
          <div className="card flex flex-col gap-6 p-6 sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill">{task.priority}</span>
                <span className="pill">{task.category}</span>
                {task.status === "Completed" ? (
                  <span className="pill bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Completed
                  </span>
                ) : null}
              </div>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-[var(--text)] sm:text-3xl">
                {task.title}
              </h1>
              {task.description ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">{task.description}</p>
              ) : null}
            </div>

            {nextSubtask ? (
              <div className="card-muted flex items-center justify-between gap-3 p-4">
                <div>
                  <span className="section-kicker">Current small step</span>
                  <p className="mt-1 text-base font-medium text-[var(--text)]">{nextSubtask.title}</p>
                </div>
                <button type="button" onClick={() => void onToggleNextSubtask()} className="btn-primary h-9 px-4 text-xs">
                  Done with step
                </button>
              </div>
            ) : subtasks.length > 0 ? (
              <div className="card-muted p-4 text-sm text-[var(--text-muted)]">
                All {subtasks.length} steps are complete!
              </div>
            ) : null}

            {/* Optional gentle timer */}
            <div className="card-muted flex flex-col items-center gap-4 p-5 text-center">
              <span className="section-kicker">
                {timerMode === "break" ? "Optional break" : "Optional gentle timer"}
              </span>
              <p className="font-mono text-4xl font-bold tracking-tight text-[var(--text)]">
                {formatClock(secondsLeft)}
              </p>
              {/* Custom time: blank field, user types any minutes; presets below. */}
              <form onSubmit={applyCustomTimer} className="flex flex-wrap items-center justify-center gap-2">
                <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  Custom time
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(e.target.value)}
                    placeholder="min"
                    aria-label="Custom timer minutes"
                    className="input h-8 w-20 py-1 text-center text-sm"
                  />
                </label>
                <button type="submit" disabled={!customMinutes.trim()} className="btn-secondary h-8 px-3 text-xs">
                  Set
                </button>
              </form>
              <div className="flex flex-wrap justify-center gap-2">
                {[10, 15, 25].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => selectTimer(mins, "focus")}
                    className={`btn-secondary h-8 px-3 text-xs ${
                      timerMode === "focus" && durationMinutes === mins ? "border-[var(--accent)] text-[var(--accent-ink)]" : ""
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => selectTimer(5, "break")}
                  className={`btn-secondary h-8 px-3 text-xs ${
                    timerMode === "break" ? "border-[var(--accent)] text-[var(--accent-ink)]" : ""
                  }`}
                >
                  5 min break
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRunning((v) => !v)}
                  className="btn-primary h-10 px-6"
                >
                  {running ? "Pause" : secondsLeft === 0 ? "Restart" : "Start timer"}
                </button>
                <button
                  type="button"
                  onClick={() => selectTimer(durationMinutes, timerMode)}
                  className="btn-ghost h-10 px-4 text-xs"
                >
                  Reset
                </button>
              </div>
              <p className="text-xs text-[var(--text-faint)]">
                Timers are optional — stopping early is always okay.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {task.status !== "Completed" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void onCompleteMainTask()}
                      className="inline-flex h-10 items-center rounded-full bg-emerald-600 px-5 text-sm font-semibold text-white"
                    >
                      Complete task
                    </button>
                    <button type="button" onClick={() => void onPauseForLater()} className="btn-secondary h-10 px-4 text-xs">
                      Pause for later
                    </button>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => void onUncompleteMainTask()} className="btn-secondary h-10 px-4 text-xs">
                      Undo completion
                    </button>
                    <Link href="/dashboard" className="btn-primary h-10 px-5">
                      Pick what&apos;s next
                    </Link>
                  </div>
                )}
              </div>
              <Link href={`/tasks/${task.id}`} className="text-xs font-medium text-[var(--accent)] hover:underline">
                Open full details →
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function FocusPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[var(--text-muted)]">Loading Focus Mode…</div>}>
      <FocusContent />
    </Suspense>
  );
}
