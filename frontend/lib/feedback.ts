/**
 * Swappable feedback transport.
 *
 * The modal (components/FeedbackButton.tsx) only ever calls `sendFeedback()`.
 * It never knows where submissions go. Today the default transport posts to a
 * Google Apps Script web app that appends a row to a Google Sheet; later you
 * can implement `FeedbackTransport` for a real database (or your own API) and
 * pass it in / swap the factory — no changes to the modal required.
 *
 * Privacy notes:
 * - Only what the tester types plus lightweight usage context is sent:
 *   current feature/tab, page, timestamp, browser/device, language, timezone,
 *   screen size, page URL. No task contents, no account data.
 * - The Google Sheet is NOT public; submissions go through the Apps Script
 *   endpoint (see docs/feedback/google-sheet.md).
 */

import { API_BASE_URL, getToken } from "@/lib/api";

export interface FeedbackSubmission {
  /** ISO 8601 timestamp of when the tester submitted. */
  timestamp: string;
  /** Human-readable feature/tab the tester was using, e.g. "Tasks". */
  feature: string;
  /** Current page path + query, e.g. "/tasks?status=To+do". */
  page: string;
  /** Free-text feedback typed by the tester. */
  feedback: string;
  /** Browser/device summary string (user agent etc.). */
  device: string;
  /** Full current URL. */
  url: string;
  /** navigator.userAgent. */
  userAgent: string;
  /** Browser language, e.g. "en-US". */
  language: string;
  /** IANA timezone, e.g. "America/New_York". */
  timezone: string;
  /** Screen dimensions, e.g. "1512x982". */
  screen: string;
}

/** Pluggable backend for feedback. Implement `send` to point elsewhere. */
export interface FeedbackTransport {
  /** Short identifier for the transport, e.g. "google-apps-script" | "database". */
  readonly name: string;
  /** Deliver one submission. Reject on failure; the modal keeps the text. */
  send(submission: FeedbackSubmission): Promise<void>;
}

/** Columns created on the Google Sheet (matches docs + Apps Script). */
export const FEEDBACK_SHEET_COLUMNS = ["Timestamp", "Feature/Page", "Feedback", "Device"] as const;

/**
 * Posts each submission as JSON to a Google Apps Script web app, which
 * appends a row to a Google Sheet.
 *
 * Content-Type is `text/plain;charset=utf-8` so the request stays a CORS
 * "simple request" (no preflight). The Apps Script app parses the JSON body.
 * The response body is not read; a resolved `fetch` means the request was
 * delivered. See docs/feedback/google-sheet.md for the CORS note.
 */
export class GoogleAppsScriptTransport implements FeedbackTransport {
  readonly name = "google-apps-script";
  constructor(private readonly endpoint: string) {}

  async send(submission: FeedbackSubmission): Promise<void> {
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(submission),
    });
    if (!response.ok) {
      throw new Error(`Feedback endpoint returned ${response.status}`);
    }
  }
}

/**
 * Posts each submission to THIS app's own backend `POST /api/v1/feedback`,
 * which appends a row to its `feedback` table (see backend FastAPI route +
 * Alembic migration). The modal is unchanged; swap in this transport to keep
 * feedback in your own database instead of a Google Sheet.
 *
 * Sends `Content-Type: application/json`; attaches `Authorization: Bearer`
 * when the user is logged in (`getToken()`), otherwise anonymous. No task
 * contents. Backend can also email you a copy (SMTP + FEEDBACK_NOTIFY_EMAIL).
 */
export class DatabaseTransport implements FeedbackTransport {
  readonly name = "database";
  constructor(private readonly endpoint: string) {}

  async send(submission: FeedbackSubmission): Promise<void> {
    const token = getToken();
    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(submission),
    });
    if (!response.ok) {
      throw new Error(`Feedback endpoint returned ${response.status}`);
    }
  }
}

/** Used when no endpoint is configured; submissions fail loudly, never silently dropped. */
export class UnconfiguredTransport implements FeedbackTransport {
  readonly name = "unconfigured";
  async send(): Promise<void> {
    throw new Error("Feedback isn't connected yet. Set NEXT_PUBLIC_FEEDBACK_ENDPOINT to your Google Apps Script URL.");
  }
}

