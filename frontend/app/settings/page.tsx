"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getAIStatus, logout, me } from "@/lib/api";
import { AIStatus, User } from "@/lib/api";
import AppNav from "@/components/AppNav";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ai, setAi] = useState<AIStatus | null>(null);
  const [loading, setLoading] = useState(true);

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

  async function onLogout() {
    try {
      await logout();
    } finally {
      router.push("/login");
    }
  }

  return (
    <div className="pb-24 md:pb-8">
      <AppNav />
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <span className="text-base font-semibold tracking-tight">Settings</span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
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
