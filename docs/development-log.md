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
