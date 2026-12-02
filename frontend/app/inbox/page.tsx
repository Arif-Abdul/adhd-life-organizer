"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import {
  ApiError,
  CATEGORIES,
  PRIORITIES,
  createSubtask,
  createTask,
  deleteTask,
  getAIStatus,
  listTasks,
  parseInbox,
  updateTask,
  type AIStatus,
  type AITaskSuggestion,
  type Task,
} from "@/lib/api";

interface EditableSuggestion extends AITaskSuggestion {
  key: string;
  selected: boolean;
  due: string;
}

function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

export default function InboxPage() {
  const [thought, setThought] = useState("");
  const [items, setItems] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingRaw, setSavingRaw] = useState(false);

  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [parsing, setParsing] = useState(false);
  const [suggestions, setSuggestions] = useState<EditableSuggestion[] | null>(null);
  const [suggestionMeta, setSuggestionMeta] = useState<{ provider: string; model: string; devMode: boolean } | null>(null);
  const [savingSuggestions, setSavingSuggestions] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  const loadStatus = useCallback(async () => {
    try {
      setAiStatus(await getAIStatus());
    } catch {
      setAiStatus(null);
    }
  }, []);

  useEffect(() => {
    void load();
    void loadStatus();
  }, [load, loadStatus]);

  async function onCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!thought.trim()) return;
    setError(null);
    setNotice(null);
    setSavingRaw(true);
    try {
      const created = await createTask({
        title: thought.trim().slice(0, 120),
        status: "Inbox",
        source_text: thought.trim(),
      });
      setItems((prev) => [created, ...prev]);
      setThought("");
      setNotice("Saved to your inbox.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not capture thought");
    } finally {
      setSavingRaw(false);
    }
  }

  async function onStructure() {
    if (!thought.trim()) return;
    setError(null);
    setNotice(null);
    setParsing(true);
    try {
      const result = await parseInbox(thought.trim());
      setSuggestionMeta({ provider: result.provider, model: result.model, devMode: result.dev_mode });
      setSuggestions(
        result.tasks.map((task, index) => ({
          ...task,
          key: `${Date.now()}-${index}`,
          selected: true,
          due: toDateInput(task.due_at),
        })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not get AI suggestions");
    } finally {
      setParsing(false);
    }
  }

  function updateSuggestion(key: string, patch: Partial<EditableSuggestion>) {
    setSuggestions((prev) => prev?.map((s) => (s.key === key ? { ...s, ...patch } : s)) ?? null);
  }

  function removeSuggestion(key: string) {
    setSuggestions((prev) => {
      const next = prev?.filter((s) => s.key !== key) ?? null;
      return next && next.length > 0 ? next : null;
    });
  }

  async function saveSelected() {
    if (!suggestions) return;
    const selected = suggestions.filter((s) => s.selected && s.title.trim());
    if (selected.length === 0) return;
    setSavingSuggestions(true);
    setError(null);
    setNotice(null);
    try {
      for (const suggestion of selected) {
        const task = await createTask({
          title: suggestion.title.trim(),
          description: suggestion.description,
          category: suggestion.category,
          priority: suggestion.priority,
          status: "To do",
          due_at: suggestion.due ? new Date(`${suggestion.due}T17:00:00`).toISOString() : null,
          estimated_duration_minutes: suggestion.estimated_duration_minutes,
          source_text: thought.trim() || null,
        });
        for (let index = 0; index < suggestion.subtasks.length; index += 1) {
          const subtask = suggestion.subtasks[index];
          if (!subtask.title.trim()) continue;
          await createSubtask(task.id, {
            title: subtask.title.trim(),
            position: index,
            estimated_duration_minutes: subtask.estimated_duration_minutes,
          });
        }
      }
      setSuggestions(null);
      setSuggestionMeta(null);
      setThought("");
      setNotice(`Saved ${selected.length} task${selected.length === 1 ? "" : "s"} with your review.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save suggestions");
    } finally {
      setSavingSuggestions(false);
    }
  }

  async function onProcess(task: Task) {
    try {
      await updateTask(task.id, { status: "To do" });
      setItems((prev) => prev.filter((t) => t.id !== task.id));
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

  const aiAvailable = Boolean(aiStatus?.available);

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
            {notice ? <p className="text-sm text-emerald-600 dark:text-emerald-400">{notice}</p> : null}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={savingRaw || !thought.trim()}
                className="h-11 rounded-full border border-zinc-300 px-5 font-medium text-zinc-700 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200"
              >
                {savingRaw ? "Saving…" : "Save raw capture"}
              </button>
              {aiAvailable ? (
                <button
                  type="button"
                  onClick={() => void onStructure()}
                  disabled={parsing || !thought.trim()}
                  className="h-11 rounded-full bg-zinc-900 px-5 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  {parsing ? "Structuring…" : "Structure with AI"}
                </button>
              ) : null}
            </div>
            {!aiAvailable ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                AI suggestions are unavailable{aiStatus?.message ? ` — ${aiStatus.message}` : ""}. Manual capture still works.{" "}
                <Link href="/settings" className="underline">
                  AI settings
                </Link>
              </p>
            ) : aiStatus?.dev_mode ? (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Development mode: suggestions are produced by a local rule-based parser, not a hosted model.
              </p>
            ) : null}
          </form>
        </section>

        {suggestions ? (
          <section className="flex flex-col gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-medium uppercase tracking-wide text-indigo-700 dark:text-indigo-300">Review suggestions</h2>
                <p className="mt-1 text-xs text-indigo-600/80 dark:text-indigo-400">
                  Nothing is saved yet. Edit anything that looks wrong.
                  {suggestionMeta ? ` (${suggestionMeta.provider} · ${suggestionMeta.model})` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSuggestions(null);
                    setSuggestionMeta(null);
                  }}
                  className="rounded-full border border-indigo-300 px-4 py-1.5 text-xs font-medium text-indigo-700 dark:border-indigo-800 dark:text-indigo-300"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => void saveSelected()}
                  disabled={savingSuggestions || !suggestions.some((s) => s.selected)}
                  className="rounded-full bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-60"
                >
                  {savingSuggestions ? "Saving…" : "Save selected"}
                </button>
              </div>
            </div>

            {suggestions.map((suggestion) => (
              <SuggestionCard
                key={suggestion.key}
                suggestion={suggestion}
                onChange={(patch) => updateSuggestion(suggestion.key, patch)}
                onRemove={() => removeSuggestion(suggestion.key)}
              />
            ))}
          </section>
        ) : null}

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Unprocessed captures</h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {items.length} item{items.length === 1 ? "" : "s"}
            </span>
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
                    onClick={() => void onProcess(item)}
                    className="rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    Move to tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(item)}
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

function SuggestionCard({
  suggestion,
  onChange,
  onRemove,
}: {
  suggestion: EditableSuggestion;
  onChange: (patch: Partial<EditableSuggestion>) => void;
  onRemove: () => void;
}) {
  const [newStep, setNewStep] = useState("");

  function addStep(e: React.FormEvent) {
    e.preventDefault();
    if (!newStep.trim()) return;
    onChange({
      subtasks: [...suggestion.subtasks, { title: newStep.trim(), estimated_duration_minutes: null }],
    });
    setNewStep("");
  }

  return (
    <div className={`rounded-xl border bg-white p-4 shadow-sm dark:bg-zinc-950 ${suggestion.selected ? "border-indigo-300 dark:border-indigo-800" : "border-zinc-200 opacity-70 dark:border-zinc-800"}`}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={suggestion.selected}
          onChange={(e) => onChange({ selected: e.target.checked })}
          className="mt-2 h-4 w-4"
          aria-label="Include this suggestion"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <input
            value={suggestion.title}
            onChange={(e) => onChange({ title: e.target.value })}
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700 dark:bg-zinc-900"
          />
          {suggestion.needs_clarification && suggestion.clarification_question ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              The AI is unsure: {suggestion.clarification_question}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Category
              <select
                value={suggestion.category}
                onChange={(e) => onChange({ category: e.target.value })}
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Priority
              <select
                value={suggestion.priority}
                onChange={(e) => onChange({ priority: e.target.value })}
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Due date
              <input
                type="date"
                value={suggestion.due}
                onChange={(e) => onChange({ due: e.target.value })}
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Estimate (minutes)
              <input
                type="number"
                min="1"
                value={suggestion.estimated_duration_minutes ?? ""}
                onChange={(e) => onChange({ estimated_duration_minutes: e.target.value ? Number(e.target.value) : null })}
                className="h-9 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>

          {suggestion.subtasks.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Subtasks</span>
              {suggestion.subtasks.map((subtask, index) => (
                <div key={`${subtask.title}-${index}`} className="flex items-center gap-2">
                  <span className="text-xs text-zinc-400">•</span>
                  <input
                    value={subtask.title}
                    onChange={(e) => {
                      const next = suggestion.subtasks.map((s, i) => (i === index ? { ...s, title: e.target.value } : s));
                      onChange({ subtasks: next });
                    }}
                    className="h-8 flex-1 rounded-md border border-zinc-200 bg-transparent px-2 text-xs dark:border-zinc-800"
                  />
                  <button
                    type="button"
                    aria-label="Remove subtask"
                    onClick={() => onChange({ subtasks: suggestion.subtasks.filter((_, i) => i !== index) })}
                    className="rounded p-1 text-xs text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <form onSubmit={addStep} className="flex gap-2">
            <input
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              placeholder="Add a step…"
              className="h-8 flex-1 rounded-md border border-zinc-200 bg-transparent px-2 text-xs dark:border-zinc-800"
            />
            <button type="submit" disabled={!newStep.trim()} className="text-xs font-medium underline disabled:opacity-50">
              Add
            </button>
          </form>
        </div>
        <button
          type="button"
          aria-label="Remove suggestion"
          onClick={onRemove}
          className="rounded p-1 text-xs text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
