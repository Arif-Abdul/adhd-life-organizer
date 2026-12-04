"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getDueReminders, getPreferences, getToken, me, reminderAction, updatePreferences, type Reminder, type UserPreferences } from "@/lib/api";
import { publicAsset } from "@/lib/site";

type IconProps = { className?: string };

function SunIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.5M12 19v2.5M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2.5 12H5M19 12h2.5M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" strokeLinecap="round" />
    </svg>
  );
}
// Inbox tab removed (Priority 2); `/inbox` route remains for compatibility.
function CheckIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M8 12.5l2.5 2.5L16 9.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function SparkIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function GearIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M19 12a7 7 0 00-.1-1l2.1-1.6-2-3.4-2.5 1a7 7 0 00-1.7-1l-.4-2.7h-4l-.4 2.7a7 7 0 00-1.7 1l-2.5-1-2 3.4L5.1 11A7 7 0 005 12c0 .34.03.67.1 1l-2.1 1.6 2 3.4 2.5-1a7 7 0 001.7 1l.4 2.7h4l.4-2.7a7 7 0 001.7-1l2.5 1 2-3.4L18.9 13c.07-.33.1-.66.1-1z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function BellIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <path d="M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.73 21a2 2 0 01-3.46 0" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const links = [
  { href: "/dashboard", label: "Today", Icon: SunIcon },
  // Priority 2: no separate inbox room; captured items land in to-do on the
  // consolidated Tasks view. `/inbox` route kept as a compatibility alias.
  { href: "/tasks", label: "Tasks", Icon: CheckIcon },
  { href: "/ai", label: "AI", Icon: SparkIcon },
  { href: "/settings", label: "Settings", Icon: GearIcon },
];

