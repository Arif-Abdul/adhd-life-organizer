# Architecture

## Overview

The ADHD Life Organizer is split into a Next.js frontend and a FastAPI backend with a
PostgreSQL database. The frontend is a browser client; it never holds database
credentials and never decides authorization. Every protected backend request resolves
the user from a signed access token and checks ownership before reading or writing data.

```
Browser (Next.js)
   │  fetch JSON + Bearer token
   ▼
FastAPI (/api/v1)
   ├── auth routes      → users, password_reset_tokens
   ├── task routes      → tasks, subtasks
   ├── AI routes        → provider-independent AI service
   └── SQLAlchemy       → PostgreSQL
```

## Authentication

- Registration hashes passwords with bcrypt.
- Login issues a short-lived HS256 JWT signed with `SECRET_KEY`.
- The token is returned in the response and also set as an httpOnly, SameSite=Lax
  cookie scoped to the auth routes.
- The web client currently stores the access token in `localStorage` and sends
  `Authorization: Bearer …` for API calls.
- The backend always resolves the current user from the token; frontend-supplied user
  IDs are ignored.
- Auth endpoints are rate-limited. AI parsing is rate-limited too.

> Deployment note: before a public release, move the session entirely to httpOnly
> cookies and add CSRF protection. See the development log's known issues.

## Data isolation

- `tasks` and `subtasks` carry a `user_id` foreign key.
- Every task read/write goes through `_get_owned_task`, which returns 404 when the
  record belongs to another user.
- Subtask updates/deletes verify `subtask.user_id` against the authenticated user.
- Tests cover cross-user access attempts.

## Frontend

- Next.js App Router, client components for interactive screens.
- `frontend/lib/api.ts` is the single typed API client. A 401 clears the token and
  redirects to `/login`.
- Routes: `/dashboard`, `/inbox`, `/tasks`, `/tasks/[id]`, `/ai`, `/settings`,
  `/login`, `/register`.
- Design goals: calm hierarchy, generous spacing, minimal clutter, mobile-friendly
  bottom navigation.

## AI integration

The AI layer is provider-independent:

```
backend/app/services/ai/
  schemas.py     validated structured output (tasks, actions, chat result)
  providers.py   OpenAI-compatible provider + development mock
  service.py     configuration, availability, provider factory
```

- One OpenAI-compatible transport covers OpenAI, Groq, Gemini's OpenAI endpoint, and
  Ollama. A `custom` provider can point `AI_BASE_URL` at any compatible server.
- Responses are parsed as JSON and validated with Pydantic. Invalid output triggers one
  safe retry, then a clean 502 error. Model output is never executed.
- Inbox structuring sends only the submitted text. No task list, conversation, or
  account data is included.
- Suggestions are returned to the client, where the user can edit or discard them.
  Nothing is saved until the user accepts.
- `AI_PROVIDER=mock` is a local rule-based development provider. It is refused outside
  development/test environments.
- With no provider configured, the app remains fully usable for manual task management
  and clearly reports that AI is unavailable.

## Assistant

Conversation history, recommendations, and action confirmation live in
`backend/app/api/routes/assistant.py` and `backend/app/services/assistant.py`.

- The prompt includes only a compact JSON view of the authenticated user's own
  tasks; no other user's data is ever loaded.
- The model may propose `create_task`, `update_task`, `complete_task`, and
  `create_subtask` actions. Proposed actions are validated with the same Pydantic
  normalizers as inbox parsing, then filtered against task ownership.
- Nothing is written during chat. `POST /ai/messages/{id}/apply` is the only path
  that writes, and it applies pending actions exactly once. Dismissing or
  re-applying returns `409`.
- Recommendations and the daily plan are deterministic ranking helpers; they work
  without an AI provider.
- Conversations and messages are user-scoped, cascade on user deletion, and return
  `404` on cross-user access.

## Error handling

- Validation errors return 422 with Pydantic details.
- Missing/unauthorized records return 404 to avoid leaking existence.
- Unconfigured AI or provider outages return 503; invalid provider output returns 502.
- The UI surfaces readable messages and keeps manual workflows available.
