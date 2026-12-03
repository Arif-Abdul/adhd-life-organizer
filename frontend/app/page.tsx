import Link from "next/link";

const pillars = [
  {
    title: "Capture in seconds",
    body: "Type a messy thought. We turn it into clear tasks, subtasks, and a realistic plan — without judgment.",
    icon: (
      <path d="M4 6h16M4 12h10M4 18h7" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
  {
    title: "One next step",
    body: "No overwhelming backlog. The Today view shows only what matters now, so starting feels possible.",
    icon: (
      <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
  {
    title: "Gentle reminders",
    body: "Quiet hours respected. Snooze without guilt. Reminders bend around your day instead of fighting it.",
    icon: (
      <path d="M12 7v5l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />
    ),
  },
];

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-zinc-50 dark:bg-black">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <span className="text-base font-semibold tracking-tight">ADHD Life Organizer</span>
        <nav className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            Get started
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
        <section className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            Calm by design · Private by default
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-tight text-balance sm:text-5xl">
            A calmer place for your thoughts to land.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-zinc-600 dark:text-zinc-400">
            An organizer built for how ADHD brains actually work. Capture the noise, find one next step,
            and move through your day without the overwhelm.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/register"
              className="flex h-11 w-full items-center justify-center rounded-full bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-700 sm:w-auto dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              Create your account
            </Link>
            <Link
              href="/login"
              className="flex h-11 w-full items-center justify-center rounded-full border border-zinc-300 bg-white px-6 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 sm:w-auto dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
            >
              I already have an account
            </Link>
          </div>
          <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-500">
            Works fully without AI. Bring your own provider whenever you&apos;re ready.
          </p>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          {pillars.map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md dark:border-zinc-800 dark:bg-zinc-950"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5" aria-hidden>
                  {pillar.icon}
                </svg>
              </span>
              <h2 className="mt-4 text-sm font-semibold tracking-tight">{pillar.title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{pillar.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 pb-8 text-center text-xs text-zinc-500 sm:px-6 dark:text-zinc-500">
        Your data stays yours. No ads, no noise, no shame.
      </footer>
    </div>
  );
}