function NotificationBell() {
  const [due, setDue] = useState<Reminder[]>([]);
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [quietBusy, setQuietBusy] = useState(false);
  const notifiedIds = useRef<Set<number>>(new Set());
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadDue = useCallback(async () => {
    if (!getToken()) return;
    try {
      const items = await getDueReminders();
      setDue(items);
      if (
        items.length > 0 &&
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        const prefs = await getPreferences().catch(() => null);
        if (prefs?.push_notifications_enabled) {
          for (const item of items) {
            if (!notifiedIds.current.has(item.id)) {
              notifiedIds.current.add(item.id);
              new Notification("Gentle reminder", {
                body: "You have a scheduled task reminder waiting when you're ready.",
              });
            }
          }
        }
      }
    } catch {
      // Quietly ignore polling errors; navigation stays usable.
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function poll() {
      if (!active) return;
      await loadDue();
    }
    const initial = setTimeout(() => void poll(), 0);
    const interval = setInterval(() => void poll(), 60000);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [loadDue]);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    getPreferences()
      .then((p) => {
        if (active) setPrefs(p);
      })
      .catch(() => {
        // Preferences are optional for the bell UI; ignore failures.
      });
    return () => {
      active = false;
    };
  }, [open]);

  const quietEnabled = Boolean(prefs?.quiet_hours_enabled);

  async function handleToggleQuietHours() {
    const next = !quietEnabled;
    setQuietBusy(true);
    try {
      const input: { quiet_hours_enabled: boolean; quiet_hours_start?: string | null; quiet_hours_end?: string | null } = {
        quiet_hours_enabled: next,
      };
      if (next) {
        // When enabling from the bell, fall back to a sensible default window
        // if the user has never configured quiet hours times yet.
        input.quiet_hours_start = prefs?.quiet_hours_start ?? "22:00:00";
        input.quiet_hours_end = prefs?.quiet_hours_end ?? "08:00:00";
      }
      const updated = await updatePreferences(input);
      setPrefs(updated);
    } catch {
      // Keep the previous state if the save fails.
    } finally {
      setQuietBusy(false);
    }
  }

  async function handleAction(id: number, action: "snooze_later" | "im_busy" | "mark_complete") {
    setBusyId(id);
    try {
      await reminderAction(id, { action });
      setDue((prev) => prev.filter((r) => r.id !== id));
    } catch {
      // Keep item visible so user can retry.
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={due.length > 0 ? `${due.length} due reminder${due.length === 1 ? "" : "s"}` : "Reminders"}
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl transition hover:bg-[var(--surface-muted)]"
      >
        <BellIcon className="h-5 w-5 text-[var(--text-muted)]" />
        {due.length > 0 ? (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white"
            style={{
              background: "linear-gradient(135deg, var(--pink), var(--accent))",
              boxShadow: "0 0 6px rgba(236, 72, 153, 0.4)",
            }}
          >
            {due.length > 9 ? "9+" : due.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="card absolute right-0 top-11 z-40 w-72 p-3.5 shadow-[var(--shadow-float)]">
          <div className="pb-2">
            <div className="flex items-center justify-between">
              <span className="section-kicker">Reminders</span>
              <button
                type="button"
                role="switch"
                aria-checked={quietEnabled}
                aria-label="Quiet hours"
                disabled={quietBusy}
                onClick={() => void handleToggleQuietHours()}
                className={`relative inline-flex h-7 w-13 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors ${
                  quietEnabled ? "border-emerald-600 bg-emerald-600" : "border-[var(--border-strong)] bg-[var(--surface-muted)]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    quietEnabled ? "translate-x-7" : "translate-x-1"
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
            {quietEnabled ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">No reminders will fire during this window. They resume automatically afterward.</p>
            ) : null}
          </div>
          {due.length === 0 ? (
            <p className="py-2 text-xs text-[var(--text-muted)]">All quiet right now. No reminders due.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {due.map((reminder) => (
                <li key={reminder.id} className="card-muted p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/tasks/${reminder.task_id}`}
                      onClick={() => setOpen(false)}
                      className="text-xs font-semibold text-[var(--text)] hover:text-[var(--accent)]"
                    >
                      Open task #{reminder.task_id} →
                    </Link>
                    <span className="text-[11px] text-[var(--text-faint)]">
                      {new Date(reminder.remind_at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === reminder.id}
                      onClick={() => void handleAction(reminder.id, "snooze_later")}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      Snooze 15m
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reminder.id}
                      onClick={() => void handleAction(reminder.id, "im_busy")}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                    >
                      I&apos;m busy
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reminder.id}
                      onClick={() => void handleAction(reminder.id, "mark_complete")}
                      className="rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white"
                    >
                      Done
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ChatIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      <path d="M4 5h16v11H8l-4 4V5z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function AppNav() {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
  // Feedback-admin nav link; `is_admin` grants feedback viewing only.
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let active = true;
    me().then((u) => { if (active) setIsAdmin(Boolean(u.is_admin)); }).catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, []);
  const navLinks = isAdmin ? [...links, { href: "/feedback", label: "Feedback", Icon: ChatIcon }] : links;

  return (
    <>
      <header className="page-header">
        <div className="app-shell flex items-center justify-between py-3">
          <Link href="/dashboard" className="group flex items-center gap-2.5">
            <Image
              src={publicAsset("/logo.png")}
              alt="ADHD Life Organizer logo"
              width={36}
              height={36}
              priority
              className="h-9 w-9 rounded-xl object-cover transition-all duration-200 ring-1"
              style={{
                boxShadow: "0 0 12px var(--accent-glow)",
                borderColor: "color-mix(in oklab, var(--accent) 30%, transparent)",
              }}
            />
            <span className="text-[15px] font-semibold tracking-tight text-[var(--text)]">
              ADHD Life{" "}
              <span
                className="font-bold"
                style={{
                  background: "linear-gradient(135deg, var(--accent), var(--pink))",
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                Organizer
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <NotificationBell />

            <nav data-testid="desktop-nav" className="hidden items-center gap-1 md:flex">
              {navLinks.map(({ href, label, Icon }) => {
                const active = isActive(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`relative inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium transition-all duration-200 ${
                      active ? "text-[var(--accent-ink)]" : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                    style={
                      active
                        ? {
                            background: "linear-gradient(135deg, var(--accent-soft), color-mix(in oklab, var(--accent-soft) 60%, var(--purple-soft)))",
                            boxShadow: "0 0 12px var(--accent-glow)",
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      <nav
        data-testid="mobile-nav"
        className="fixed inset-x-0 bottom-0 z-30 border-t px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-lg md:hidden"
        style={{
          borderColor: "color-mix(in oklab, var(--border) 80%, transparent)",
          background: "color-mix(in oklab, var(--bg) 88%, transparent)",
        }}
      >
        <div className="mx-auto flex max-w-lg items-center justify-around">
          {navLinks.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                className={`relative flex min-w-0 flex-col items-center gap-1 rounded-2xl px-3 py-1.5 text-[11px] font-medium transition-all duration-200 ${
                  active ? "text-[var(--accent)]" : "text-[var(--text-faint)]"
                }`}
              >
                {active && (
                  <span
                    className="absolute -top-1 left-1/2 h-1 w-8 -translate-x-1/2 rounded-full"
                    style={{
                      background: "linear-gradient(90deg, var(--accent), var(--purple))",
                      boxShadow: "0 0 8px var(--accent-glow)",
                    }}
                  />
                )}
                <span
                  className={`rounded-xl p-1.5 transition-all duration-200 ${
                    active ? "bg-[var(--accent-soft)]" : "bg-transparent"
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

