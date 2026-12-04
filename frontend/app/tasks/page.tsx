"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  uncompleteTask,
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

  async function onUncomplete(task: Task) {
    try {
      const updated = await uncompleteTask(task.id);
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo task");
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
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <span className="section-kicker text-[var(--accent)]">Task Manager</span>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Tasks</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/recovery" className="btn-secondary h-10 px-4 text-xs">
              Reorganize
            </Link>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="btn-primary h-10 px-4"
            >
              {showForm ? "Close" : "New task"}
            </button>
          </div>
        </div>

        {showForm ? <NewTaskForm saving={saving} onSubmit={onCreate} /> : null}

        <section className="card flex flex-col gap-3 p-4">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            className="input h-10"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUSES} allLabel="All statuses" />
            <FilterSelect label="Category" value={category} onChange={setCategory} options={CATEGORIES} allLabel="All categories" />
            <FilterSelect label="Priority" value={priority} onChange={setPriority} options={PRIORITIES} allLabel="All priorities" />
          </div>
        </section>

        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

        <section className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-sm text-[var(--text-muted)]">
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
                className="text-xs font-medium text-[var(--accent)] underline"
              >
                Clear filters
              </button>
            ) : null}
          </div>

          {!loading && tasks.length === 0 ? (
            <div className="card-muted border-dashed p-8 text-center">
              <p className="text-sm text-[var(--text-muted)]">
                {hasFilters ? "No tasks match these filters." : "No tasks yet. Add one to get started."}
              </p>
            </div>
          ) : (
            tasks.map((task) => <TaskCard key={task.id} task={task} onComplete={onComplete} onUncomplete={onUncomplete} />)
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
    <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="input h-9 py-1 text-sm">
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
    <form onSubmit={submit} className="card flex flex-col gap-3 p-5">
      <h2 className="section-kicker">New task</h2>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What needs to be done?"
        className="input h-11"
      />
      <div className="grid grid-cols-2 gap-2.5">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="input h-10 py-1.5">
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="input h-10 py-1.5">
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
          Due date
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="input h-10 py-1.5" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
          Estimate (minutes)
          <input
            type="number"
            min="1"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
            placeholder="e.g. 30"
            className="input h-10 py-1.5"
          />
        </label>
      </div>
      <button type="submit" disabled={saving || !title.trim()} className="btn-primary w-fit">
        {saving ? "Adding…" : "Add task"}
      </button>
    </form>
  );
}
