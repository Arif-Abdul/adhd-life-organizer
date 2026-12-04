"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppNav from "@/components/AppNav";
import {
  deleteMe,
  disconnectCalendar,
  deleteAIConfig,
  getAIConfig,
  getAIStatus,
  getPreferences,
  listCalendarConnections,
  logout,
  me,
  startGoogleOAuth,
  updateMe,
  updateAIConfig,
  updatePreferences,
  type AIStatus,
  type AIConfig,
  type AIProvider,
  type CalendarConnection,
  type User,
  type UserPreferences,
} from "@/lib/api";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

/** Every IANA timezone the browser knows, so clients anywhere can pick theirs. */
function browserTimezones(): string[] {
  try {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
    return intl.supportedValuesOf?.("timeZone") ?? [];
  } catch {
    return [];
  }
}

const AI_PROVIDER_DEFAULTS: Record<AIProvider, { model: string; base_url: string }> = {
  openai: { model: "gpt-4o-mini", base_url: "" },
  anthropic: { model: "claude-sonnet-4-5", base_url: "https://api.anthropic.com" },
  gemini: { model: "gemini-3.8-flash", base_url: "" },
  groq: { model: "llama-3.3-70b-versatile", base_url: "" },
  ollama: { model: "llama3.1", base_url: "http://127.0.0.1:11434/v1" },
  custom: { model: "recursive/flint-v1.1:free", base_url: "https://openrouter.ai/api/v1" },
  mock: { model: "rule-based-dev", base_url: "" },
};

