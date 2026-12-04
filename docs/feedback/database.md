# Feedback in your own database (DatabaseTransport)

Added on request. The modal is **unchanged**; it still only calls
`sendFeedback()`. `DatabaseTransport` posts to **this app's own backend**.

## Backend

- `POST /api/v1/feedback` → appends a row to the **`feedback`** table. `201`.
- Table `feedback` (`backend/app/models/feedback.py`, migration **`0008`**):
  `id`, `created_at`, `feature`, `page`, `feedback`, `device`, `url`,
  `user_agent`, `language`, `timezone`, `screen`, `client_timestamp`, `user_id`.
- **Anonymous** works (feedback button on every screen incl. Login). `user_id`
  is filled **only if a valid token is sent**, else NULL. No auth required to
  submit; nothing user-specific is read. Rate-limited. No task contents.
- **Run migration:** `python -m alembic -c backend/alembic.ini upgrade head`
  (from repo root; `script_location=%(here)s/migrations`). 

Request body = frontend `FeedbackSubmission`
(`frontend/lib/feedback.ts`): `feedback` (required), `feature`, `page`,
`device`, `url`, `userAgent`, `language`, `timezone`, `screen`, `timestamp`.
camelCase `userAgent` accepted (snake_case too).

## Frontend

`DatabaseTransport` (`frontend/lib/feedback.ts`), name `"database"`. Sends
`Content-Type: application/json`; adds `Authorization: Bearer <token>` if
`getToken()`. Default endpoint `${NEXT_PUBLIC_API_URL||http://localhost:8000}/api/v1/feedback`
(override with `NEXT_PUBLIC_FEEDBACK_ENDPOINT`).

Select it (no code change, modal untouched):

```env
# frontend/.env
NEXT_PUBLIC_FEEDBACK_TRANSPORT=database
# optional: NEXT_PUBLIC_API_URL=http://localhost:8000
```

…or swap explicitly: `sendFeedback(text, { transport: new DatabaseTransport(url) })`.
Rebuild for static export. **Set in this instance:** `frontend/.env` has
`NEXT_PUBLIC_FEEDBACK_TRANSPORT=database`. Google Sheet remains available:
`NEXT_PUBLIC_FEEDBACK_TRANSPORT=google-apps-script` + `NEXT_PUBLIC_FEEDBACK_ENDPOINT=…`
(see `docs/feedback/google-sheet.md`).

## Can YOU check the feedback? (no help needed)

**Yes. You own it; no one needs my help.** Two ways:

- **In-app (admin):** log in as a **feedback-admin** (`is_admin`, e.g.
  `arifabdul331@gmail.com` seeded via `backend/scripts/seed_admin.py`) and open
  **`/feedback`**, or call **`GET /api/v1/feedback`**. **Admin only** (`403`
  otherwise); `is_admin` grants **feedback viewing only**, no other privilege;
  nothing is exposed to non-admins; feedback isn't per-user.
- **Your own database** (no app needed):

```sql
SELECT id, created_at, feature, page, feedback, device, user_agent,
       language, timezone, screen, client_timestamp, user_id
FROM feedback
ORDER BY created_at DESC;
```

- **SQLite (this local app):** `sqlite3 adhd-local.db "SELECT * FROM feedback;"`
  or a DB browser. (`DATABASE_URL=sqlite:///./adhd-local.db`.)
- **PostgreSQL:** `psql "$DATABASE_URL" -c 'TABLE feedback;'`.
- **CSV export:** `SELECT … FROM feedback;` → export, or
  `sqlite3 -csv adhd-local.db 'SELECT * FROM feedback;'`.
- It's **separate from `tester` / user accounts** and from task data.

## No email / no SMTP

Email notification was **removed**. Feedback is read **in-app (admin)** or from
**your own database**; nothing is mailed. (Google Sheet variant is your
account; read it directly.)
