# Deployment

This document describes a small production deployment of the ADHD Life Organizer:
a FastAPI backend, a Next.js frontend, and a PostgreSQL database. It is written for a
single Linux host (or container platform) behind HTTPS. Adjust paths, process
managers, and service names to match your environment.

## Architecture

```
Browser ──HTTPS──> reverse proxy ──> Next.js (port 3000)
                              └────> FastAPI (port 8000) ──> PostgreSQL
```

Run the frontend and backend as separate processes. Only the reverse proxy should be
reachable from the internet; the Next.js and FastAPI ports can stay bound to
`127.0.0.1` or a private network.

## Prerequisites

- Python 3.12+ with `pip`
- Node.js 20+ with `npm`
- PostgreSQL 16+
- A reverse proxy with TLS (Caddy, nginx, or a managed load balancer)

## 1. Environment variables

Create a production `.env` (never commit it). The backend reads `.env` and
`backend/.env` from the repository root.

```env
# Database
DATABASE_URL=postgresql+psycopg2://adhd_user:CHANGE_ME@127.0.0.1:5432/adhd

# Auth: generate with: python -c "import secrets; print(secrets.token_urlsafe(48))"
SECRET_KEY=CHANGE_ME_TO_A_LONG_RANDOM_VALUE

# Public URLs (exact origin of the frontend, no trailing slash)
FRONTEND_URL=https://app.example.com
BACKEND_URL=https://api.example.com

# AI: optional. Leave AI_PROVIDER empty to disable AI features.
AI_PROVIDER=
AI_API_KEY=
AI_MODEL=
AI_BASE_URL=
OLLAMA_BASE_URL=http://127.0.0.1:11434/v1
AI_TIMEOUT_SECONDS=120

# Google Calendar (optional). Create OAuth credentials in Google Cloud Console and
# add the authorized redirect URI: https://your-domain/api/v1/calendar/google/callback
GOOGLE_CLIENT_ID=CHANGE_ME
GOOGLE_CLIENT_SECRET=CHANGE_ME
GOOGLE_REDIRECT_URI=https://app.example.com/api/v1/calendar/google/callback

# Rate limiting (in-memory, per backend process)
RATE_LIMIT_MAX_REQUESTS=10
RATE_LIMIT_WINDOW_SECONDS=60

# Required: enables Secure cookies and strict CORS
ENVIRONMENT=production
```

Notes:

- `ENVIRONMENT=production` makes the backend refuse the development mock AI provider,
  marks the auth cookie `Secure`, and restricts CORS to `FRONTEND_URL`. Development
  origins (`localhost:3000`, `127.0.0.1:3000`) are only allowed outside production.
- `AI_PROVIDER=mock` is rejected in production. Configure a real provider or leave AI
  disabled; task management, the dashboard, and planning do not require AI.
- Set `NEXT_PUBLIC_API_URL` when building the frontend if the API is not served from
  `http://localhost:8000`:

  ```env
  NEXT_PUBLIC_API_URL=https://api.example.com
  ```

  Next.js inlines `NEXT_PUBLIC_*` values at build time, so rebuild after changing it.

## 2. Database

Create a dedicated role and database:

```sql
CREATE ROLE adhd_user LOGIN PASSWORD 'CHANGE_ME';
CREATE DATABASE adhd OWNER adhd_user;
```

Apply migrations before starting (or restarting) the backend:

```bash
python -m alembic -c backend/alembic.ini upgrade head
```

Run migrations as a separate deploy step so multiple backend workers never race to
upgrade the schema. To inspect the current revision:

```bash
python -m alembic -c backend/alembic.ini current
```

## 3. Backend

Install dependencies in a virtual environment:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
```

Run from the repository root so the `backend.app` package resolves:

```bash
python -m uvicorn backend.app.main:app \
  --host 127.0.0.1 \
  --port 8000 \
  --workers 4 \
  --proxy-headers \
  --forwarded-allow-ips="127.0.0.1"
```

Use a process supervisor (systemd, supervisord, Docker, or your platform's runner) to
keep it running. Each worker has its own in-memory rate-limit counters and
conversation state is stored in PostgreSQL, so multiple workers are safe.

Health check for your orchestrator or load balancer:

```
GET /api/v1/health  ->  {"status":"ok"}
```

## 4. Frontend

Install, build, and start the production server:

```bash
cd frontend
npm ci
NEXT_PUBLIC_API_URL=https://api.example.com npm run build
npm run start
```

`npm run start` runs `next start` on port 3000. Pass `-p` through npm if you need a
different port (`npm run start -- -p 3100`).

## 5. Reverse proxy and HTTPS

Terminate TLS at the proxy and forward to the two processes. Example nginx locations:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

With this layout the browser talks to one origin, so `NEXT_PUBLIC_API_URL` can be the
public origin and `FRONTEND_URL` must match it exactly. HTTPS is required in production
because the auth cookie is `Secure`.

A Caddy example that handles TLS automatically:

```
app.example.com {
    handle /api/* {
        reverse_proxy 127.0.0.1:8000
    }
    handle {
        reverse_proxy 127.0.0.1:3000
    }
}
```

## 6. Authentication and security notes

- The frontend stores the bearer token in `localStorage` (`adhp_access_token`) and
  sends it as `Authorization: Bearer …`. The backend also sets an httpOnly,
  `SameSite=Lax`, `Secure` cookie scoped to `/api/v1/auth`.
- Because cookies are not used for general API calls, CSRF risk is limited to the auth
  endpoints. If you later switch to cookie-only auth, add CSRF protection (for example
  a double-submit token) before exposing it publicly.
- Rate limiting is in-memory per backend process. For multi-instance deployments put a
  shared limiter (Redis or the proxy) in front of auth and write endpoints.
- The password-reset endpoint stores hashed tokens in the database but does not send
  email yet. Until email delivery is added, treat reset links as an operator-assisted
  flow and do not expose the development token echo (`ENVIRONMENT=development`) in
  production.
- Keep `SECRET_KEY` stable across restarts and secret. Rotating it invalidates all
  access tokens.
- Only submit text you are comfortable sending to the configured AI provider. See
  `docs/architecture.md` for what is sent.

## 7. Backups

Back up PostgreSQL regularly, for example nightly with `pg_dump`:

```bash
pg_dump --format=custom --file=/backups/adhd-$(date +%F).dump "$DATABASE_URL"
```

Store backups encrypted and off-host, test restores periodically, and keep enough
history to recover from accidental deletion. The application stores all user data
(tasks, subtasks, conversations, messages, reset tokens) in this database, so the
database backup is the complete user-data backup.

## 8. Updating

1. Pull the new code.
2. Install backend/frontend dependencies if they changed.
3. Run `python -m alembic -c backend/alembic.ini upgrade head`.
4. Rebuild the frontend (`npm ci && npm run build`).
5. Restart the backend and frontend processes.
6. Check `GET /api/v1/health` and sign in with a test account.

## 9. Verifying a release

Run the full local suite before deploying:

```bash
python -m pytest backend/tests -q
cd frontend
npm run test
npm run lint
npm run build
npx playwright install chromium   # first run only
npm run test:e2e
```

The Playwright suite starts its own backend (`AI_PROVIDER=mock`,
`RATE_LIMIT_MAX_REQUESTS=1000`) and uses `next start`, so run `npm run build` first
(`test:e2e` does this automatically). It exercises registration, login/logout, task
capture and completion, and mobile/desktop navigation.
