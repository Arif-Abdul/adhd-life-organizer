"use client";

import { useEffect, useState } from "react";
import AppNav from "@/components/AppNav";

export default function DashboardPage() {
  const [thought, setThought] = useState("");
  const [captured, setCaptured] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const hour = now ? now.getHours() : 9;
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = now ? now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) : "";

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    // TODO: wire to POST /api/v1/inbox once task capture endpoints land (Milestone 4).
    setCaptured(true);
    setThought("");
    setTimeout(() => setCaptured(false), 3000);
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
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Your next step</h2>
          <div className="mt-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
            <p className="text-lg font-medium">Your next action will appear here once you add tasks.</p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Add your responsibilities in the inbox and let the organizer break them down.
            </p>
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
            <button
              type="submit"
              className="h-11 w-fit rounded-full bg-zinc-900 px-5 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              {captured ? "Captured!" : "Capture thought"}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Today&apos;s tasks</h2>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">No tasks yet. Capture some in the inbox to get started.</p>
        </section>
      </main>
    </div>
  );
}
