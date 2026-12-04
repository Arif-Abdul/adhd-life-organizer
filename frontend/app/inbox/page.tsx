"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AppNav from "@/components/AppNav";
import VoiceCaptureButton from "@/components/VoiceCaptureButton";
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
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <section className="flex flex-col gap-1 pt-1">
          <span className="section-kicker text-[var(--accent)]">Smart Inbox</span>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Capture first, organize later</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Dump everything on your mind in plain words. Review anything AI suggests before it saves.
          </p>
        </section>

        <section className="card p-5 sm:p-6">
          <form onSubmit={onCapture} className="flex flex-col gap-3">
            <textarea
              value={thought}
              onChange={(e) => setThought(e.target.value)}
              placeholder="Anything on your mind… e.g. Dentist, Tue 3 PM, Park St clinic. Add time, place, date & other details — leave any out."
              className="input min-h-28"
            />
            {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}
            {notice ? <p className="text-sm text-[var(--success)]">{notice}</p> : null}
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="submit" disabled={savingRaw || !thought.trim()} className="btn-secondary">
                {savingRaw ? "Saving…" : "Save raw capture"}
              </button>
              {aiAvailable ? (
                <button
                  type="button"
                  onClick={() => void onStructure()}
                  disabled={parsing || !thought.trim()}
                  className="btn-primary"
                >
                  {parsing ? "Structuring…" : "Structure with AI"}
                </button>
              ) : null}
              <VoiceCaptureButton
                onTranscript={(spoken) => setThought((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))}
                disabled={savingRaw || parsing}
              />
            </div>
            {!aiAvailable ? (
              <p className="text-xs text-[var(--text-muted)]">
                AI suggestions are unavailable{aiStatus?.message ? ` — ${aiStatus.message}` : ""}. Manual capture still works.{" "}
                <Link href="/settings" className="font-medium text-[var(--accent)] underline">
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
          <section className="card flex flex-col gap-3 border-[var(--accent)]/40 bg-[var(--accent-soft)]/35 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="section-kicker text-[var(--accent-ink)]">Review suggestions</h2>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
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
                  className="btn-secondary h-9 px-4 text-xs"
                >
                  Discard
                </button>
                <button
                  type="button"
                  onClick={() => void saveSelected()}
                  disabled={savingSuggestions || !suggestions.some((s) => s.selected)}
                  className="btn-primary h-9 px-4 text-xs"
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
            <h2 className="section-kicker">Unprocessed captures</h2>
            <span className="text-xs text-[var(--text-muted)]">
              {items.length} item{items.length === 1 ? "" : "s"}
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-[var(--text-muted)]">Loading…</p>
          ) : items.length === 0 ? (
            <div className="card-muted py-6 text-center">
              <p className="text-sm text-[var(--text-muted)]">Inbox is clear. Nice work.</p>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="card p-4">
                <Link href={`/tasks/${item.id}`} className="block">
                  <p className="font-medium text-[var(--text)]">{item.title}</p>
                  {item.source_text && item.source_text !== item.title ? (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--text-muted)]">{item.source_text}</p>
                  ) : null}
                  <p className="mt-2 text-xs text-[var(--text-faint)]">
                    Captured {new Date(item.created_at).toLocaleString()}
                  </p>
                </Link>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onProcess(item)}
                    className="btn-primary h-9 px-4 text-xs"
                  >
                    Move to tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(item)}
                    className="btn-secondary h-9 px-4 text-xs"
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
    <div className={`card p-4 ${suggestion.selected ? "" : "opacity-65"}`}>
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={suggestion.selected}
          onChange={(e) => onChange({ selected: e.target.checked })}
          className="mt-2.5 h-4 w-4 accent-[var(--accent)]"
          aria-label="Include this suggestion"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <input
            value={suggestion.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="What needs to happen? e.g. Dentist — Park St clinic"
            className="input py-2 font-medium"
          />
          {suggestion.needs_clarification && suggestion.clarification_question ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              The AI is unsure: {suggestion.clarification_question}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Category
              <select
                value={suggestion.category}
                onChange={(e) => onChange({ category: e.target.value })}
                className="input h-9 py-1 text-sm"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Priority
              <select
                value={suggestion.priority}
                onChange={(e) => onChange({ priority: e.target.value })}
                className="input h-9 py-1 text-sm"
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Due date
              <input
                type="date"
                value={suggestion.due}
                onChange={(e) => onChange({ due: e.target.value })}
                className="input h-9 py-1 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Estimate (minutes)
              <input
                type="number"
                min="1"
                value={suggestion.estimated_duration_minutes ?? ""}
                onChange={(e) => onChange({ estimated_duration_minutes: e.target.value ? Number(e.target.value) : null })}
                className="input h-9 py-1 text-sm"
              />
            </label>
          </div>

          {suggestion.subtasks.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-[var(--text-muted)]">Subtasks</span>
              {suggestion.subtasks.map((subtask, index) => (
                <div key={`${subtask.title}-${index}`} className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-faint)]">•</span>
                  <input
                    value={subtask.title}
                    onChange={(e) => {
                      const next = suggestion.subtasks.map((s, i) => (i === index ? { ...s, title: e.target.value } : s));
                      onChange({ subtasks: next });
                    }}
                    className="input h-8 flex-1 py-1 text-xs"
                  />
                  <button
                    type="button"
                    aria-label="Remove subtask"
                    onClick={() => onChange({ subtasks: suggestion.subtasks.filter((_, i) => i !== index) })}
                    className="btn-ghost h-8 w-8 p-0 text-xs"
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
              className="input h-8 flex-1 py-1 text-xs"
            />
            <button type="submit" disabled={!newStep.trim()} className="text-xs font-medium text-[var(--accent)] underline disabled:opacity-50">
              Add
            </button>
          </form>
        </div>
        <button
          type="button"
          aria-label="Remove suggestion"
          onClick={onRemove}
          className="btn-ghost h-8 w-8 p-0 text-xs"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
