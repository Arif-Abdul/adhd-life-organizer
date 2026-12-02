"use client";

import Link from "next/link";
import AppNav from "@/components/AppNav";

interface Task {
  id: string;
  title: string;
  category: string;
  priority: string;
  status: string;
}

const sampleTasks: Task[] = [
  { id: "1", title: "Finish the website", category: "Work", priority: "High", status: "Inbox" },
];

export default function TasksPage() {
  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Tasks</span>
          <Link href="/inbox" className="text-sm font-medium text-zinc-900 underline dark:text-zinc-100">
            Capture new task
          </Link>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-6">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Task management UI will connect to the task API in Milestone 4.</p>
        {sampleTasks.map((task) => (
          <Link
            key={task.id}
            href={`/tasks/${task.id}`}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
          >
            <p className="font-medium">{task.title}</p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {task.category} · {task.priority} · {task.status}
            </p>
          </Link>
        ))}
      </main>
    </div>
  );
}
