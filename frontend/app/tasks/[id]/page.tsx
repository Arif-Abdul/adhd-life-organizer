"use client";

import { Suspense, use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AppNav from "@/components/AppNav";
import {
  ApiError,
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  breakdownTask,
  completeTask,
  createReminder,
  createSubtask,
  deleteReminder,
  deleteSubtask,
  deleteTask,
  getAIStatus,
  getTask,
  listReminders,
  listSubtasks,
  reminderAction,
  suggestTimes,
  uncompleteTask,
  updateSubtask,
  updateTask,
  type AISubtaskSuggestion,
  type Reminder,
  type SchedulingSuggestion,
  type Subtask,
  type Task,
} from "@/lib/api";
import { formatDateTime, formatTime, toDateTimeLocalValue } from "@/lib/time";

function toDateInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

function TaskDetailContent({ id }: { id: string }) {
  const router = useRouter();
  const taskId = Number(id);
  const [task, setTask] = useState<Task | null>(null);
  const [subtasks, setSubtasks] = useState<Subtask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Other");
  const [priority, setPriority] = useState("Normal");
  const [status, setStatus] = useState("To do");
  const [due, setDue] = useState("");
  const [duration, setDuration] = useState("");

  const [aiAvailable, setAiAvailable] = useState(false);
  const [breakingDown, setBreakingDown] = useState(false);
  const [suggestedSteps, setSuggestedSteps] = useState<AISubtaskSuggestion[]>([]);

  const [suggestions, setSuggestions] = useState<SchedulingSuggestion[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [manualStart, setManualStart] = useState("");
  const [manualEnd, setManualEnd] = useState("");

  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [remindersLoading, setRemindersLoading] = useState(true);
  const [reminderTime, setReminderTime] = useState("");
  const [settingReminder, setSettingReminder] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, s, ai] = await Promise.all([
        getTask(taskId),
        listSubtasks(taskId),
        getAIStatus().catch(() => null),
      ]);
      setTask(t);
      setSubtasks(s);
      setAiAvailable(Boolean(ai?.available));
      setTitle(t.title);
      setDescription(t.description ?? "");
      setCategory(t.category);
      setPriority(t.priority);
      setStatus(t.status);
      setDue(toDateInput(t.due_at));
      setDuration(t.estimated_duration_minutes ? String(t.estimated_duration_minutes) : "");
      setSuggestions([]);
      setScheduleError(null);
      setManualStart(toDateTimeLocalValue(t.scheduled_start));
      setManualEnd(toDateTimeLocalValue(t.scheduled_end));
      setRemindersLoading(true);
      try {
        const all = await listReminders();
        setReminders(all.filter((r) => r.task_id === t.id));
      } catch {
        setReminders([]);
      } finally {
        setRemindersLoading(false);
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 401)) {
        setError(err instanceof Error ? err.message : "Could not load task");
      }
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (Number.isFinite(taskId)) void load();
  }, [load, taskId]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!task) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await updateTask(task.id, {
        title: title.trim(),
        description: description.trim() || null,
        category,
        priority,
        status,
        due_at: due ? new Date(`${due}T17:00:00`).toISOString() : null,
        estimated_duration_minutes: duration ? Number(duration) : null,
      });
      setTask(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save task");
    } finally {
      setSaving(false);
    }
  }

  async function onComplete() {
    if (!task) return;
    try {
      const updated = await completeTask(task.id);
      setTask(updated);
      setStatus(updated.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete task");
    }
  }

  async function onUncomplete() {
    if (!task) return;
    try {
      const updated = await uncompleteTask(task.id);
      setTask(updated);
      setStatus(updated.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not undo task");
    }
  }

  async function onBreakdown() {
    if (!task) return;
    setBreakingDown(true);
    setError(null);
    try {
      const res = await breakdownTask({ task_id: task.id });
      setSuggestedSteps(res.subtasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not suggest steps");
    } finally {
      setBreakingDown(false);
    }
  }

  async function onAcceptSuggestedStep(step: AISubtaskSuggestion, index: number) {
    if (!task) return;
    try {
      const created = await createSubtask(task.id, {
        title: step.title,
        position: subtasks.length,
        estimated_duration_minutes: step.estimated_duration_minutes,
      });
      setSubtasks((prev) => [...prev, created]);
      setSuggestedSteps((prev) => prev.filter((_, i) => i !== index));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add step");
    }
  }

  async function onAcceptAllSteps() {
    if (!task || suggestedSteps.length === 0) return;
    try {
      const createdList: Subtask[] = [];
      for (let i = 0; i < suggestedSteps.length; i += 1) {
        const s = suggestedSteps[i];
        const created = await createSubtask(task.id, {
          title: s.title,
          position: subtasks.length + i,
          estimated_duration_minutes: s.estimated_duration_minutes,
        });
        createdList.push(created);
      }
      setSubtasks((prev) => [...prev, ...createdList]);
      setSuggestedSteps([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add suggested steps");
    }
  }

  async function onFindTime() {
    if (!task) return;
    setSuggesting(true);
    setScheduleError(null);
    setSuggestions([]);
    try {
      const result = await suggestTimes(task.title, task.estimated_duration_minutes ?? 30);
      setSuggestions(result);
    } catch (err) {
      setSuggestions([]);
      setScheduleError(err instanceof Error ? err.message : "Could not check your calendar for free time");
    } finally {
      setSuggesting(false);
    }
  }

  async function onSchedule(suggestion: SchedulingSuggestion) {
    if (!task) return;
    try {
      const updated = await updateTask(task.id, {
        scheduled_start: new Date(suggestion.suggested_start_time).toISOString(),
        scheduled_end: new Date(suggestion.suggested_end_time).toISOString(),
      });
      setTask(updated);
      setSuggestions([]);
      setScheduleError(null);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Could not schedule this task");
    }
  }

  async function onClearSchedule() {
    if (!task) return;
    try {
      const updated = await updateTask(task.id, { scheduled_start: null, scheduled_end: null });
      setTask(updated);
      setSuggestions([]);
      setScheduleError(null);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Could not clear the schedule");
    }
  }

  async function onScheduleManually() {
    if (!task) return;
    if (!manualStart || !manualEnd) {
      setScheduleError("Pick both a start and an end time to schedule this task.");
      return;
    }
    const start = new Date(manualStart);
    const end = new Date(manualEnd);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
      setScheduleError("The end time should be after the start time.");
      return;
    }
    try {
      const updated = await updateTask(task.id, { scheduled_start: start.toISOString(), scheduled_end: end.toISOString() });
      setTask(updated);
      setSuggestions([]);
      setScheduleError(null);
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Could not schedule this task");
    }
  }

  async function createTaskReminder() {
    if (!task) return;
    if (!reminderTime) {
      setScheduleError("Pick a time for the reminder.");
      return;
    }
    setSettingReminder(true);
    setScheduleError(null);
    try {
      await createReminder({
        task_id: task.id,
        remind_at: new Date(reminderTime).toISOString(),
        notification_type: "task_due",
      });
      setReminderTime("");
      setRemindersLoading(true);
      try {
        const all = await listReminders();
        setReminders(all.filter((r) => r.task_id === task.id));
      } catch {
        setReminders([]);
      } finally {
        setRemindersLoading(false);
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Could not set a reminder");
    } finally {
      setSettingReminder(false);
    }
  }

  async function onReminderAction(reminder: Reminder, action: "start_now" | "snooze_later" | "im_busy" | "mark_complete") {
    try {
      const result = await reminderAction(reminder.id, { action });
      setReminders((prev) => prev.map((r) => (r.id === result.reminder.id ? result.reminder : r)));
      if (action === "mark_complete" && task) {
        const updatedTask = await getTask(task.id);
        setTask(updatedTask);
        setStatus(updatedTask.status);
      }
    } catch (err) {
      setScheduleError(err instanceof Error ? err.message : "Could not update the reminder");
    }
  }

  async function deleteTaskReminder(reminder: Reminder) {
    try {
      await deleteReminder(reminder.id);
      setReminders((prev) => prev.filter((r) => r.id !== reminder.id));
    } catch {
      setScheduleError("Could not delete the reminder");
    }
  }

  async function onDelete() {
    if (!task) return;
    if (!window.confirm("Delete this task and all its subtasks?")) return;
    try {
      await deleteTask(task.id);
      router.push("/tasks");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete task");
    }
  }

  async function onAddSubtask(subtaskTitle: string) {
    if (!task) return;
    try {
      const created = await createSubtask(task.id, { title: subtaskTitle, position: subtasks.length });
      setSubtasks((prev) => [...prev, created]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add subtask");
    }
  }

  async function onRenameSubtask(subtask: Subtask, nextTitle: string) {
    const trimmed = nextTitle.trim();
    if (!trimmed || trimmed === subtask.title) return;
    try {
      const updated = await updateSubtask(subtask.id, { title: trimmed });
      setSubtasks((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not rename subtask");
    }
  }

  async function onToggleSubtask(subtask: Subtask) {
    const nextStatus = subtask.status === "Completed" ? "To do" : "Completed";
    try {
      const updated = await updateSubtask(subtask.id, { status: nextStatus });
      setSubtasks((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update subtask");
    }
  }

  async function onMoveSubtask(subtask: Subtask, direction: -1 | 1) {
    const index = subtasks.findIndex((s) => s.id === subtask.id);
    const swapWith = subtasks[index + direction];
    if (!swapWith) return;
    try {
      const [a, b] = await Promise.all([
        updateSubtask(subtask.id, { position: swapWith.position }),
        updateSubtask(swapWith.id, { position: subtask.position }),
      ]);
      setSubtasks((prev) =>
        prev
          .map((s) => (s.id === a.id ? a : s.id === b.id ? b : s))
          .sort((x, y) => x.position - y.position),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reorder subtasks");
    }
  }

  async function onDeleteSubtask(subtask: Subtask) {
    try {
      await deleteSubtask(subtask.id);
      setSubtasks((prev) => prev.filter((s) => s.id !== subtask.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete subtask");
    }
  }

  if (loading) {
    return (
      <div className="pb-24 md:pb-8">
        <AppNav />
        <main className="app-shell py-6 text-sm text-[var(--text-muted)]">Loading task…</main>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="pb-24 md:pb-8">
        <AppNav />
        <main className="app-shell flex flex-col gap-4 py-6">
          <p className="text-sm text-[var(--danger)]">{error ?? "Task not found."}</p>
          <Link href="/tasks" className="text-sm font-medium text-[var(--accent)] underline">
            Back to tasks
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link href="/tasks" className="btn-ghost px-2 text-sm">
            ← Tasks
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {task.status === "Completed" ? (
              <button type="button" onClick={onUncomplete} className="btn-secondary h-9 px-4 text-xs">
                Undo
              </button>
            ) : (
              <>
                <Link href={`/focus?taskId=${task.id}`} className="btn-secondary h-9 px-4 text-xs">
                  Focus mode
                </Link>
                <button
                  type="button"
                  onClick={onComplete}
                  className="inline-flex h-9 items-center rounded-full bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:brightness-95"
                >
                  Complete
                </button>
              </>
            )}
            <button type="button" onClick={onDelete} className="btn-secondary h-9 px-4 text-xs">
              Delete
            </button>
          </div>
        </div>

        {error ? <p className="text-sm text-[var(--danger)]">{error}</p> : null}

        <form onSubmit={onSave} className="card flex flex-col gap-4 p-5 sm:p-6">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border-0 bg-transparent p-0 text-2xl font-semibold tracking-tight text-[var(--text)] outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Notes or description…"
            className="input min-h-20"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="input h-10 py-1.5">
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="input h-10 py-1.5">
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="input h-10 py-1.5">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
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
                className="input h-10 py-1.5"
              />
            </label>
            <div className="flex items-end text-xs text-[var(--text-muted)]">
              {task.completed_at ? `Completed ${new Date(task.completed_at).toLocaleString()}` : null}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={saving || !title.trim()} className="btn-primary h-10 px-5">
              {saving ? "Saving…" : "Save changes"}
            </button>
            {saved ? <span className="text-sm text-[var(--success)]">Saved</span> : null}
          </div>
        </form>

        <SubtaskSection
          subtasks={subtasks}
          aiAvailable={aiAvailable}
          breakingDown={breakingDown}
          suggestedSteps={suggestedSteps}
          onBreakdown={onBreakdown}
          onAcceptStep={onAcceptSuggestedStep}
          onAcceptAllSteps={onAcceptAllSteps}
          onDismissSuggestions={() => setSuggestedSteps([])}
          onAdd={onAddSubtask}
          onRename={onRenameSubtask}
          onToggle={onToggleSubtask}
          onMove={onMoveSubtask}
          onDelete={onDeleteSubtask}
        />

        <section className="card p-5 sm:p-6">
          <h2 className="section-kicker">Scheduling</h2>
          {task.scheduled_start && task.scheduled_end ? (
            <div className="card-muted mt-3 p-4">
              <p className="text-sm font-medium text-[var(--text)]">
                Scheduled: {formatDateTime(task.scheduled_start)} – {formatDateTime(task.scheduled_end)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onFindTime()}
                  disabled={suggesting}
                  className="btn-secondary h-9 px-4 text-xs"
                >
                  {suggesting ? "Checking…" : "Find a new time"}
                </button>
                <button type="button" onClick={() => void onClearSchedule()} className="btn-secondary h-9 px-4 text-xs">
                  Clear schedule
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm text-[var(--text-muted)]">When would a calm moment be?</p>
              <button
                type="button"
                onClick={() => void onFindTime()}
                disabled={suggesting}
                className="btn-primary mt-3 h-10 px-4"
              >
                {suggesting ? "Looking for a quiet moment…" : "Find a good time"}
              </button>
              {suggesting ? <p className="mt-2 text-sm text-[var(--text-muted)]">Checking your calendar…</p> : null}
              {scheduleError ? <p className="mt-2 text-sm text-[var(--danger)]">{scheduleError}</p> : null}
              {suggestions.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-2">
                  {suggestions.map((s) => (
                    <li key={s.id} className="card-muted flex items-center justify-between gap-3 p-3">
                      <div>
                        <p className="text-sm font-medium text-[var(--text)]">
                          {formatTime(s.suggested_start_time)} – {formatTime(s.suggested_end_time)}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">{task.estimated_duration_minutes ?? 30} min</p>
                      </div>
                      <button type="button" onClick={() => void onSchedule(s)} className="btn-primary h-9 px-4 text-xs">
                        Schedule
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {suggestions.length === 0 && !suggesting && !scheduleError ? (
                <p className="mt-2 text-sm text-[var(--text-muted)]">
                  No clear slot found. You can pick a time yourself below.
                </p>
              ) : null}
              <div className="card-muted mt-4 p-3.5">
                <p className="section-kicker">Or pick a time yourself</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                    Start
                    <input
                      type="datetime-local"
                      value={manualStart}
                      onChange={(e) => setManualStart(e.target.value)}
                      className="input h-10 py-1.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                    End
                    <input
                      type="datetime-local"
                      value={manualEnd}
                      onChange={(e) => setManualEnd(e.target.value)}
                      className="input h-10 py-1.5"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void onScheduleManually()}
                  disabled={!manualStart || !manualEnd}
                  className="btn-secondary mt-3 h-9 px-4 text-xs"
                >
                  Schedule this time
                </button>
              </div>
            </>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h2 className="section-kicker">Reminders</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Set a gentle reminder for this task. Nothing fires during your quiet hours.
          </p>
          {remindersLoading ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">Loading reminders…</p>
          ) : reminders.length === 0 ? (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="datetime-local"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="input h-10 min-w-48 flex-1 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => void createTaskReminder()}
                  disabled={settingReminder || !reminderTime}
                  className="btn-primary h-10 px-4"
                >
                  {settingReminder ? "Setting…" : "Set reminder"}
                </button>
              </div>
              {scheduleError ? <p className="mt-1 text-sm text-[var(--danger)]">{scheduleError}</p> : null}
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                No reminders set for this task yet. Pick a time and we&apos;ll nudge you gently.
              </p>
            </div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {reminders.map((reminder) => {
                const isPending = reminder.status === "pending";
                return (
                  <li key={reminder.id} className="card-muted flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-[var(--text)]">{formatDateTime(reminder.remind_at)}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {isPending ? "Pending" : reminder.status === "sent" ? "Completed" : "Dismissed"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "start_now")}
                            className="btn-primary h-8 px-3 text-xs"
                          >
                            Start now
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "snooze_later")}
                            className="btn-secondary h-8 px-3 text-xs"
                          >
                            Snooze 15 min
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "im_busy")}
                            className="btn-secondary h-8 px-3 text-xs"
                          >
                            I&apos;m busy
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onReminderAction(reminder, "mark_complete")}
                          className="inline-flex h-8 items-center rounded-full bg-emerald-600 px-3 text-xs font-medium text-white"
                        >
                          Done
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteTaskReminder(reminder)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {task.source_text ? (
          <section className="card-muted p-4 text-sm">
            <h2 className="section-kicker">Original capture</h2>
            <p className="mt-2 whitespace-pre-wrap text-[var(--text-muted)]">{task.source_text}</p>
          </section>
        ) : null}
      </main>
    </div>
  );
}

function SubtaskSection({
  subtasks,
  aiAvailable,
  breakingDown,
  suggestedSteps,
  onBreakdown,
  onAcceptStep,
  onAcceptAllSteps,
  onDismissSuggestions,
  onAdd,
  onRename,
  onToggle,
  onMove,
  onDelete,
}: {
  subtasks: Subtask[];
  aiAvailable: boolean;
  breakingDown: boolean;
  suggestedSteps: AISubtaskSuggestion[];
  onBreakdown: () => void;
  onAcceptStep: (step: AISubtaskSuggestion, index: number) => void;
  onAcceptAllSteps: () => void;
  onDismissSuggestions: () => void;
  onAdd: (title: string) => void;
  onRename: (subtask: Subtask, title: string) => void;
  onToggle: (subtask: Subtask) => void;
  onMove: (subtask: Subtask, direction: -1 | 1) => void;
  onDelete: (subtask: Subtask) => void;
}) {
  const [newTitle, setNewTitle] = useState("");
  const completed = subtasks.filter((s) => s.status === "Completed").length;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAdd(newTitle.trim());
    setNewTitle("");
  }

  return (
    <section className="card flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="section-kicker">Subtasks</h2>
          <span className="text-xs text-[var(--text-muted)]">
            {completed}/{subtasks.length} done
          </span>
        </div>
        {aiAvailable ? (
          <button
            type="button"
            disabled={breakingDown}
            onClick={onBreakdown}
            className="btn-secondary h-8 px-3 text-xs"
          >
            {breakingDown ? "Breaking down…" : "Break into steps with AI"}
          </button>
        ) : null}
      </div>

      {suggestedSteps.length > 0 ? (
        <div className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/45 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="section-kicker text-[var(--accent-ink)]">Suggested steps</span>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onAcceptAllSteps} className="btn-primary h-7 px-3 text-xs">
                Add all
              </button>
              <button type="button" onClick={onDismissSuggestions} className="btn-ghost h-7 px-2.5 text-xs">
                Dismiss
              </button>
            </div>
          </div>
          <ul className="mt-2 flex flex-col gap-1.5">
            {suggestedSteps.map((step, i) => (
              <li key={`${step.title}-${i}`} className="flex items-center justify-between gap-2 text-sm text-[var(--text)]">
                <span>{step.title}</span>
                <button
                  type="button"
                  onClick={() => onAcceptStep(step, i)}
                  className="text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  + Add
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {subtasks.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)]">No subtasks yet. Break this task into small steps.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {subtasks.map((subtask, index) => {
            const done = subtask.status === "Completed";
            return (
              <li key={subtask.id} className="flex items-center gap-2 rounded-xl px-1 py-1">
                <button
                  type="button"
                  aria-label={done ? "Mark incomplete" : "Mark complete"}
                  onClick={() => onToggle(subtask)}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    done
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-[var(--border-strong)] text-transparent hover:border-[var(--accent)]"
                  }`}
                >
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M2.5 8.5 6 12l7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <input
                  defaultValue={subtask.title}
                  onBlur={(e) => onRename(subtask, e.target.value)}
                  aria-label="Subtask title"
                  className={`min-w-0 flex-1 bg-transparent text-sm outline-none focus:underline ${
                    done ? "text-[var(--text-faint)] line-through" : "text-[var(--text)]"
                  }`}
                />
                <div className="flex items-center gap-1 text-[var(--text-faint)]">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => onMove(subtask, -1)}
                    className="btn-ghost h-7 w-7 p-0 disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={index === subtasks.length - 1}
                    onClick={() => onMove(subtask, 1)}
                    className="btn-ghost h-7 w-7 p-0 disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label="Delete subtask"
                    onClick={() => onDelete(subtask)}
                    className="btn-ghost h-7 w-7 p-0"
                  >
                    ✕
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add a small next step…"
          className="input h-10 flex-1"
        />
        <button type="submit" disabled={!newTitle.trim()} className="btn-primary h-10 px-4">
          Add
        </button>
      </form>
    </section>
  );
}

function TaskDetailInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <TaskDetailContent id={id} />;
}

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[var(--text-muted)]">Loading…</div>}>
      <TaskDetailInner params={params} />
    </Suspense>
  );
}
