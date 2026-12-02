"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import { ApiError, createTask, deleteTask, listTasks, updateTask, type Task } from "@/lib/api";

export default function InboxPage() {
  const [thought, setThought] = useState("");
  const [items, setItems] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await listTasks({ status: "Inbox" }));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load inbox");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    setError(null);
    setProcessing(true);
    try {
      const created = await createTask({
        title: thought.trim().slice(0, 120),
        status: "Inbox",
        source_text: thought.trim(),
      });
      setItems((prev) => [created, ...prev]);
      setThought("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not capture thought");
    } finally {
      setProcessing(false);
    }
  }

  async function onProcess(task: Task) {
    try {
      const updated = await updateTask(task.id, { status: "To do" });
      setItems((prev) => prev.filter((t) => t.id !== task.id));
      return updated;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process item");
    }
  }

  async function onDelete(task: Task) {
    try {
      await deleteTask(task.id);
      setItems((prev) => prev.filter((t) => t.id !== task.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete item");
    }
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Inbox</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">Capture first, organize later</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <form onSubmit={onCapture} className="flex flex-col gap-3">
            <textarea
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder="I have to finish the website, buy groceries, call my friend, and study Python. The website should be finished before Thursday."
              className="min-h-28 w-full rounded-xl border border-zinc-300 p-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
            {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={processing || !thought.trim()}
                className="h-11 rounded-full bg-zinc-900 px-5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {processing ? "Saving…" : "Capture thought"}
              </button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Unprocessed captures</h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{items.length} item{items.length === 1 ? "" : "s"}</span>
          </div>

          {loading ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Inbox is clear. Nice work.</p>
          ) : (
            items.map((item) => (
              <div key={item.id} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
                <Link href={`/tasks/${item.id}`} className="block">
                  <p className="font-medium">{item.title}</p>
                  {item.source_text && item.source_text !== item.title ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-600 dark:text-zinc-400">{item.source_text}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">Captured {new Date(item.created_at).toLocaleString()}</p>
                </Link>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onProcess(item)}
                    className="rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    Move to tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    className="rounded-full border border-zinc-300 px-4 py-1.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
