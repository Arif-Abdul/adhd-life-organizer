import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-16">
      <div className="card w-full max-w-md p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">Page not found</h1>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          That page does not exist. Nothing was lost.
        </p>
        <Link href="/dashboard" className="btn-primary mt-6">
          Go to today
        </Link>
      </div>
    </div>
  );
}
