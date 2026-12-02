"use client";

import { useState } from "react";
import AppNav from "@/components/AppNav";

interface CapturedItem {
  id: string;
  content: string;
  capturedAt: string;
}

const sampleItems: CapturedItem[] = [
  { id: "1", content: "I need to finish the website, buy groceries, call my friend, and study Python. The website should be finished before Thursday.", capturedAt: "2026-12-03T10:00:00.000Z" },
];

export default function InboxPage() {
  const [thought, setThought] = useState("");
  const [items, setItems] = useState<CapturedItem[]>(sampleItems);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    setError(null);
    setProcessing(true);
    // TODO: wire to POST /api/v1/inbox + AI processing in Milestone 4.
    await new Promise((r) => setTimeout(r, 600));
    setItems((prev) => [{ id: `local-${Date.now()}`, content: thought.trim(), capturedAt: new Date().toISOString() }, ...prev]);
    setThought("");
    setProcessing(false);
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Inbox</span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">Capture thoughts</span>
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
                {processing ? "Processing…" : "Capture & process"}
              </button>
            </div>
          </form>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Captured items</h2>
          {items.length === 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Nothing captured yet.</p>
          ) : (
            items.map((item) => (
              <div key={item.id} className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
                <p className="whitespace-pre-wrap text-sm">{item.content}</p>
                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{new Date(item.capturedAt).toLocaleString()}</p>
              </div>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
