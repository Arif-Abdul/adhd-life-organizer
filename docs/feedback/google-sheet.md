# Integrated feedback system (Priority 1)

Floating **Feedback** button on every screen → modal with a free-text
"What do you think?" box → auto-logged context → pluggable transport →
Google Sheet today, real database later.

## What ships in the app

- `frontend/components/FeedbackButton.tsx` — floating button + accessible modal
  (Esc to close, focus management, keyboard support; purple calming styling;
  rendered once in `frontend/app/layout.tsx`, so it appears on **every** screen,
  including Login/Register). Short note in the modal says usage context is logged.
- `frontend/lib/feedback.ts` — **swappable transport** (`FeedbackTransport`).
  The modal only calls `sendFeedback()`. Today it posts to Google Apps Script;
  later, implement `FeedbackTransport` for a database/API and swap
  `resolveFeedbackTransport()` (or pass `transport` in) — **no modal rewrite**.
- `docs/feedback/google-apps-script.gs` — Apps Script web app: accepts POST,
  appends a row.

## Auto-logged context (with every submission)

| Sheet column | Field(s) |
| --- | --- |
| **Timestamp** | ISO 8601 timestamp at submit (`timestamp`) |
| **Feature/Page** | which feature/tab was in use (`feature`, e.g. Today / Inbox / Tasks / Task detail / AI Assistant / Focus Mode / Recovery Mode / Settings) + page path (`page`) |
| **Feedback** | free text typed by the tester |
| **Device** | browser/device summary (`device`): user agent, platform, language, timezone, screen size |

Full page URL (`url`), `userAgent`, `language`, `timezone`, `screen` are also
sent to the endpoint (a swappable backend receives the complete `FeedbackSubmission`;
the Sheet keeps the four columns above). **No task contents or account data are sent.**

## Google Sheet setup (~30 minutes, per reviewer estimate)

1. **Create a sheet.** Google Drive → New → Google Sheets. Rename a tab
   `Feedback`. (Headers `Timestamp | Feature/Page | Feedback | Device` are
   written automatically on first POST if the tab is empty; you can also add
   them by hand.)
2. **Add the Apps Script web app.** Extensions → Apps Script. Delete the stub,
   paste `docs/feedback/google-apps-script.gs`, Save.
3. **Deploy as a web app.** Deploy → New deployment → type **Web app** →
   Execute as **Me** → Who has access **Anyone** → Deploy. Authorize when
   prompted. Copy the `…/exec` URL.
4. **Point the app at it.** Set `NEXT_PUBLIC_FEEDBACK_ENDPOINT` to that URL and
   rebuild/redeploy the frontend (it's a `NEXT_PUBLIC_*` var, inlined at build;
   note this app is a static export — `output: "export"`). Example:

   ```env
   NEXT_PUBLIC_FEEDBACK_ENDPOINT=https://script.google.com/macros/s/XXXX/exec
   ```

   Put it in `frontend/.env` (Next reads `.env*` from the frontend project
   root; see `frontend/.env.example`) or your CI env.

   Without it, the modal stays usable but submission fails loudly
   ("Feedback isn't connected yet…") — nothing is silently dropped.
5. **Verify.** Open the app, click Feedback, submit a test note, refresh the
   sheet. The row should appear with timestamp, feature/page, text, device.

### Request shape

`POST NEXT_PUBLIC_FEEDBACK_ENDPOINT` with `Content-Type: text/plain;charset=utf-8`
(a CORS "simple request", no preflight) and a JSON body:

```json
{
  "timestamp": "2026-12-05T18:00:00.000Z",
  "feature": "Tasks",
  "page": "/tasks?status=To+do",
  "feedback": "The due-date field is confusing.",
  "device": "Mozilla/5.0 … | platform=… | lang=en-US | tz=… | screen=1512x982",
  "url": "https://…/tasks?status=To+do",
  "userAgent": "…",
  "language": "en-US",
  "timezone": "America/New_York",
  "screen": "1512x982"
}
```

### CORS note

Apps Script web apps can be finicky about cross-origin **response reading**.
This app sends a simple `text/plain` request and does **not** read the response
body — `fetch` resolving means the request was delivered. The sheet is never
public; everything goes through the Apps Script endpoint. If a deployment
rejects cross-origin reads, the append still happens server-side.

## Privacy cautions (from the review)

- **Not a public sheet.** Submissions go through the Apps Script endpoint; the
  sheet is not shared. Endpoint is append-only.
- **Note in the modal** that usage context is logged (current feature/tab,
  timestamp, browser/device). No task contents.
- **Short note for testers** lives in the modal; keep it there.

## Keeping it swappable

**Built-in `DatabaseTransport`** (your own app DB) ships alongside this Google
Sheet transport — modal unchanged. `POST /api/v1/feedback` + `feedback` table;
select with `NEXT_PUBLIC_FEEDBACK_TRANSPORT=database`. See
`docs/feedback/database.md`. Feedback is **yours to read** (SQL) and, if you're
**feedback-admin** (`is_admin`), **in-app at `/feedback`**. No email/SMTP.

```ts
import { sendFeedback, type FeedbackTransport } from "@/lib/feedback";

// Or roll your own. Modal unchanged.
class MyTransport implements FeedbackTransport {
  readonly name = "mine";
  async send(submission) { await fetch("/my/feedback", { method: "POST", body: JSON.stringify(submission) }); }
}
```

Or set `NEXT_PUBLIC_FEEDBACK_ENDPOINT` to your own service that accepts the
same POST shape — no code change at all.

## Shared tester access (Priority 4, applied here)

Use a shared **`tester`** account (not "Admin"), **no admin privileges**, **no
real data**, throwaway password — credentials will be public. This app has no
role/admin system; a `tester` user is a normal account on a disposable
instance. Keep feedback separate from user data: it goes to your own Google
Sheet, not into any tester's account. Never commit real credentials.