const OPENROUTER_FREE_MODELS = [
  { id: "recursive/flint-v1.1:free", label: "Recursive: Flint 1.1" },
  { id: "google/gemma-4-31b-it:free", label: "Google: Gemma 4 31B Instruct" },
  { id: "google/gemma-4-26b-a4b-it:free", label: "Google: Gemma 4 26B A4B Instruct" },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "NVIDIA: Nemotron 3.5 Lightning" },
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "NVIDIA: Nemotron 3 Ultra 550B" },
  { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", label: "NVIDIA: Nemotron 3 Nano Omni" },
  { id: "liquid/lfm-3-1.7b:free", label: "Liquid: LFM 3.1 7B" },
  { id: "particle-ai/particle-1:free", label: "Particle: Particle 1" },
  { id: "baidu/ernie-5.5-flash-preview:free", label: "Baidu: Ernie 5.5 Flash" },
  { id: "~recursive/flint-latest:free", label: "Recursive: Flint Latest" },
];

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
    return { label: "Connected", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" };
  }
  return { label: "Not connected", className: "bg-[var(--surface-muted)] text-[var(--text-muted)]" };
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
      <section className="card p-6">
        <h2 className="section-kicker">Google Calendar</h2>
        <p className="mt-2 text-sm text-[var(--text-muted)]">Checking your calendar connection…</p>
      </section>
    );
  }

  const status = statusStyles(connection?.connection_status ?? null);

  return (
    <section className="card p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="section-kicker">Google Calendar</h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {connection
              ? "Your calendar is connected. The planner can gently suggest quiet moments for your tasks."
              : "Connect Google Calendar to see what’s already booked and get gentle scheduling suggestions."}
          </p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}>
          <span className={`h-2 w-2 rounded-full ${connection?.connection_status === "connected" ? "bg-emerald-500" : "bg-zinc-400"}`} />
          {status.label}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {connection?.connection_status === "connected" ? (
          <>
            {connection.account_email ? (
              <p className="text-sm text-[var(--text)]">
                <span className="font-medium">Account:</span> {connection.account_email}
              </p>
            ) : null}
            <p className="text-xs text-[var(--text-muted)]">
              We only read your events. Tasks you schedule are suggestions — nothing is ever written to your calendar without your
              explicit action.
            </p>
            <button
              type="button"
              onClick={() => setConfirming((prev) => !prev)}
              className={`btn-secondary w-full ${confirming ? "border-red-300 text-red-700 dark:border-red-900 dark:text-red-300" : ""}`}
            >
              {confirming ? "Cancel disconnect" : "Disconnect"}
            </button>
            {confirming ? (
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  onDisconnect(connection.id);
                }}
                className="inline-flex h-11 w-full items-center justify-center rounded-full bg-red-600 px-4 text-sm font-medium text-white"
              >
                Yes, disconnect my calendar
              </button>
            ) : null}
          </>
        ) : (
          <button type="button" onClick={() => startGoogleOAuth()} className="btn-primary w-full">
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
  onUpdate: (input: {
    quiet_hours_enabled?: boolean;
    quiet_hours_start?: string | null;
    quiet_hours_end?: string | null;
    preferred_working_hours_start?: string | null;
    preferred_working_hours_end?: string | null;
    push_notifications_enabled?: boolean;
  }) => void;
}) {
  const [saving, setSaving] = useState(false);

  if (loading) {
    return (
      <section className="card p-6">
        <h2 className="section-kicker">Notifications &amp; reminders</h2>
        <p className="mt-2 text-sm text-[var(--text-muted)]">Loading your notification preferences…</p>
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

  async function togglePush() {
    const next = !prefs.push_notifications_enabled;
    if (next && typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission().catch(() => undefined);
    }
    setSaving(true);
    onUpdate({ push_notifications_enabled: next });
    setSaving(false);
  }

  return (
    <section className="card p-6">
      <h2 className="section-kicker">Notifications &amp; reminders</h2>
      <p className="mt-1 text-sm text-[var(--text-muted)]">
        Gentle reminders help you start tasks without pressure. Nothing fires during quiet hours, and you can always snooze or dismiss.
      </p>

      <div className="mt-4 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-[var(--text)]">Quiet hours</h3>
            <p className="text-xs text-[var(--text-muted)]">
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
            className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors ${
              prefs.quiet_hours_enabled
                ? "border-emerald-600 bg-emerald-600"
                : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                prefs.quiet_hours_enabled ? "translate-x-7" : "translate-x-1"
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        {prefs.quiet_hours_enabled ? (
          <div className="card-muted flex flex-col gap-3 p-3.5">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                Quiet start
                <input
                  type="time"
                  value={prefs.quiet_hours_start ?? ""}
                  onChange={(e) => onUpdate({ quiet_hours_start: e.target.value || null })}
                  disabled={saving}
                  className="input h-10 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                Quiet end
                <input
                  type="time"
                  value={prefs.quiet_hours_end ?? ""}
                  onChange={(e) => onUpdate({ quiet_hours_end: e.target.value || null })}
                  disabled={saving}
                  className="input h-10 py-1.5"
                />
              </label>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Example: 22:00 to 08:00 keeps your evenings and mornings calm.
            </p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-[var(--text)]">Push notifications</h3>
            <p className="text-xs text-[var(--text-muted)]">Receive browser reminders when a task is due.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.push_notifications_enabled}
            onClick={() => void togglePush()}
            className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors ${
              prefs.push_notifications_enabled
                ? "border-emerald-600 bg-emerald-600"
                : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                prefs.push_notifications_enabled ? "translate-x-7" : "translate-x-1"
              }`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="border-t pt-4">
          <h3 className="text-sm font-medium text-[var(--text)]">Preferred working hours</h3>
          <p className="text-xs text-[var(--text-muted)]">Helps the scheduler suggest calm slots during your day.</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Day starts
              <input
                type="time"
                value={prefs.preferred_working_hours_start ?? ""}
                onChange={(e) => onUpdate({ preferred_working_hours_start: e.target.value || null })}
                className="input h-10 py-1.5"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
              Day ends
              <input
                type="time"
                value={prefs.preferred_working_hours_end ?? ""}
                onChange={(e) => onUpdate({ preferred_working_hours_end: e.target.value || null })}
                className="input h-10 py-1.5"
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}

function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [ai, setAi] = useState<AIStatus | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiSaving, setAiSaving] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [connections, setConnections] = useState<CalendarConnection[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [preferencesLoading, setPreferencesLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const calendarStatus = searchParams.get("calendar");
  const calendarEmail = searchParams.get("email");
  const googleNotConfigured = calendarStatus === "error" && calendarEmail === "google_not_configured";

  const timezoneOptions = useMemo(() => {
    const set = new Set<string>(["UTC", ...COMMON_TIMEZONES, ...browserTimezones()]);
    if (timezone) set.add(timezone);
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) set.add(detected);
    } catch {
      // ignore
    }
    const ordered = Array.from(set).sort((a, b) => a.localeCompare(b));
    return ["UTC", ...ordered.filter((zone) => zone !== "UTC")];
  }, [timezone]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [u, a, config] = await Promise.all([
          me(),
          getAIStatus().catch(() => null),
          getAIConfig().catch(() => null),
        ]);
        if (!cancelled) {
          setUser(u);
          setDisplayName(u.display_name ?? "");
          setTimezone(u.timezone || "UTC");
          setAi(a);
          setAiConfig(config);
        }
      } catch {
        // redirect handled by api client on 401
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

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    setProfileError(null);
    try {
      const updated = await updateMe({
        display_name: displayName.trim() || null,
        timezone,
      });
      setUser(updated);
      setProfileNotice("Profile saved.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Could not update profile");
    } finally {
      setSavingProfile(false);
    }
  }

  async function onUpdatePreferences(input: {
    quiet_hours_enabled?: boolean;
    quiet_hours_start?: string | null;
    quiet_hours_end?: string | null;
    preferred_working_hours_start?: string | null;
    preferred_working_hours_end?: string | null;
    push_notifications_enabled?: boolean;
  }) {
    try {
      const updated = await updatePreferences(input);
      setPreferences(updated);
    } catch {
      // keep the UI as-is; the user can retry
    }
  }

    async function onSaveAIConfig(e: React.FormEvent) {
      e.preventDefault();
      if (!aiConfig) return;
      setAiSaving(true);
      setAiNotice(null);
      setAiError(null);
      try {
        const updated = await updateAIConfig({
          provider: aiConfig.provider as "openai" | "anthropic" | "gemini" | "groq" | "ollama" | "custom" | "mock",
          model: aiConfig.model || null,
          base_url: aiConfig.base_url || null,
          api_key: aiApiKey.trim() || null,
          enabled: aiConfig.enabled,
        });
        setAiConfig(updated);
        setAiApiKey("");
        setAiNotice("AI provider saved.");
        setAi(await getAIStatus());
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "Could not save AI configuration");
      } finally {
        setAiSaving(false);
      }
    }

    async function onRemoveAIConfig() {
      setAiSaving(true);
      setAiNotice(null);
      setAiError(null);
      try {
        await deleteAIConfig();
        setAiConfig({
          provider: "",
          model: "",
          base_url: "",
          api_key_configured: false,
          enabled: false,
        });
        setAi(await getAIStatus());
        setAiNotice("AI configuration removed.");
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "Could not remove AI configuration");
      } finally {
        setAiSaving(false);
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

  async function onDeleteAccount() {
    setDeleting(true);
    try {
      await deleteMe();
      router.push("/");
    } catch {
      setDeleting(false);
    }
  }

  const connection = connections[0] ?? null;

  const openRouterFreeModelOptions = useMemo(() => {
    const current = (aiConfig?.model || "").trim();
    const selected =
      OPENROUTER_FREE_MODELS.find((m) => m.id === current)?.id ?? OPENROUTER_FREE_MODELS[0].id;
    return { selected, options: OPENROUTER_FREE_MODELS };
  }, [aiConfig?.model]);

  return (
    <div className="pb-24 md:pb-10">
      <AppNav />

      <main className="app-shell flex flex-col gap-5 py-6">
        <div className="pt-1">
          <span className="section-kicker text-[var(--accent)]">Preferences</span>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Settings</h1>
        </div>

        {googleNotConfigured ? (
          <div
            role="status"
            className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-sm text-[var(--text-muted)]"
          >
            <p className="font-medium text-[var(--text)]">Google Calendar isn&apos;t configured yet.</p>
            <p className="mt-1">
              No setup needed for now — task planning works fine without it. You can connect Google Calendar later once the
              backend has Google credentials configured.
            </p>
          </div>
        ) : null}
        {calendarStatus === "error" && !googleNotConfigured ? (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <p className="font-medium">We couldn&apos;t connect to Google Calendar.</p>
            <p className="mt-1">
              No worries — you can try again whenever you&apos;re ready. Task planning works fine without it.
            </p>
          </div>
        ) : null}
        {calendarStatus === "connected" ? (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <p className="font-medium">Google Calendar connected.</p>
            {calendarEmail ? <p className="mt-1">Account: {calendarEmail}</p> : null}
          </div>
        ) : null}

        <section className="card p-6">
          <h2 className="section-kicker">Profile</h2>
          {loading ? (
            <p className="mt-2 text-sm text-[var(--text-muted)]">Loading…</p>
          ) : (
            <form onSubmit={onSaveProfile} className="mt-3 flex flex-col gap-3">
              <p className="text-sm text-[var(--text-muted)]">
                <span className="font-medium text-[var(--text)]">Email:</span> {user?.email}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  Display name
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name"
                    className="input h-10 py-1.5"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  Timezone
                  <select value={timezone} onChange={(e) => setTimezone(e.target.value)} className="input h-10 py-1.5">
                    {timezoneOptions.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {profileError ? <p className="text-xs text-[var(--danger)]">{profileError}</p> : null}
              {profileNotice ? <p className="text-xs text-[var(--success)]">{profileNotice}</p> : null}
              <button type="submit" disabled={savingProfile} className="btn-primary h-10 w-fit px-5">
                {savingProfile ? "Saving…" : "Save profile"}
              </button>
            </form>
          )}
        </section>

        <GoogleCalendarSection connection={connection} loading={calendarLoading} onDisconnect={onDisconnect} />

        <NotificationPreferencesSection
          preferences={preferences}
          loading={preferencesLoading}
          onUpdate={onUpdatePreferences}
        />

        <section className="card p-6">
          <h2 className="section-kicker">AI configuration</h2>
          {ai && aiConfig ? (
            <form onSubmit={onSaveAIConfig} className="mt-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1 text-sm text-[var(--text)]">
              <p className="flex items-center gap-2">
                <span className={`h-2 w-2 rounded-full ${ai.available ? "bg-emerald-500" : "bg-zinc-400"}`} />
                <span className="font-medium">{ai.available ? "Available" : "Unavailable"}</span>
                {ai.dev_mode ? (
                  <span className="pill bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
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
              <p className="text-[var(--text-muted)]">{ai.message}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  Provider
                  <select
                    value={aiConfig.provider || "ollama"}
                    onChange={(e) => {
                      const provider = e.target.value as AIProvider;
                      setAiConfig({
                        ...aiConfig,
                        ...AI_PROVIDER_DEFAULTS[provider],
                        provider,
                        api_key_configured: provider === aiConfig.provider && aiConfig.api_key_configured,
                      });
                      setAiApiKey("");
                    }}
                    className="input h-10 py-1.5"
                  >
                    <option value="anthropic">Anthropic Claude</option>
                    <option value="gemini">Google Gemini</option>
                    <option value="openai">OpenAI</option>
                    <option value="groq">Groq</option>
                    <option value="ollama">Ollama (local)</option>
                    <option value="custom">Custom OpenAI-compatible</option>
                    <option value="mock">Development mock</option>
                  </select>                </label>
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  Model
                  {aiConfig.provider === "custom" ? (
                    <select
                      value={openRouterFreeModelOptions.selected}
                      onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                      className="input h-10 py-1.5"
                    >
                      {openRouterFreeModelOptions.options.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.id})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={aiConfig.model}
                      onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                      placeholder={
                        AI_PROVIDER_DEFAULTS[aiConfig.provider || "ollama"].model
                      }
                      className="input h-10 py-1.5"
                    />
                  )}
                </label>
              </div>

              {aiConfig.provider === "ollama" || aiConfig.provider === "custom" || aiConfig.provider === "anthropic" ? (
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  Base URL
                  <input
                    value={aiConfig.base_url}
                    onChange={(e) => setAiConfig({ ...aiConfig, base_url: e.target.value })}
                    placeholder={
                      aiConfig.provider === "ollama" ? "http://127.0.0.1:11434/v1" :
                      aiConfig.provider === "anthropic" ? "https://api.anthropic.com" :
                      "https://your-provider.example/v1"
                    }
                    className="input h-10 py-1.5"
                  />
                </label>
              ) : null}

              {aiConfig.provider !== "ollama" && aiConfig.provider !== "mock" ? (
                <label className="flex flex-col gap-1 text-xs text-[var(--text-muted)]">
                  API key
                  <input
                    type="password"
                    value={aiApiKey}
                    onChange={(e) => setAiApiKey(e.target.value)}
                    placeholder={aiConfig.api_key_configured ? "Configured — enter a new key to replace it" : "Paste your API key"}
                    autoComplete="off"
                    className="input h-10 py-1.5"
                  />
                </label>
              ) : null}

              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">Use this AI provider</p>
                  <p className="text-xs text-[var(--text-muted)]">Enable AI for inbox, breakdown, and assistant features.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiConfig.enabled}
                  onClick={() => setAiConfig({ ...aiConfig, enabled: !aiConfig.enabled })}
                  className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border-2 ${
                    aiConfig.enabled ? "border-emerald-600 bg-emerald-600" : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
                  }`}
                >
                  <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${aiConfig.enabled ? "translate-x-7" : "translate-x-1"}`} />
                </button>
              </div>

              {aiError ? <p className="text-xs text-[var(--danger)]">{aiError}</p> : null}
              {aiNotice ? <p className="text-xs text-[var(--success)]">{aiNotice}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={aiSaving} className="btn-primary h-10 px-5">
                  {aiSaving ? "Saving…" : "Save AI provider"}
                </button>
                {aiConfig.provider ? (
                  <button type="button" disabled={aiSaving} onClick={() => void onRemoveAIConfig()} className="btn-secondary h-10 px-5">
                    Use backend default
                  </button>
                ) : null}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                API keys are encrypted at rest. Only submitted text is sent to the selected provider.
              </p>
            </form>
          ) : (
            <p className="mt-2 text-sm text-[var(--text-muted)]">Could not load AI status.</p>
          )}
        </section>

        <section className="card flex flex-col gap-3 p-6">
          <h2 className="section-kicker">Account</h2>
          <button type="button" onClick={() => void onLogout()} className="btn-secondary w-full">
            Log out
          </button>

          <div className="border-t pt-3">
            <button
              type="button"
              onClick={() => setConfirmDelete((v) => !v)}
              className="btn-ghost w-full text-xs text-[var(--danger)]"
            >
              {confirmDelete ? "Cancel account deletion" : "Delete account and all data"}
            </button>
            {confirmDelete ? (
              <div className="card-muted mt-2 flex flex-col gap-2 p-3.5 text-xs text-[var(--text-muted)]">
                <p>This permanently deletes your account, tasks, subtasks, reminders, and AI conversation history.</p>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void onDeleteAccount()}
                  className="inline-flex h-10 w-full items-center justify-center rounded-full bg-red-600 px-4 text-sm font-medium text-white disabled:opacity-60"
                >
                  {deleting ? "Deleting…" : "Yes, permanently delete my account"}
                </button>
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-[var(--text-muted)]">Loading…</div>}>
      <SettingsContent />
    </Suspense>
  );
}
