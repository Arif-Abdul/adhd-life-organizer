# ADHD Life Organizer

A calm, privacy-minded life organizer for people with ADHD: capture messy thoughts,
turn them into realistic tasks, and always have one clear next step.

## Live deployment

- **App:** <https://arif-abdul.github.io/adhd-life-organizer/>
- **API:** <https://trade.tail4d22d4.ts.net> (health: `/api/v1/health`)

The frontend is a static Next.js export on GitHub Pages. The FastAPI backend runs
on an Oracle Cloud Free Tier VM behind a Tailscale Funnel HTTPS endpoint, with
SQLite stored in a Docker volume. Register a new account on the live app to try it.

See [`deploy/README-oracle.md`](deploy/README-oracle.md) for the deployment steps
(including the public-ports/Caddy variant).

## Status

- Milestone 1 — Foundation: complete
- Milestone 2 — Authentication: complete
- Milestone 3 — Main UI: complete
- Milestone 4 — Task Management: complete
- Milestone 5 — AI Integration: complete
- Milestone 6 — AI Assistant and Recommendations: complete
- Milestone 7 — Testing and MVP Release: complete
- Milestone 8 - Google Calendar: backend wiring and scheduling UI complete (live Google OAuth pending real credentials)
- Milestone 9 - Notifications: complete (quiet hours, preferences, reminders, gentle actions)
- Milestone 10 - Voice, Focus Mode, Recovery Mode & UI Completion: complete (Focus Mode `/focus`, Recovery Mode `/recovery`, Web Speech API voice input/read-aloud, AI task breakdown, profile/timezone/account deletion, unified calm UI across all screens)
- Future: Milestone 11 - Native Android client (Kotlin) using the same `/api/v1` backend

## Tech stack

- **Frontend:** Next.js 16 (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL 16+
- **AI:** provider-independent layer (OpenAI, Groq, Gemini, Ollama, or a local
  development mock)

## Prerequisites

- Python 3.12 or newer
- Node.js 20 or newer
- PostgreSQL 16 or newer

## Quick start

### 1. Database

Create a database (the examples below assume PostgreSQL on `127.0.0.1:5433`; change the
port to match your installation):

```bash
createdb -h 127.0.0.1 -p 5433 adhd
```

### 2. Environment

Copy `.env.example` to `.env` at the repository root and fill in the values you need:

```bash
cp .env.example .env
```

At minimum, set `DATABASE_URL` and a strong `SECRET_KEY`. AI and Google Calendar values
are optional; task management works without them.

### 3. Backend

Run from the **repository root** so the `backend.app` package resolves:

```bash
pip install -r backend/requirements.txt
python -m alembic -c backend/alembic.ini upgrade head
python -m uvicorn backend.app.main:app --reload --port 8000
```

- Health check: `GET /api/v1/health`
- Interactive API docs: `http://localhost:8000/docs`

### 4. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. Set `NEXT_PUBLIC_API_URL` if the backend is not on
`http://localhost:8000`.

## AI configuration

AI is optional. The app never invents an AI result: when no provider is configured,
structuring controls are hidden or clearly marked as unavailable.

| Variable | Purpose |
| --- | --- |
| `AI_PROVIDER` | `openai`, `groq`, `gemini`, `ollama`, `custom`, or `mock` |
| `AI_API_KEY` | API key for hosted providers (not needed for Ollama or mock) |
| `AI_MODEL` | Override the provider's default model |
| `AI_BASE_URL` | Base URL for a custom OpenAI-compatible provider |
| `OLLAMA_BASE_URL` | Ollama OpenAI-compatible base URL (default `http://127.0.0.1:11434/v1`) |
| `AI_TIMEOUT_SECONDS` | Request timeout in seconds (default 120, maximum 120) |

### Development mock mode

Set `AI_PROVIDER=mock` to exercise the full inbox-review and assistant flow without
sending data anywhere. Suggestions come from a local rule-based parser and the UI
labels them as development mode. The mock is refused outside
`ENVIRONMENT=development|test`.

### Assistant

The `/ai` screen keeps conversation history, shows the user's own tasks to the model,
and proposes task changes. Proposed changes are displayed as a review card and are
only written after the user presses **Apply**. Dismissing or re-applying is refused.
The dashboard's next step, today's tasks, and upcoming deadlines come from a
deterministic planner that also works with no AI provider configured.

### Privacy

Only the text you submit for structuring is sent to the configured provider. Tasks,
conversations, account details, and other user records are never included in the request.
The parsed result is validated before it is shown; nothing is saved until the user
reviews and accepts it. See `docs/architecture.md` for details.

### Local Ollama example

```bash
ollama pull llama3.1
```

```env
AI_PROVIDER=ollama
AI_MODEL=llama3.1
```

## Tests

Backend (from the repository root):

```bash
python -m pytest backend/tests -q
```

Frontend unit tests (Vitest + Testing Library) and production build:

```bash
cd frontend
npm run test
npm run lint
npm run build
```

End-to-end tests (Playwright, mobile + desktop). The config starts its own backend with
`AI_PROVIDER=mock` and uses the production Next.js server, so build first:

```bash
cd frontend
npx playwright install chromium   # first run only
npm run test:e2e
```

The e2e suite covers registration, login/logout, wrong-password rejection, inbox
capture and task completion, and responsive navigation at a mobile and a desktop
viewport. Backend tests cover authentication, validation/error handling, user-data
isolation, task/subtask CRUD, AI validation, and the assistant confirmation gate.

## Project layout

```
backend/
  app/
    api/routes/      auth, tasks, AI endpoints
    core/            config, security, rate limiting
    db/              SQLAlchemy base/session
    models/          user, task, subtask, password reset token, conversation, message
    schemas/         Pydantic request/response models
    services/ai/     provider interface, providers, validation, service layer
    services/assistant.py  assistant context, confirmed actions, planning
  migrations/        Alembic revisions
  tests/             backend tests
frontend/
  app/               Next.js routes (including error.tsx and not-found.tsx)
  components/        shared UI
  lib/api.ts         typed API client
  tests/             Vitest unit tests
  e2e/               Playwright responsive/flow tests
docs/                architecture, API, database, deployment, development log
```

## Documentation

- Architecture: `docs/architecture.md`
- API: `docs/api.md`
- Database: `docs/database.md`
- Deployment: `docs/deployment.md`
- Development log: `docs/development-log.md`
