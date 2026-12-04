# Development Log

## Milestone 1 — Project Foundation (completed)

### Status
Current milestone: **1 — Project Foundation** ✅ Complete
Next recommended task: **Milestone 2 — Authentication and Privacy**.

### Implemented
- Repository bootstrapped with initial commit containing `plan.md`.
- Project structure scaffolded per plan (frontend, backend, docs, env config).
- Backend initialized: FastAPI app at `backend/app/main.py` with health check at
  `GET /api/v1/health`. Dependencies declared in `backend/requirements.txt`.
  Verified: server boots and health check returns `200 OK`.
- Frontend initialized: Next.js 16 + TypeScript + Tailwind CSS + ESLint via
  `create-next-app`. Production build passes (compiled successfully, TypeScript OK).
- Environment template created at `.env.example`.
- Database layer: SQLAlchemy engine/session at `backend/app/db/session.py`,
  settings at `backend/app/core/config.py`.
- Migrations: Alembic configured (`backend/alembic.ini`, `backend/migrations/`) with
  initial `users` migration (`0001_initial_users.py`).

### Tested
- Backend: FastAPI app starts via `uvicorn backend.app.main:app`; health check returns `200 OK`.
- Frontend: `npm run build` completes successfully.
- Database: PostgreSQL 18 (local via postgresql-binaries) started; `adhd` database
  created; `alembic upgrade head` applied `0001_initial_users`; confirmed tables
  `alembic_version` and `users` exist with expected columns.

### Known issues
- None blocking Milestone 1 completion.

### Remaining
- None for Milestone 1.

### Next recommended development step
**Milestone 2 — Authentication and Privacy**: registration, login, logout, protected
routes, session handling, user ownership checks, password hashing (Argon2id/bcrypt),
password reset, profile management, account deletion, rate limiting, CSRF where needed.

## Milestone 2 — Authentication and Privacy (in progress)

### Status
Current milestone: **2 — Authentication and Privacy** (started)
Next recommended task: finish auth endpoints verification against PostgreSQL, then
proceed to **Milestone 3 — Main UI**.

### Implemented
- User model (`backend/app/models/user.py`) and `Base` (`backend/app/db/base.py`).
- Password reset token model (`backend/app/models/password_reset_token.py`).
- Pydantic schemas (`backend/app/schemas/user.py`).
- Security: bcrypt password hashing + JWT access tokens (`backend/app/core/security.py`).
- Rate limiter (`backend/app/core/rate_limit.py`).
- Auth dependencies (`backend/app/api/deps.py`: `get_db`, `get_current_user`).
- Auth routes (`backend/app/api/routes/auth.py`):
  - POST `/api/v1/auth/register` (201)
  - POST `/api/v1/auth/login` (sets httpOnly `access_token` cookie)
  - POST `/api/v1/auth/logout`
  - GET `/api/v1/auth/me`
  - POST `/api/v1/auth/forgot-password` (dev mode returns reset token)
  - POST `/api/v1/auth/reset-password`
- Migration `0002_password_reset_tokens` for reset tokens.
- CORS middleware added (default: `http://localhost:3000`).

### Tested
- Backend: FastAPI app starts via `uvicorn backend.app.main:app`; health check returns `200 OK`.
- Frontend: `npm run build` completes successfully.
- Database: PostgreSQL 18 (local via postgresql-binaries) started; `adhd` database
  created; `alembic upgrade head` applied `0001_initial_users`; confirmed tables
  `alembic_version` and `users` exist with expected columns.
- Auth: `python -m pytest backend/tests` → **3 passed** (register/login/me/logout flow,
  wrong-password rejection, forgot/reset flow).

### Known issues
- Argon2-cffi was replaced with bcrypt after an environment-specific verification bug.
- Password reset tokens are in-memory-development only (no email delivery yet).

### Remaining for Milestone 2
- Password reset token persistence migration applied? (pending: `alembic upgrade head`
  against the running PostgreSQL instance to apply migration 0002).
- Cross-user data isolation tests.
- Profile management and account deletion endpoints.

### Next recommended development step
Apply pending database migration and proceed to **Milestone 3 — Main UI**.