/**
 * Pick a transport. Selection via `NEXT_PUBLIC_FEEDBACK_TRANSPORT`:
 * - `"database"` → this app's backend `POST /api/v1/feedback` (DatabaseTransport;
 *   endpoint overridable, default `${API_BASE_URL}/api/v1/feedback`).
 * - `"google-apps-script"` → Google Sheet (endpoint required).
 * Default (unset): Google Apps Script when `NEXT_PUBLIC_FEEDBACK_ENDPOINT`
 * is set, otherwise an unconfigured transport that fails loudly.
 */
export function resolveFeedbackTransport(endpoint?: string): FeedbackTransport {
  const url = (endpoint ?? process.env.NEXT_PUBLIC_FEEDBACK_ENDPOINT ?? "").trim();
  const kind = (process.env.NEXT_PUBLIC_FEEDBACK_TRANSPORT ?? "").trim().toLowerCase();

  if (kind === "database") return new DatabaseTransport(url || `${API_BASE_URL}/api/v1/feedback`);
  if (kind === "google-apps-script") {
    if (url) return new GoogleAppsScriptTransport(url);
    return new UnconfiguredTransport();
  }
  if (url) return new GoogleAppsScriptTransport(url);
  return new UnconfiguredTransport();
}

/** Friendly feature names per top-level route; falls back to the raw path. */
const FEATURE_NAMES: Record<string, string> = {
  "/dashboard": "Today",
  "/inbox": "Inbox",
  "/tasks": "Tasks",
  "/ai": "AI Assistant",
  "/focus": "Focus Mode",
  "/recovery": "Recovery Mode",
  "/settings": "Settings",
  "/login": "Login",
  "/register": "Register",
};

/** Which feature/tab the tester was using, from the current route. */
export function featureNameForPath(pathname: string): string {
  if (pathname.startsWith("/tasks/")) return "Task detail";
  return FEATURE_NAMES[pathname] ?? pathname;
}

/** Best-effort device/browser summary. Never throws outside a browser. */
export function detectDevice(): { device: string; userAgent: string; language: string; timezone: string; screen: string } {
  if (typeof navigator === "undefined" || typeof window === "undefined") {
    return { device: "unknown", userAgent: "unknown", language: "unknown", timezone: "unknown", screen: "unknown" };
  }
  const userAgent = navigator.userAgent || "unknown";
  let timezone = "unknown";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown";
  } catch {
    // keep "unknown"
  }
  const screen = typeof window.screen !== "undefined" ? `${window.screen.width}x${window.screen.height}` : "unknown";
  const language = navigator.language || "unknown";
  const platform = (navigator as Navigator & { platform?: string }).platform || "unknown";
  const device = `${userAgent} | platform=${platform} | lang=${language} | tz=${timezone} | screen=${screen}`;
  return { device, userAgent, language, timezone, screen };
}

/** Assemble a submission. `now`/`page` injectable for tests. */
export function buildFeedbackSubmission(
  feedback: string,
  options: { feature?: string; page?: string; url?: string; now?: Date } = {},
): FeedbackSubmission {
  const page = options.page ?? (typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "unknown");
  const url = options.url ?? (typeof window !== "undefined" ? window.location.href : "unknown");
  const feature = options.feature ?? featureNameForPath(typeof window !== "undefined" ? window.location.pathname : page);
  const d = detectDevice();
  return {
    timestamp: (options.now ?? new Date()).toISOString(),
    feature,
    page,
    feedback: feedback.trim(),
    device: d.device,
    url,
    userAgent: d.userAgent,
    language: d.language,
    timezone: d.timezone,
    screen: d.screen,
  };
}

/**
 * Send feedback through the active transport.
 * The modal is the only caller; swap `transport` (or the factory) later.
 */
export async function sendFeedback(
  feedback: string,
  options: { feature?: string; page?: string; transport?: FeedbackTransport } = {},
): Promise<FeedbackSubmission> {
  const trimmed = feedback.trim();
  if (!trimmed) throw new Error("Feedback can't be empty.");
  const submission = buildFeedbackSubmission(trimmed, options);
  const transport = options.transport ?? resolveFeedbackTransport();
  await transport.send(submission);
  return submission;
}


