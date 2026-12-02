"use client";

import Link from "next/link";
import type { Task } from "@/lib/api";

const priorityStyles: Record<string, string> = {
  Urgent: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  High: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  Normal: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  Low: "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400",
};

const statusStyles: Record<string, string> = {
  Inbox: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  "To do": "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  "In progress": "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  Completed: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  Postponed: "bg-orange-50 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  Archived: "bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400",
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

export default function TaskCard({ task, onComplete }: { task: Task; onComplete?: (task: Task) => void }) {
  const due = formatDue(task.due_at);
  const duration = formatDuration(task.estimated_duration_minutes);
  const done = task.status === "Completed";

  return (
    <div className="flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition-colors hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-zinc-700">
      <button
        type="button"
        aria-label={done ? "Completed" : "Mark complete"}
        onClick={() => onComplete?.(task)}
        disabled={done || !onComplete}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
          done
            ? "border-emerald-500 bg-emerald-500 text-white"
            : "border-zinc-300 text-transparent hover:border-zinc-500 dark:border-zinc-600"
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M2.5 8.5 6 12l7.5-8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${task.id}`} className="block">
          <p className={`font-medium ${done ? "text-zinc-400 line-through dark:text-zinc-500" : ""}`}>{task.title}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-medium ${priorityStyles[task.priority] ?? priorityStyles.Normal}`}>
              {task.priority}
            </span>
            <span className={`rounded-full px-2 py-0.5 font-medium ${statusStyles[task.status] ?? statusStyles["To do"]}`}>
              {task.status}
            </span>
            <span className="text-zinc-500 dark:text-zinc-400">{task.category}</span>
            {due ? <span className="text-zinc-500 dark:text-zinc-400">Due {due}</span> : null}
            {duration ? <span className="text-zinc-500 dark:text-zinc-400">{duration}</span> : null}
          </div>
        </Link>
      </div>
    </div>
  );
}
