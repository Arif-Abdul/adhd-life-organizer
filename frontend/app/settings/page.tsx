"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  disconnectCalendar,
  getAIStatus,
  getPreferences,
  listCalendarConnections,
  logout,
  me,
  startGoogleOAuth,
  updatePreferences,
  type CalendarConnection,
  type UserPreferences,
} from "@/lib/api";
import { AIStatus, User } from "@/lib/api";
import AppNav from "@/components/AppNav";

function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function statusStyles(status: string | null): { label: string; className: string } {
  if (status === "connected") {
    return { label: "Connected", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" };
  }
  return { label: "Not connected", className: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300" };
}

function GoogleCalendarSection({
  connection,
  loading,
  onDisconnect,
}: {
  connection: CalendarConnection | null;
  loading: boolean;
  onDisconnect: (connectionId: number) => void;
}) {
  const [confirming, setConfirming] = useState(false);

  if (loading) {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Google Calendar</h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Checking your calendar connection…</p>
      </section>
    );
  }

  const status = statusStyles(connection?.connection_status ?? null);

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Google Calendar</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {connection
              ? "Your calendar is connected. The planner can gently suggest quiet moments for your tasks."
              : "Connect Google Calendar to see what’s already booked and get gentle scheduling suggestions."}
          </p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}>
          <span className={`h-2 w-2 rounded-full ${connection?.connection_status === "connected" ? "bg-emerald-500" : "bg-zinc-400"}`} />
          {status.label}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {connection?.connection_status === "connected" ? (
          <>
            {connection.account_email ? (
              <p className="text-sm text-zinc-700 dark:text-zinc-300">
                <span className="font-medium">Account:</span> {connection.account_email}
              </p>
            ) : null}
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              We only read your events. Tasks you schedule are suggestions — nothing is ever written to your calendar without your
              explicit action.
            </p>
            <button
              type="button"
              disabled={confirming}
              onClick={() => setConfirming((prev) => !prev)}
              className={`h-11 w-full rounded-full border px-4 text-sm font-medium disabled:opacity-60 ${
                confirming
                  ? "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                  : "border-zinc-300 text-zinc-700 dark:border-zinc-700 dark:text-zinc-200"
              }`}
            >
              {confirming ? "Tap again to confirm disconnect" : "Disconnect"}
            </button>
            {confirming ? (
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  onDisconnect(connection.id);
                }}
                className="h-11 w-full rounded-full bg-red-600 px-4 text-sm font-medium text-white"
              >
                Yes, disconnect my calendar
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            onClick={() => startGoogleOAuth()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-zinc-900 px-4 text-sm font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            <GoogleLogo className="h-5 w-5" />
            Connect Google Calendar
          </button>
        )}
      </div>
    </section>
  );
}

