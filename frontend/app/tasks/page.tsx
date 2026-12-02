"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AppNav from "@/components/AppNav";
import TaskCard from "@/components/TaskCard";
import {
  ApiError,
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  createTask,
  completeTask,
  listTasks,
  type Task,
} from "@/lib/api";

export default function TasksPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [priority, setPriority] = useState("");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setTasks(await listTasks({ status, category, priority, search }));
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load tasks");
      }
    } finally {
      setLoading(false);
    }
  }, [status, category, priority, search]);

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [load]);

  const hasFilters = useMemo(() => Boolean(status || category || priority || search), [status, category, priority, search]);

  async function onComplete(task: Task) {
    try {
      const updated = await completeTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  async function onCreate(input: {
    title: string;
    category: string;
    priority: string;
    due_at: string | null;
    estimated_duration_minutes: number | null;
  }) {
    setSaving(true);
    setError(null);
    try {
      const created = await createTask({ ...input, status: "To do" });
      setTasks((prev) => [created, ...prev]);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create task");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Tasks</span>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            {showForm ? "Close" : "New task"}
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        {showForm ? <NewTaskForm saving={saving} onSubmit={onCreate} /> : null}

        <section className="flex flex-col gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            className="h-10 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="grid grid-cols-3 gap-2">
            <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUSES} allLabel="All statuses" />
            <FilterSelect label="Category" value={category} onChange={setCategory} options={CATEGORIES} allLabel="All categories" />
            <FilterSelect label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} allLabel="All priorities" />
          </div>
        </section>

        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-sm text-zinc-500 dark:text-zinc-400">
            <span>
              {loading ? "Loading…" : `${tasks.length} task${tasks.length === 1 ? "" : "s"}`}
              {hasFilters ? " matching filters" : ""}
            </span>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setStatus("");
                  setCategory("");
                  setPriority("");
                  setSearch("");
                }}
                className="text-xs font-medium underline"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {!loading && tasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center dark:border-zinc-700">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {hasFilters ? "No tasks match these filters." : "No tasks yet. Add one to get started."}
              </p>
            </div>
          ) : (
            tasks.map((task) => <TaskCard key={task.id} task={task} onComplete={onComplete} />)
          )}
        </section>
      </main>
    </div>
  );
}

function FilterSelect<T extends readonly string[]>({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: T;
  allLabel: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function NewTaskForm({
  saving,
  onSubmit,
}: {
  saving: boolean;
  onSubmit: (input: {
    title: string;
    category: string;
    priority: string;
    due_at: string | null;
    estimated_duration_minutes: number | null;
  }) => void;
}) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Other");
  const [priority, setPriority] = useState("Normal");
  const [due, setDue] = useState("");
  const [duration, setDuration] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    onSubmit({
      title: title.trim(),
      category,
      priority,
      due_at: due ? new Date(`${due}T17:00:00`).toISOString() : null,
      estimated_duration_minutes: duration ? Number(duration) : null,
    });
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
    >
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">New task</h2>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What needs to be done?"
        className="h-11 w-full rounded-xl border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        >
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          Due date
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          Estimate (minutes)
          <input
            type="number"
            min="1"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="e.g. 30"
            className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </label>
      </div>
      <button
        type="submit"
        disabled={saving || !title.trim()}
        className="h-10 w-fit rounded-full bg-zinc-900 px-5 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {saving ? "Adding…" : "Add task"}
      </button>
    </form>
  );
}
