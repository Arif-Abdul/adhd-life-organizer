"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { featureNameForPath, sendFeedback } from "@/lib/feedback";

/**
 * Floating feedback button on every screen + modal.
 *
 * Free-text box ("What do you think?"). On submit, auto-logs context:
 * which feature/tab was in use, page, timestamp, browser/device. Usage
 * context note shown in the modal. Transport is swappable (lib/feedback.ts).
 */
export default function FeedbackButton() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [context, setContext] = useState<{ feature: string; page: string; timestamp: string; device: string } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const feature = useMemo(() => featureNameForPath(pathname), [pathname]);

  const snapshotContext = useCallback(() => {
    const currentPath = pathname || (typeof window !== "undefined" ? window.location.pathname : "/");
    const search = typeof window !== "undefined" ? window.location.search : "";
    const page = `${currentPath}${search}`;
    const timestamp = new Date().toISOString();
    const device =
      typeof navigator !== "undefined" && navigator.userAgent
        ? `${navigator.userAgent}${navigator.language ? ` · ${navigator.language}` : ""}`
        : "unknown";
    return { feature: featureNameForPath(currentPath), page, timestamp, device };
  }, [pathname]);

  function openModal() {
    setContext(snapshotContext());
    setStatus("idle");
    setError(null);
    setOpen(true);
  }

  const closeModal = useCallback(() => {
    setOpen(false);
    setStatus("idle");
    setError(null);
    // Return focus to the trigger for keyboard users.
    triggerRef.current?.focus();
  }, []);

  // Focus the textarea when opening; Esc closes.
  useEffect(() => {
    if (!open) return;
    textareaRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeModal();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, closeModal]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setStatus("sending");
    setError(null);
    try {
      const ctx = snapshotContext();
      await sendFeedback(text, { feature: ctx.feature, page: ctx.page });
      setStatus("sent");
      setText("");
      // Brief confirmation, then close.
      window.setTimeout(closeModal, 1200);
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not send feedback. Please try again.");
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openModal}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold shadow-[var(--shadow-float)] transition hover:scale-[1.02] md:bottom-4"
        style={{
          borderColor: "color-mix(in oklab, var(--accent) 35%, transparent)",
          background: "color-mix(in oklab, var(--surface) 88%, transparent)",
          backdropFilter: "blur(8px)",
          color: "var(--accent-ink)",
        }}
      >
        <span aria-hidden>💬</span>
        Feedback
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="presentation">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/30" onClick={closeModal} aria-hidden />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            className="card relative w-full max-w-md p-5 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="feedback-title" className="text-lg font-bold text-[var(--text)]">
                  Feedback
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">What do you think?</p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close feedback"
                className="btn-ghost h-8 w-8 p-0 text-sm"
              >
                ✕
              </button>
            </div>

            {status === "sent" ? (
              <p role="status" className="mt-4 rounded-xl bg-[var(--success-soft)] px-3 py-2.5 text-sm font-medium text-[var(--success)]">
                Thanks — your feedback was submitted.
              </p>
            ) : (
              <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text)]">
                  What do you think?
                  <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Tell us what's working, what's confusing, or what you'd change…"
                    className="input min-h-28"
                    required
                    maxLength={5000}
                  />
                </label>

                {/* Auto-logged context (transparency) */}
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
                  <p className="font-semibold text-[var(--text)]">Logged with your feedback:</p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    <li>Feature/tab: <span className="font-medium text-[var(--text)]">{context?.feature ?? feature}</span></li>
                    <li>Page: <span className="font-medium text-[var(--text)]">{context?.page ?? pathname}</span></li>
                    <li>Timestamp: <span className="font-medium text-[var(--text)]">{context?.timestamp ?? "set when you submit"}</span></li>
                    <li>Device: <span className="font-medium text-[var(--text)]">browser &amp; device info</span></li>
                  </ul>
                </div>

                {/* Reviewer caution: short note that usage context is logged */}
                <p className="text-xs text-[var(--text-faint)]">
                  Usage context is logged (current feature/tab, timestamp, browser/device). No task contents are sent. Feedback is
                  recorded securely via a Google Apps Script endpoint — the sheet itself is not public.
                </p>

                {status === "error" && error ? (
                  <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
                    {error}
                  </p>
                ) : null}

                <div className="flex items-center justify-end gap-2">
                  <button type="button" onClick={closeModal} className="btn-secondary h-9 px-4 text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={status === "sending" || !text.trim()} className="btn-primary h-9 px-4 text-xs">
                    {status === "sending" ? "Sending…" : "Send feedback"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