function NotificationPreferencesSection({
  preferences,
  loading,
  onUpdate,
}: {
  preferences: UserPreferences | null;
  loading: boolean;
  onUpdate: (input: { quiet_hours_enabled?: boolean; quiet_hours_start?: string | null; quiet_hours_end?: string | null; push_notifications_enabled?: boolean }) => void;
}) {
  const [saving, setSaving] = useState(false);

  if (loading) {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Notifications</h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Loading your notification preferences…</p>
      </section>
    );
  }

  const prefs = preferences ?? {
    id: 0,
    user_id: 0,
    quiet_hours_enabled: false,
    quiet_hours_start: null,
    quiet_hours_end: null,
    preferred_working_hours_start: null,
    preferred_working_hours_end: null,
    reminder_default_intervals_minutes: null,
    push_notifications_enabled: false,
    email_notifications_enabled: false,
    created_at: "",
    updated_at: null,
  };

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Notifications &amp; reminders</h2>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Gentle reminders help you start tasks without pressure. Nothing fires during quiet hours, and you can always snooze or dismiss.
      </p>

      <div className="mt-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Quiet hours</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No reminders will fire during this window. They resume automatically afterward.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.quiet_hours_enabled}
            onClick={() => {
              setSaving(true);
              onUpdate({ quiet_hours_enabled: !prefs.quiet_hours_enabled });
              setSaving(false);
            }}
            className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
              prefs.quiet_hours_enabled
                ? "bg-emerald-600 border-emerald-600"
                : "bg-zinc-200 border-zinc-300 dark:bg-zinc-700 dark:border-zinc-600"
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full bg-white shadow ring-0 transition-transform ${prefs.quiet_hours_enabled ? "translate-x-7" : "translate-x-1"}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {prefs.quiet_hours_enabled ? (
          <div className="ml-10 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                Start
                <input
                  type="time"
                  value={prefs.quiet_hours_start ?? ""}
                  onChange={(e) => {
                    setSaving(true);
                    onUpdate({ quiet_hours_start: e.target.value || null });
                    setSaving(false);
                  }}
                  disabled={saving}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                End
                <input
                  type="time"
                  value={prefs.quiet_hours_end ?? ""}
                  onChange={(e) => {
                    setSaving(true);
                    onUpdate({ quiet_hours_end: e.target.value || null });
                    setSaving(false);
                  }}
                  disabled={saving}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 disabled:opacity-60"
                />
              </label>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Example: 22:00 to 08:00 keeps your evenings and mornings calm.
            </p>
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Push notifications</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Receive browser reminders when a task is due.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.push_notifications_enabled}
            onClick={() => {
              setSaving(true);
              onUpdate({ push_notifications_enabled: !prefs.push_notifications_enabled });
              setSaving(false);
            }}
            className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${
              prefs.push_notifications_enabled
                ? "bg-emerald-600 border-emerald-600"
                : "bg-zinc-200 border-zinc-300 dark:bg-zinc-700 dark:border-zinc-600"
            }`}
          >
            <span
              className={`inline-block h-3 w-3 rounded-full bg-white shadow ring-0 transition-transform ${prefs.push_notifications_enabled ? "translate-x-7" : "translate-x-1"}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {prefs.push_notifications_enabled ? (
          <p className="ml-10 text-xs text-zinc-500 dark:text-zinc-400">
            Enable browser notifications when prompted. You can turn this off anytime in your browser settings.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [ai, setAi] = useState<AIStatus | null>(null);
  const [connections, setConnections] = useState<CalendarConnection[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [loading, setLoading] = useState(true);

  const calendarStatus = searchParams.get("calendar");
  const calendarEmail = searchParams.get("email");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [u, a] = await Promise.all([me(), getAIStatus().catch(() => null)]);
        if (!cancelled) {
          setUser(u);
          setAi(a);
        }
      } catch {
        // ignore; user state stays null (redirect handled by api client on 401)
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCalendar() {
      setCalendarLoading(true);
      try {
        const conns = await listCalendarConnections();
        if (!cancelled) setConnections(conns);
      } catch {
        if (!cancelled) setConnections([]);
      } finally {
        if (!cancelled) setCalendarLoading(false);
      }
    }
    void loadCalendar();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadPreferences() {
      setPreferencesLoading(true);
      try {
        const prefs = await getPreferences();
        if (!cancelled) setPreferences(prefs);
      } catch {
        if (!cancelled) setPreferences(null);
      } finally {
        if (!cancelled) setPreferencesLoading(false);
      }
    }
    void loadPreferences();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onUpdatePreferences(input: {
    quiet_hours_enabled?: boolean;
    quiet_hours_start?: string | null;
    quiet_hours_end?: string | null;
    push_notifications_enabled?: boolean;
  }) {
    try {
      const updated = await updatePreferences(input);
      setPreferences(updated);
    } catch {
      // keep the UI as-is; the user can retry
    }
  }

  async function onDisconnect(connectionId: number) {
    try {
      await disconnectCalendar(connectionId);
      setConnections((prev) => prev.filter((c) => c.id !== connectionId));
    } catch {
      // keep the connection visible; user can retry
    }
  }

  async function onLogout() {
    try {
      await logout();
    } finally {
      router.push("/login");
    }
  }

  const connection = connections[0] ?? null;

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Settings</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
        {calendarStatus === "error" ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"
          >
            <p className="font-medium">We couldn&apos;t connect to Google Calendar.</p>
            <p className="mt-1 text-amber-700 dark:text-amber-300">
              No worries — you can try again whenever you&apos;re ready. Task planning works fine without it.
            </p>
          </div>
        ) : null}
        {calendarStatus === "connected" ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
          >
            <p className="font-medium">Google Calendar connected.</p>
            {calendarEmail ? <p className="mt-1 text-emerald-700 dark:text-emerald-300">Account: {calendarEmail}</p> : null}
          </div>
        ) : null}

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Profile</h2>
          {loading ? (
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Loading…</p>
          ) : (
            <div className="mt-3 flex flex-col gap-1 text-sm">
              <p><span className="font-medium">Email:</span> {user?.email}</p>
              <p><span className="font-medium">Display name:</span> {user?.display_name ?? "—"}</p>
              <p><span className="font-medium">Timezone:</span> {user?.timezone ?? "UTC"}</p>
            </div>
          )}
        </section>

        <GoogleCalendarSection connection={connection} loading={calendarLoading} onDisconnect={onDisconnect} />

        <NotificationPreferencesSection
          preferences={preferences}
          loading={preferencesLoading}
          onUpdate={onUpdatePreferences}
        />

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">AI configuration</h2>
          {ai ? (
            <div className="mt-3 flex flex-col gap-1 text-sm">
              <p className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${ai.available ? "bg-emerald-500" : "bg-zinc-400"}`} />
                <span className="font-medium">{ai.available ? "Available" : "Unavailable"}</span>
                {ai.dev_mode ? (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    dev mode
                  </span>
                ) : null}
              </p>
              {ai.provider ? (
                <p>
                  <span className="font-medium">Provider:</span> {ai.provider}
                </p>
              ) : null}
              {ai.model ? (
                <p>
                  <span className="font-medium">Model:</span> {ai.model}
                </p>
              ) : null}
              <p className="text-zinc-600 dark:text-zinc-400">{ai.message}</p>
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                Only the text you submit for structuring is sent to the configured provider. Task management works without AI.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Could not load AI status.</p>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Account</h2>
          <button
            onClick={() => void onLogout()}
            className="mt-3 h-11 w-full rounded-full border border-zinc-300 font-medium dark:border-zinc-700"
          >
            Log out
          </button>
        </section>
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-zinc-500 dark:text-zinc-400">Loading…</div>}>
      <SettingsContent />
    </Suspense>
  );
}
