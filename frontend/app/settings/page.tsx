"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE_URL, logout } from "@/lib/api";
import { User } from "@/lib/api";
import AppNav from "@/components/AppNav";

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const u = await fetch(`${API_BASE_URL}/api/v1/auth/me`).then((r) => r.json());
        if (!cancelled) setUser(u);
      } catch {
        // ignore; user state stays null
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
          <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">AI provider status will appear here once configured.</p>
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
