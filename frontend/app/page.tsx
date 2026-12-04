import Image from "next/image";
import Link from "next/link";
import { publicAsset } from "@/lib/site";

const pillars = [
  {
    title: "Capture in seconds",
    body: "Type a messy thought. We turn it into clear tasks, subtasks, and a realistic plan — without judgment.",
    icon: <path d="M4 6h16M4 12h10M4 18h7" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: "One next step",
    body: "No overwhelming backlog. The Today view shows only what matters now, so starting feels possible.",
    icon: <path d="M5 12l5 5L20 7" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    title: "Gentle reminders",
    body: "Quiet hours respected. Snooze without guilt. Reminders bend around your day instead of fighting it.",
    icon: <path d="M12 7v5l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" strokeLinecap="round" strokeLinejoin="round" />,
  },
];

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <Image src={publicAsset("/logo.png")} alt="ADHD Life Organizer logo" width={32} height={32} className="h-8 w-8 rounded-lg object-cover" />
          <span className="text-base font-semibold tracking-tight text-[var(--text)]">
            ADHD Life <span className="text-[var(--accent)]">Organizer</span>
          </span>
        </div>
        <nav className="flex items-center gap-2">
          <Link href="/login" className="btn-ghost px-4">
            Log in
          </Link>
          <Link href="/register" className="btn-primary h-10 px-4">
            Get started
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-12 sm:px-6 sm:py-20">
        <section className="mx-auto max-w-2xl text-center">
          <span className="pill gap-2 px-3 py-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            Calm by design · Private by default
          </span>
          <h1 className="mt-6 text-4xl font-semibold leading-tight tracking-tight text-balance text-[var(--text)] sm:text-5xl">
            A calmer place for your thoughts to land.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[var(--text-muted)]">
            An organizer built for how ADHD brains actually work. Capture the noise, find one next step,
            and move through your day without the overwhelm.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/register" className="btn-primary w-full px-6 sm:w-auto">
              Create your account
            </Link>
            <Link href="/login" className="btn-secondary w-full px-6 sm:w-auto">
              I already have an account
            </Link>
          </div>
          <p className="mt-4 text-xs text-[var(--text-faint)]">
            Works fully without AI. Bring your own provider whenever you&apos;re ready.
          </p>
        </section>

        <section className="mt-14 grid gap-4 sm:grid-cols-3">
          {pillars.map((pillar) => (
            <div key={pillar.title} className="card p-6 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-float)]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className="h-5 w-5" aria-hidden>
                  {pillar.icon}
                </svg>
              </span>
              <h2 className="mt-4 text-sm font-semibold tracking-tight text-[var(--text)]">{pillar.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">{pillar.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 pb-8 text-center text-xs text-[var(--text-faint)] sm:px-6">
        Your data stays yours. No ads, no noise, no shame.
      </footer>
    </div>
  );
}
