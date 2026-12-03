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
  completeTask,
  createReminder,
  createSubtask,
  deleteSubtask,
  deleteTask,
  getTask,
  listReminders,
  listSubtasks,
  reminderAction,
  deleteReminder,
  suggestTimes,
  updateSubtask,
  updateTask,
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
      const [t, s] = await Promise.all([getTask(taskId), listSubtasks(taskId)]);
      setTask(t);
      setSubtasks(s);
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
        if (!task) return;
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
      if (action === "mark_complete") {
        const updatedTask = await getTask(task!.id);
        setTask(updatedTask);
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
        <main className="mx-auto max-w-3xl px-4 py-6 text-sm text-zinc-500 dark:text-zinc-400">Loading task…</main>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="pb-24 md:pb-8">
        <AppNav />
        <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
          <p className="text-sm text-red-600 dark:text-red-400">{error ?? "Task not found."}</p>
          <Link href="/tasks" className="text-sm font-medium underline">
            Back to tasks
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/tasks" className="text-sm font-medium text-zinc-600 dark:text-zinc-400">
            ← Tasks
          </Link>
          <div className="flex items-center gap-2">
            {task.status !== "Completed" ? (
              <button
                type="button"
                onClick={onComplete}
                className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-medium text-white"
              >
                Complete
              </button>
            ) : null}
            <button
              type="button"
              onClick={onDelete}
              className="rounded-full border border-zinc-300 px-4 py-1.5 text-sm font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
            >
              Delete
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}

        <form onSubmit={onSave} className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border-0 bg-transparent p-0 text-2xl font-semibold tracking-tight outline-none"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Notes or description…"
            className="min-h-20 w-full rounded-xl border border-zinc-300 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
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
                className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <div className="flex items-end text-xs text-zinc-500 dark:text-zinc-400">
              {task.completed_at ? `Completed ${new Date(task.completed_at).toLocaleString()}` : null}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="h-10 rounded-full bg-zinc-900 px-5 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
            {saved ? <span className="text-sm text-emerald-600 dark:text-emerald-400">Saved</span> : null}
          </div>
        </form>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Scheduling</h2>
          {task.scheduled_start && task.scheduled_end ? (
            <div className="mt-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-900">
              <p className="text-sm font-medium">
                Scheduled: {formatDateTime(task.scheduled_start)} – {formatDateTime(task.scheduled_end)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onFindTime()}
                  disabled={suggesting}
                  className="h-10 rounded-full border border-zinc-300 px-4 text-sm font-medium disabled:opacity-60 dark:border-zinc-700"
                >
                  {suggesting ? "Checking…" : "Find a new time"}
                </button>
                <button
                  type="button"
                  onClick={() => void onClearSchedule()}
                  className="h-10 rounded-full border border-zinc-300 px-4 text-sm font-medium dark:border-zinc-700"
                >
                  Clear schedule
                </button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">When would a calm moment be?</p>
              <button
                type="button"
                onClick={() => void onFindTime()}
                disabled={suggesting}
                className="mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {suggesting ? "Looking for a quiet moment…" : "Find a good time"}
              </button>
              {suggesting ? <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">Checking your calendar…</p> : null}
              {scheduleError ? <p className="mt-2 text-sm text-red-600 dark:text-red-400">{scheduleError}</p> : null}
              {suggestions.length > 0 ? (
                <ul className="mt-3 flex flex-col gap-2">
                  {suggestions.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                      <div>
                        <p className="text-sm font-medium">
                          {formatTime(s.suggested_start_time)} – {formatTime(s.suggested_end_time)}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{task.estimated_duration_minutes ?? 30} min</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onSchedule(s)}
                        className="h-10 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        Schedule
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {suggestions.length === 0 && !suggesting && !scheduleError ? (
                <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">No clear slot found. You can pick a time yourself below.</p>
              ) : null}
              <div className="mt-4 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Or pick a time yourself</p>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Start
                    <input
                      type="datetime-local"
                      value={manualStart}
                      onChange={(e) => setManualStart(e.target.value)}
                      className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                    End
                    <input
                      type="datetime-local"
                      value={manualEnd}
                      onChange={(e) => setManualEnd(e.target.value)}
                      className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => void onScheduleManually()}
                  disabled={!manualStart || !manualEnd}
                  className="mt-2 inline-flex h-10 items-center rounded-full bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Schedule this time
                </button>
              </div>
            </>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Reminders</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Set a gentle reminder for this task. Nothing fires during your quiet hours.
          </p>
          {remindersLoading ? (
            <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">Loading reminders…</p>
          ) : reminders.length === 0 ? (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="flex-1 h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => void createTaskReminder()}
                  disabled={settingReminder || !reminderTime}
                  className="h-10 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  {settingReminder ? "Setting…" : "Set reminder"}
                </button>
              </div>
              {scheduleError ? <p className="mt-1 text-sm text-red-600 dark:text-red-400">{scheduleError}</p> : null}
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                No reminders set for this task yet. Pick a time and we&apos;ll nudge you gently.
              </p>
            </div>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {reminders.map((reminder) => {
                const isPending = reminder.status === "pending";
                return (
                  <li key={reminder.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
                    <div className="flex-1">
                      <p className="text-sm font-medium">
                        {formatDateTime(reminder.remind_at)}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {isPending ? "Pending" : reminder.status === "sent" ? "Completed" : "Dismissed"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {isPending ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "start_now")}
                            className="h-9 rounded-full bg-zinc-900 px-3 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
                          >
                            Start now
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "snooze_later")}
                            className="h-9 rounded-full border border-zinc-300 px-3 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                          >
                            Snooze 15 min
                          </button>
                          <button
                            type="button"
                            onClick={() => void onReminderAction(reminder, "im_busy")}
                            className="h-9 rounded-full border border-zinc-300 px-3 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
                          >
                            I&apos;m busy
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void onReminderAction(reminder, "mark_complete")}
                          className="h-9 rounded-full bg-emerald-600 px-3 text-xs font-medium text-white"
                        >
                          Done
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteTaskReminder(reminder)}
                        className="h-9 rounded-full border border-zinc-300 px-3 text-xs font-medium text-zinc-500 dark:border-zinc-700 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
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

        <SubtaskSection
          subtasks={subtasks}
          onAdd={onAddSubtask}
          onToggle={onToggleSubtask}
          onMove={onMoveSubtask}
          onDelete={onDeleteSubtask}
        />

        {task.source_text ? (
          <section className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Original capture</h2>
            <p className="mt-2 whitespace-pre-wrap text-zinc-700 dark:text-zinc-300">{task.source_text}</p>
          </section>
        ) : null}
      </main>
    </div>
  );
}

function SubtaskSection({
  subtasks,
  onAdd,
  onToggle,
  onMove,
  onDelete,
}: {
  subtasks: Subtask[];
  onAdd: (title: string) => void;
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
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Subtasks</h2>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">
          {completed}/{subtasks.length} done
        </span>
      </div>

      {subtasks.length === 0 ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">No subtasks yet. Break this task into small steps.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {subtasks.map((subtask, index) => {
            const done = subtask.status === "Completed";
            return (
              <li key={subtask.id} className="flex items-center gap-2 rounded-lg px-1 py-1.5">
                <button
                  type="button"
                  aria-label={done ? "Mark incomplete" : "Mark complete"}
                  onClick={() => onToggle(subtask)}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    done
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : "border-zinc-300 text-transparent hover:border-zinc-500 dark:border-zinc-600"
                  }`}
                >
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M2.5 8.5 6 12l7.5-8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                <span className={`min-w-0 flex-1 text-sm ${done ? "text-zinc-400 line-through dark:text-zinc-500" : ""}`}>
                  {subtask.title}
                </span>
                <div className="flex items-center gap-1 text-zinc-400">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => onMove(subtask, -1)}
                    className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={index === subtasks.length - 1}
                    onClick={() => onMove(subtask, 1)}
                    className="rounded p-1 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label="Delete subtask"
                    onClick={() => onDelete(subtask)}
                    className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"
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
          className="h-10 flex-1 rounded-lg border border-zinc-300 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={!newTitle.trim()}
          className="h-10 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
        >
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
    <Suspense fallback={<div className="p-4">Loading…</div>}>
      <TaskDetailInner params={params} />
    </Suspense>
  );
}
