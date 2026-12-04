"use client";

import Link from "next/link";
import { useState, useCallback } from "react";
import type { Task } from "@/lib/api";

const priorityTone: Record<string, { pill: string }> = {
  Urgent: {
    pill: "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300",
  },
  High: {
    pill: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300",
  },
  Normal: {
    pill: "bg-[var(--accent-soft)] text-[var(--accent-ink)]",
  },
  Low: {
    pill: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  },
};

const statusTone: Record<string, string> = {
  Inbox: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  "To do": "bg-[var(--surface-muted)] text-[var(--text-muted)]",
  "In progress": "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300",
  Completed: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  Postponed: "bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
  Archived: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400",
};

export function formatDue(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function formatDuration(minutes: number | null): string | null {
  if (!minutes) return null;
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return Number.isInteger(hours) ? `${hours} hr` : `${hours.toFixed(1)} hr`;
}

function UrgencyPulse({ priority }: { priority: string }) {
  if (priority !== "Urgent") return null;
  return (
    <span className="absolute -right-1 -top-1 flex h-3 w-3" aria-label="Urgent — needs attention">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
      <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" />
    </span>
  );
}

function CompletionConfetti({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: 6 }).map((_, i) => (
        <span
          key={i}
          className="absolute h-1.5 w-1.5 animate-ping rounded-full"
          style={{
            left: `${15 + i * 14}%`,
            top: `${20 + (i % 3) * 25}%`,
            animationDelay: `${i * 0.08}s`,
            animationDuration: "0.6s",
            background: [
              "var(--accent)",
              "var(--purple)",
              "var(--pink)",
              "var(--success)",
              "var(--streak-gold)",
              "var(--blue)",
            ][i],
          }}
        />
      ))}
    </div>
  );
}

export default function TaskCard({ task, onComplete, onUncomplete }: { task: Task; onComplete?: (task: Task) => void; onUncomplete?: (task: Task) => void }) {
  const due = formatDue(task.due_at);
  const duration = formatDuration(task.estimated_duration_minutes);
  const done = task.status === "Completed";
  const pTone = priorityTone[task.priority] ?? priorityTone.Normal;
  const [confetti, setConfetti] = useState(false);
  const [justCompleted, setJustCompleted] = useState(false);

  const handleComplete = useCallback(() => {
    if (done || !onComplete) return;
    setJustCompleted(true);
    setConfetti(true);
    onComplete(task);
    setTimeout(() => setJustCompleted(false), 600);
    setTimeout(() => setConfetti(false), 1200);
  }, [done, onComplete, task]);

  const handleUncomplete = useCallback(() => {
    if (!done || !onUncomplete) return;
    onUncomplete(task);
  }, [done, onUncomplete, task]);

  return (
    <div
      className={`group card relative flex items-start gap-3 p-4 transition-all duration-300 ${
        done
          ? "opacity-75"
          : justCompleted
          ? "scale-[1.01] shadow-[var(--shadow-float)]"
          : "hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]"
      }`}
    >
      <CompletionConfetti show={confetti} />
      {!done ? <UrgencyPulse priority={task.priority} /> : null}

      <button
        type="button"
        aria-label={done ? "Completed" : "Mark complete"}
        onClick={handleComplete}
        disabled={done || !onComplete}
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
          done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-[var(--border-strong)] bg-[var(--surface-raised)] text-transparent hover:border-[var(--accent)] hover:text-[var(--accent)]"
        }`}
        style={justCompleted ? { transform: "scale(1.25)" } : undefined}
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M2.5 8.5 6 12l7.5-8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {done && onUncomplete ? (
        <button
          type="button"
          onClick={handleUncomplete}
          className="btn-secondary mt-0.5 h-6 shrink-0 px-2 text-xs"
        >
          Undo
        </button>
      ) : null}

      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${task.id}`} className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
          <p className={`text-[15px] font-medium leading-snug ${done ? "text-[var(--text-faint)] line-through" : "text-[var(--text)]"}`}>
            {task.title}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={`rounded-full px-2.5 py-0.5 font-medium ${pTone.pill}`}>{task.priority}</span>
            <span className={`rounded-full px-2.5 py-0.5 font-medium ${statusTone[task.status] ?? statusTone["To do"]}`}>{task.status}</span>
            <span className="px-1 text-[var(--text-faint)]">{task.category}</span>
            {due ? <span className="px-1 text-[var(--text-faint)]">Due {due}</span> : null}
            {duration ? <span className="px-1 text-[var(--text-faint)]">{duration}</span> : null}
          </div>
        </Link>
      </div>
    </div>
  );
}