## Milestone 3 — Main UI (completed)

### Status
Current milestone: **3 — Main UI** ✅ Completed
Next recommended task: **Milestone 4 — Task Management**.

### Implemented
- Frontend API client (`frontend/lib/api.ts`) for auth endpoints with token helpers.
- Shared navigation component (`frontend/components/AppNav.tsx`): desktop top nav +
  mobile bottom nav.
- Login screen (`frontend/app/login/page.tsx`): email/password, calls backend, stores
  token, redirects to `/dashboard`.
- Registration screen (`frontend/app/register/page.tsx`): email/password/display name,
  creates account then logs in, redirects to `/dashboard`.
- Today dashboard (`frontend/app/dashboard/page.tsx`): greeting, date, next-action card,
  quick capture, today's tasks empty state.
- Inbox (`frontend/app/inbox/page.tsx`): capture form + captured items list.
- Tasks list (`frontend/app/tasks/page.tsx`) + task detail (`frontend/app/tasks/[id]/page.tsx`).
- AI assistant screen (`frontend/app/ai/page.tsx`): chat shell with suggested prompts.
- Settings screen (`frontend/app/settings/page.tsx`): profile info, AI status, logout.

### Tested
- Backend: FastAPI app starts via `uvicorn backend.app.main:app`; health check returns `200 OK`.
- Frontend: `npm run build` completes successfully.
- Database: PostgreSQL 18 (local via postgresql-binaries) started; `adhd` database
  created; `alembic upgrade head` applied `0001_initial_users`; confirmed tables
  `alembic_version` and `users` exist with expected columns.
- Auth: `python -m pytest backend/tests` → **3 passed**.
- Frontend (Milestone 3): `npm run build` completes successfully with all new routes
  (`/login`, `/register`, `/dashboard`, `/inbox`, `/tasks`, `/tasks/[id]`, `/ai`,
  `/settings`).

### Known issues
- Task capture/list/detail and AI chat endpoints not yet wired to backend (planned for
  Milestones 4/6).
