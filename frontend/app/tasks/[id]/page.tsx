import { Suspense } from "react";
import TaskDetailClient from "./TaskDetailClient";

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[var(--text-muted)]">Loading…</div>}>
      <TaskDetailClient params={params} />
    </Suspense>
  );
}

// Static export (GitHub Pages) requires explicit params for dynamic routes;
// task data is user-specific, so nothing is prerendered at build time.
export async function generateStaticParams() {
  // Small placeholder set of task ids so static export can emit this route;
  // task data itself is fetched client-side at runtime.
  return Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1) }));
}
