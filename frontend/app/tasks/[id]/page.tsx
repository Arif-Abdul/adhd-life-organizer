"use client";

import { Suspense, use } from "react";
import AppNav from "@/components/AppNav";

function TaskDetailContent({ id }: { id: string }) {
  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-semibold tracking-tight">Task {id}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Task detail view will connect to the task API in Milestone 4.</p>
      </main>
    </div>
  );
}

function TaskDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <TaskDetailContent id={id} />;
}

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-4">Loading…</div>}>
      <TaskDetailInner params={params} />
    </Suspense>
  );
}