- Settings user fetch uses a raw `fetch` to `${API_BASE_URL}/api/v1/auth/me` (works, but
  could be refactored to use the shared me() helper.

### Remaining for Milestone 3
- Wire login/register screens fully (they use the shared API client ✓).

### Next recommended development step
**Milestone 4 — Task Management**: task CRUD endpoints, subtasks, inbox processing,
task status transitions, dashboard data from real tasks.

## Milestone 4 - Task Management (completed)

### Status
Current milestone: **4 - Task Management** — Completed
Next recommended task: **Milestone 5 - AI Integration**.

### Implemented
- Task model (`backend/app/models/task.py`) and subtask model
  (`backend/app/models/subtask.py`) with `ForeignKeyConstraint` declarations and
  cascade delete.
- Pydantic task/subtask schemas (`backend/app/schemas/task.py`).
- Task API (`backend/app/api/routes/tasks.py`):
  - `GET /api/v1/tasks` with status/category/priority/search filters.
  - `POST /api/v1/tasks` (201), `GET/PATCH/DELETE /api/v1/tasks/{id}`.
  - `POST /api/v1/tasks/{id}/complete` records the completion timestamp.
  - `GET/POST /api/v1/tasks/{id}/subtasks`.
  - `PATCH/DELETE /api/v1/subtasks/{id}` (separate `/subtasks` router).
  - Ownership enforced through `_get_owned_task` (404 for other users' records).
  - Write endpoints rate-limited.
- Migration `backend/migrations/versions/0003_tasks_subtasks.py` applied to PostgreSQL.
- Backend tests (`backend/tests/test_tasks.py`): CRUD flow, filters, subtask flow,
  completion, and cross-user isolation.
- Frontend wired to the real API:
  - `frontend/lib/api.ts`: typed task/subtask client, shared status/category/priority
    constants, 401 redirect handling.
  - `frontend/components/TaskCard.tsx`: calm task summary with complete toggle.
  - `/tasks`: live list, filters, search, create form, complete action.
  - `/tasks/[id]`: full edit form, status/priority/category/due/estimate, complete,
    delete, subtask add/toggle/reorder/delete, original capture display.
  - `/dashboard`: real next-action recommendation, today's tasks, progress, and quick
    capture that creates an Inbox item.
  - `/inbox`: real capture list, "move to tasks" processing, delete.
  - ESLint-size cleanup: removed accidental `E:\Code\adhp` stray directory.

### Tested
- Backend: `python -m pytest backend/tests -q` → **6 passed** (auth + tasks).
- API smoke test against real PostgreSQL (uvicorn on 127.0.0.1:8000): register, login,
  create task, add subtask, patch subtask, complete task, filter completed list, delete
  task — all succeeded.
- Frontend: `npm run build` completes successfully with all routes.

### Known issues
- Web sessions use a Bearer token in `localStorage`; the httpOnly cookie is scoped to
  `/api/v1/auth`. Revisit cookie-only auth + CSRF protection before public deployment.
- Inbox capture currently stores raw text as an Inbox task; AI parsing/structuring is
  Milestone 5.
- Subtask reordering is up/down only (sufficient for MVP; drag-and-drop later).

### Remaining for Milestone 4
- None.

### Next recommended development step
**Milestone 5 - AI Integration**: provider interface, configuration, inbox parsing,
task categorization/breakdown, structured-output validation, and AI error handling.

## Milestone 5 - AI Integration (completed)

### Status
Current milestone: **5 - AI Integration** — Completed
Next recommended task: **Milestone 6 - AI Assistant and Recommendations**.

### Implemented
- Provider-independent AI layer (`backend/app/services/ai/`):
  - `schemas.py`: validated task/subtask suggestions, category/priority alias
    normalization, duration limits, subtask/task caps, nullable deadlines.
  - `providers.py`: OpenAI-compatible transport (OpenAI, Groq, Gemini, Ollama,
    custom), one safe schema-repair retry, and a deterministic local mock provider.
  - `service.py`: provider status/factory, dev-only mock enforcement, timeouts,
    availability messages, and a single `AIService` entry point.
- Configuration (`backend/app/core/config.py`): `AI_PROVIDER`, `AI_API_KEY`,
  `AI_MODEL`, `AI_BASE_URL`, `OLLAMA_BASE_URL`, `AI_TIMEOUT_SECONDS`, plus URL and
  `.env` loading.
- AI routes (`backend/app/api/routes/ai.py`):
  - `GET /api/v1/ai/status` — availability, provider, model, dev-mode flag, message.
  - `POST /api/v1/ai/parse-inbox` — authenticated, rate-limited, validated
    suggestions; never saves automatically.
  - Errors: 503 unavailable, 502 invalid provider output, 422 empty/oversized input.
- Frontend:
  - Typed AI client functions and `AIStatus`/suggestion types.
  - Inbox review flow: "Structure with AI", editable suggestion cards (title,
    category, priority, due date, estimate, subtasks), per-item selection, discard,
    and "Save selected" which creates tasks + subtasks through normal endpoints.
  - Clear dev-mode banner and unavailable-state copy; manual capture always works.
  - Settings shows live AI status and explains what is sent to the provider.
  - `/ai` is an honest "assistant not connected yet" state instead of a fake reply.
- Documentation: README rewritten with current setup, AI configuration/privacy;
  added `docs/architecture.md`, `docs/api.md`, `docs/database.md`; refreshed
  `.env.example`; added `httpx` dependency.

### Tested
- Backend: `python -m pytest backend/tests -q` → **17 passed**.
  - AI status (unconfigured, hosted key missing, mock in production).
  - Mock parsing of the plan's example capture → 4 tasks, correct categories,
    deadline attached to the website task, breakdown subtasks.
  - Empty input rejected; schema alias normalization/caps/empty-title rejection.
  - Code-fence JSON extraction and one-retry repair path.
- Live API with `AI_PROVIDER=mock`: status reports dev mode; parse returns provider
  `mock`, 4 validated suggestions.
- Frontend: `npm run build` completes with all routes.

### Known issues
- Hosted provider calls have not been exercised against a real API key in this
  environment; wiring is standard OpenAI-compatible chat completions with schema
  validation and retry.
- The dev mock is a heuristic parser. It is labelled as development mode and is
  refused in production.
- Chat/assistant tools and conversation history are intentionally not implemented yet.

### Remaining for Milestone 5
- None.

### Next recommended development step
**Milestone 6 - AI Assistant and Recommendations**: conversation history, authorized
task tools, daily planning, next-action recommendations, and confirmation before
consequential changes.

## Milestone 6 - AI Assistant and Recommendations (completed)

### Status
Current milestone: **6 - AI Assistant and Recommendations** — Completed
Next recommended task: **Milestone 7 - Testing and MVP Release**.

### Implemented
- Data model and migration `0004_conversations_messages.py`:
  - `conversations` (user-scoped, title, timestamps).
  - `messages` (role, content, proposed `actions`, `actions_status`,
    `applied_at`), both cascading from the user and conversation.
- Assistant schemas (`backend/app/services/ai/schemas.py`):
  - `CreateTaskAction`, `UpdateTaskAction`, `CompleteTaskAction`,
    `CreateSubtaskAction`, and `AIChatResult`.
  - Action payloads reuse the same category/priority/due-date normalizers as
    inbox parsing; actions are capped and always require confirmation.
- Providers (`backend/app/services/ai/providers.py`):
  - `chat()` on the provider interface.
  - OpenAI-compatible chat with the same JSON extraction, validation, and one
    repair retry as inbox parsing.
  - Deterministic dev mock for recommendations, task creation, completion, and
    breakdown, all built from the authenticated user's task list only.
- Assistant services:
  - `backend/app/services/assistant.py` serializes only the user's tasks,
    sanitizes proposed actions against ownership, applies confirmed actions,
    computes the next-action recommendation, and builds the daily plan.
  - `backend/app/services/ai/service.py` exposes `AIService.chat`.
- Routes (`backend/app/api/routes/assistant.py`):
  - `GET /ai/conversations`, `GET /ai/conversations/{id}`,
    `DELETE /ai/conversations/{id}`.
  - `POST /ai/chat` — stores history, proposes actions, writes nothing else.
  - `POST /ai/messages/{id}/apply` and `/dismiss` — explicit confirmation;
    applying twice returns `409`.
  - `GET /ai/recommend-next` and `GET /ai/daily-plan` — deterministic, no
    provider required.
  - Cross-user conversation and message access returns `404`.
- Frontend:
  - `/ai` is now a working assistant: conversation history, new conversation,
    suggested prompts, dev-mode banner, unavailable state, and proposed-action
    cards with Apply/Dismiss.
  - Dashboard uses the daily plan for the next step, its reason, today's tasks,
    and upcoming deadlines; completion refreshes the plan.
  - Typed assistant client functions in `frontend/lib/api.ts`.
- Tests (`backend/tests/test_assistant.py`, `backend/tests/conftest.py`):
  - Confirmation gate, apply-once semantics, dismiss, completion, ownership
    isolation, history, auth requirement, unconfigured AI, daily plan, and action
    sanitization. Shared fixture clears the in-memory rate limiter between tests.
- Docs: API, architecture, and database references updated for conversations,
  messages, assistant endpoints, and migration `0004`.

### Tested
- `python -m pytest backend/tests -q` → **27 passed**.
- Live API with `AI_PROVIDER=mock`: chat proposed 3 tasks, apply created exactly
  3 tasks, next-action recommendation and daily plan returned the expected focus
  task.
- `npm run build` completes; `/ai` and updated dashboard compile.

### Known issues
- Hosted assistant calls have not been exercised against a real API key here.
- The dev assistant is heuristic; it is labelled as development mode and refused
  outside development/test environments.
- Only one next-action heuristic is used (priority, due date, creation time);
  there is no learned personalization yet.

### Next recommended development step
**Milestone 7 - Testing and MVP Release**: frontend tests, responsive layout
checks, error-handling review, and clean-environment setup/deployment
instructions.

## Milestone 7 - Testing and MVP Release (completed)

### Status
Current milestone: **7 - Testing and MVP Release** — Completed
Next recommended task: **Milestone 8 - Google Calendar**.

### Implemented
- Frontend test tooling:
  - `vitest`, `@vitejs/plugin-react`, `jsdom`, Testing Library, and Playwright.
  - `frontend/vitest.config.mts` + `frontend/tests/setup.ts` (jsdom, `@` alias,
    automatic cleanup, `localStorage` reset).
  - `npm run test`, `npm run test:watch`, and `npm run test:e2e` scripts.
- Frontend unit tests (`frontend/tests/`):
  - API client: token storage, bearer header, query serialization, `ApiError`, 401
    session clearing/redirect, and no session clearing on a failed login.
  - `TaskCard`: rendering, due/duration formatting, completion callback, completed
    and no-handler states.
- Playwright end-to-end tests (`frontend/playwright.config.ts`,
  `frontend/e2e/responsive.spec.ts`):
  - Mobile (Pixel 5) and desktop (Chrome) projects.
  - Registration, login, wrong-password rejection, logout, inbox capture → process →
    complete, dashboard counts, and responsive navigation with no horizontal overflow.
  - The config starts its own backend with `AI_PROVIDER=mock` and
    `RATE_LIMIT_MAX_REQUESTS=1000`, and uses `next start`.
- Backend validation/error tests (`backend/tests/test_errors.py`):
  - Short password/invalid email, duplicate registration, wrong password.
  - Missing/malformed tokens on protected routes.
  - Task title length, duration minimum, category/priority/status enum validation on
    create and update; unknown task/subtask 404s; malformed JSON 422.
  - Empty/oversized inbox text and empty chat message; AI unavailable 503 with no
    writes; provider failure 502 with no conversation persisted.
  - Task/subtask schemas now use `Literal` types for category, priority, and status
    instead of accepting arbitrary strings.
- Error handling UI: `frontend/app/error.tsx` (retry + go to today, digest reference)
  and `frontend/app/not-found.tsx`, both with reassuring copy.
- Configuration/deployment readiness:
  - CORS origins come from `FRONTEND_URL`; localhost origins are only added outside
    `ENVIRONMENT=production`.
  - Rate-limit max/window are configurable via
    `RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_WINDOW_SECONDS`.
  - New `docs/deployment.md`: production env vars, PostgreSQL setup/migrations,
    backend/frontend processes, reverse proxy/HTTPS, security limitations, backups,
    updates, and release verification.
- README updated with the test commands, project layout, deployment link, and current
  status.

### Tested
- `python -m pytest backend/tests -q` → **40 passed**.
- `npm run test` in `frontend` → **12 passed** (2 files).
- `npx playwright test` → **6 passed** (3 flows × mobile/desktop).
- `npm run lint` passes (data-loading effects use a documented rule override for the
  MVP).
- `npm run build` completes; all routes plus the new error pages compile.

### Known issues
- Hosted AI providers still have not been exercised against a real API key in this
  environment.
- The bearer token lives in `localStorage`; the httpOnly auth cookie is scoped to
  `/api/v1/auth`. Cookie-only auth + CSRF protection should be revisited before a
  public multi-tenant launch (documented in `docs/deployment.md`).
- Rate limiting is in-memory per backend process; use a shared limiter for
  multi-instance deployments.
- Password-reset email delivery is not implemented; reset tokens are operator-assisted
  until an email provider is added.

### Remaining for Milestone 7
- None. The MVP meets the plan's mandatory test criteria (authentication, privacy/
  isolation, task management, AI validation/failure handling, dashboard, and
  responsive layout).

### Next recommended development step
**Milestone 8 - Google Calendar**: OAuth, calendar connection, reading events, free
period discovery, and scheduling suggestions (event creation/sync later, with explicit
approval). Google Calendar and notifications must remain optional for the MVP.
## Milestone 8 - Google Calendar (in progress)

### Status
Current milestone: **8 - Google Calendar** (in progress: backend wiring + scheduling UI)
Next recommended task: verify live Google OAuth with real credentials, then event creation/sync.

### Implemented
- Backend:
  - `CalendarConnection` model (`backend/app/models/calendar_connection.py`) and
    migration `0005_calendar_connections` (encrypted tokens, refresh token, expiry,
    granted scope, status, user/provider uniqueness).
  - Calendar service (`backend/app/services/calendar/service.py`):
    - PKCE OAuth authorization URL generation, token exchange, refresh, revoke,
      account email lookup.
    - `read_events`, `find_free_periods`, and `suggest_times` with mocked Google API
      calls in tests.
  - Calendar routes (`backend/app/api/routes/calendar.py`):
    - `GET /api/v1/calendar/google/login` (redirect), `GET /api/v1/calendar/google/callback`
      (code exchange, connection upsert, redirect to frontend settings).
    - `GET/DELETE /api/v1/calendar/connections[/{id}]`,
      `POST /api/v1/calendar/connections/{id}/revoke`.
    - `GET /api/v1/calendar/events`, `POST /api/v1/calendar/free-periods`,
      `POST /api/v1/calendar/suggest` (all user-scoped; 403 when not connected).
  - Token storage helpers (`backend/app/core/calendar_helpers.py`, `backend/app/core/crypto.py`)
    and user-scoped default connection lookup (`backend/app/core/db_helpers.py`).
- Frontend:
  - Settings: Google Calendar connection card (connect via Google OAuth redirect, status,
    account email, two-step disconnect), callback status banners, AI/profile/account sections.
  - Task detail: "Scheduling" card with "Find a good time" suggestions, per-suggestion
    "Schedule", clear schedule, and manual datetime-local scheduling fallback.
  - Typed calendar client functions in `frontend/lib/api.ts` and time helpers in
    `frontend/lib/time.ts`; unit tests for the calendar API client (`frontend/tests/calendarApi.test.ts`).
- Configuration: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`,
  Google token/URL settings, `CALENDAR_DAY_START_HOUR`/`CALENDAR_DAY_END_HOUR`.

### Tested
- `python -m pytest backend/tests/test_calendar.py -q` -> **13 passed**.
- `python -m pytest backend/tests -q` -> **53 passed** (full suite, including calendar).
- `npx vitest run` in `frontend` -> **16 passed** (TaskCard, API client, calendar API client).
- `npm run lint` and `npm run build` pass in `frontend`.

### Known issues
- Live Google OAuth/callback/token sync not verified (requires real `GOOGLE_CLIENT_ID` /
  `GOOGLE_CLIENT_SECRET` credentials).
- Calendar backend is scaffolding-grade: single default connection per user, simple
  hourly free-slot logic.

### Remaining for Milestone 8
- Live Google credential verification and event creation/sync (later phase, with approval).
- Two-way calendar synchronization and multi-connection support.
### Next recommended development step
**Milestone 10 - Voice and Advanced Features**.

## Milestone 10 - Voice, Focus Mode, Recovery Mode & UI Completion (completed)

### Status
Current milestone: **10 - Voice and Advanced Features** — Completed
Next recommended task: **Milestone 11 - Native Android** (later platform phase; backend `/api/v1` ready) or live Google OAuth/hosted AI verification with production credentials.

### Implemented
- Backend:
  - Fixed `POST /api/v1/auth/reset-password` null check when an unknown token is supplied (returns `400` instead of `500`).
  - Added `PATCH /api/v1/auth/me` (profile `display_name` and IANA `timezone` validation) and `DELETE /api/v1/auth/me` (complete owned-data cleanup and account deletion).
  - Updated `POST /api/v1/auth/register` to accept optional `timezone` (validated via `zoneinfo.ZoneInfo`).
  - Made `daily_plan` timezone-aware using the user's configured `timezone`.
  - Added `POST /api/v1/ai/breakdown` (`AIBreakdownResult`, provider-independent task step suggestions with ownership checks).
  - Added `GET /api/v1/ai/recovery-plan` and `GET /api/v1/ai/summary` for gentle behind-schedule reorganization and non-punitive 7-day completion summaries.
- Frontend UI & Features:
  - Unified all screens (`/`, `/login`, `/register`, `/dashboard`, `/inbox`, `/tasks`, `/tasks/[id]`, `/ai`, `/settings`, `/focus`, `/recovery`, `error.tsx`, `not-found.tsx`) with the calm lavender-violet design system in `globals.css`.
  - Fixed `AppNav`: removed fake hardcoded streak badge (which also conflicted with non-punitive design rules) and replaced broken notification fetch with live `getDueReminders()` polling, browser notification dispatch (when opted in), and inline reminder actions popover.
  - Cleaned up `TaskCard` by removing the duplicate right-side progress ring while preserving completion animation and urgency dot.
  - Enhanced `/dashboard` with interactive Next Step controls (Start focus, Complete, Postpone, Another step, View task, Ask AI), overdue Recovery prompt, optional today's calendar events, and 7-day encouraging summary.
  - Added Password Reset UI on `/login`, browser timezone detection on `/register`, and full Profile/Timezone editing, Working Hours, and two-step Account Deletion on `/settings`.
  - Added AI "Break into steps with AI" and inline subtask title editing on `/tasks/[id]`.
  - Added Focus Mode (`/focus`) with single-task view, next subtask stepper, optional 10/15/25 min focus + 5 min break timer, and zero-guilt pause/stop controls.
  - Added Recovery Mode (`/recovery`) for gentle overdue task triage (Move to today, Postpone, Focus now, Let go/archive).
  - Added optional Web Speech API voice dictation (`VoiceCaptureButton`) on `/inbox` and `/ai`, plus Read Aloud toggle on `/ai` (gracefully hidden when unsupported).

### Tested
- `python -m pytest backend/tests -q` -> **67 passed** (0 warnings).
- `npm run test` in `frontend` -> **23 passed** (4 test files).
- `npm run lint` and `npm run build` pass in `frontend` (all 14 routes).
- `npx playwright test` -> **10 passed** (5 flows across mobile + desktop against PostgreSQL 18, FastAPI, and `next start`).

## Milestone 9 - Notifications (completed)

### Status
Current milestone: **9 - Notifications** (completed)
Next recommended task: **Milestone 10 - Voice and Advanced Features**.

### Implemented
- Backend:
  - `UserPreferences` model and `TaskReminder` model (`backend/app/models/user_preferences.py`)
    and migration `0006_user_preferences_and_reminders` (quiet hours, preferred working
    hours, reminder intervals, push/email toggles; reminders with status, snooze count,
    max snoozes).
  - Notification service (`backend/app/services/notification_service.py`):
    - `get_or_create_preferences` / `update_preferences` / `preferences_to_read`.
    - `schedule_reminder` — schedules a reminder for an owned task, respecting quiet
      hours (fires are shifted out of the quiet-hours window).
    - `list_reminders`, `get_reminder_or_404`, `get_due_reminders` (for polling/workers).
    - `snooze_reminder` (bounded by max_snoozes), `dismiss_reminder`,
      `mark_reminder_complete` (also completes the linked task).
  - Notification routes (`backend/app/api/routes/notifications.py`):
    - `GET/PATCH /api/v1/notifications/preferences`.
    - `GET/POST /api/v1/notifications/reminders`, `GET /api/v1/notifications/reminders/due`.
    - `PATCH /api/v1/notifications/reminders/{id}`, `POST /api/v1/notifications/reminders/{id}/action`,
      `DELETE /api/v1/notifications/reminders/{id}`.
    - All endpoints are authenticated and strictly user-scoped (404 for another user's
      reminders).
- Frontend:
  - Settings: Notification preferences section (quiet hours toggle + start/end time,
    push notifications toggle), rendered after the Google Calendar section.
  - Task detail: Reminders section — set a reminder at a chosen time, per-reminder
    actions (Start now / Snooze 15 min / I'm busy / Done / Delete), pending/dismissed/
    sent status.
  - Typed notification client functions in `frontend/lib/api.ts` (getPreferences,
    updatePreferences, listReminders, createReminder, updateReminder, reminderAction,
    deleteReminder, getDueReminders) plus types.
  - Frontend tests: `frontend/tests/notificationsApi.test.ts` — 21 total unit tests.
- Docs: notifications API reference (`docs/api.md`), `user_preferences` and
  `task_reminders` tables + migration 0006 (`docs/database.md`), development log M9
  section, README status.

### Tested
- `python -m pytest backend/tests -q` -> **63 passed** (full suite, including notifications).
- `npx vitest run` in `frontend` -> **21 passed** (TaskCard, API client, calendar API client, notifications API client).
- `npm run lint` and `npm run build` pass in `frontend`.
- `npx playwright test` -> **6 passed** (mobile + desktop flows).

### Known issues
- Reminder delivery is polling-based (`GET /notifications/reminders/due`); a real push
  service / background worker and Firebase Cloud Messaging (for future Android) are
  documented as later-phase work.
- Browser push permission is requested on demand but not yet wired to fire reminders
  client-side.

### Remaining for Milestone 9
- None.

### Next recommended development step
**Milestone 10 - Voice and Advanced Features**.

## Milestone 10 - Voice, Focus Mode, Recovery Mode & UI Completion (completed)

### Status
Current milestone: **10 - Voice and Advanced Features** — Completed
Next recommended task: **Milestone 11 - Native Android** (later platform phase; backend `/api/v1` ready) or live Google OAuth/hosted AI verification with production credentials.

### Implemented
- Backend:
  - Fixed `POST /api/v1/auth/reset-password` null check when an unknown token is supplied (returns `400` instead of `500`).
  - Added `PATCH /api/v1/auth/me` (profile `display_name` and IANA `timezone` validation) and `DELETE /api/v1/auth/me` (complete owned-data cleanup and account deletion).
  - Updated `POST /api/v1/auth/register` to accept optional `timezone` (validated via `zoneinfo.ZoneInfo`).
  - Made `daily_plan` timezone-aware using the user's configured `timezone`.
  - Added `POST /api/v1/ai/breakdown` (`AIBreakdownResult`, provider-independent task step suggestions with ownership checks).
  - Added `GET /api/v1/ai/recovery-plan` and `GET /api/v1/ai/summary` for gentle behind-schedule reorganization and non-punitive 7-day completion summaries.
- Frontend UI & Features:
  - Unified all screens (`/`, `/login`, `/register`, `/dashboard`, `/inbox`, `/tasks`, `/tasks/[id]`, `/ai`, `/settings`, `/focus`, `/recovery`, `error.tsx`, `not-found.tsx`) with the calm lavender-violet design system in `globals.css`.
  - Fixed `AppNav`: removed fake hardcoded streak badge (which also conflicted with non-punitive design rules) and replaced broken notification fetch with live `getDueReminders()` polling, browser notification dispatch (when opted in), and inline reminder actions popover.
  - Cleaned up `TaskCard` by removing the duplicate right-side progress ring while preserving completion animation and urgency dot.
  - Enhanced `/dashboard` with interactive Next Step controls (Start focus, Complete, Postpone, Another step, View task, Ask AI), overdue Recovery prompt, optional today's calendar events, and 7-day encouraging summary.
  - Added Password Reset UI on `/login`, browser timezone detection on `/register`, and full Profile/Timezone editing, Working Hours, and two-step Account Deletion on `/settings`.
  - Added AI "Break into steps with AI" and inline subtask title editing on `/tasks/[id]`.
  - Added Focus Mode (`/focus`) with single-task view, next subtask stepper, optional 10/15/25 min focus + 5 min break timer, and zero-guilt pause/stop controls.
  - Added Recovery Mode (`/recovery`) for gentle overdue task triage (Move to today, Postpone, Focus now, Let go/archive).
  - Added optional Web Speech API voice dictation (`VoiceCaptureButton`) on `/inbox` and `/ai`, plus Read Aloud toggle on `/ai` (gracefully hidden when unsupported).

### Tested
- `python -m pytest backend/tests -q` -> **67 passed** (0 warnings).
- `npm run test` in `frontend` -> **23 passed** (4 test files).
- `npm run lint` and `npm run build` pass in `frontend` (all 14 routes).
- `npx playwright test` -> **10 passed** (5 flows across mobile + desktop against PostgreSQL 18, FastAPI, and `next start`).
