"use client";

import Link from "next/link";
import AppNav from "@/components/AppNav";

export default function AIAssistantPage() {
  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center px-4 py-3">
          <span className="text-base font-semibold tracking-tight">AI Assistant</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h1 className="text-lg font-semibold tracking-tight">The assistant is not connected yet</h1>
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
            Conversational planning and task tools arrive in the next milestone. Nothing here pretends to be an AI
            response.
          </p>
          <p className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
            Task structuring is available now: open the inbox, paste a messy thought, and review the editable
            suggestions before saving.
          </p>
          <Link
            href="/inbox"
            className="mt-5 inline-flex h-11 items-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Go to the inbox
          </Link>
        </section>
      </main>
    </div>
  );
}
