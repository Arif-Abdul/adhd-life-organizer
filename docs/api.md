# API

Base path: `/api/v1`. JSON in, JSON out. Protected endpoints require
`Authorization: Bearer <access_token>` and return `401` without a valid token.

## Health

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness check |

## Auth

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create an account. Returns the user (`201`). |
| POST | `/auth/login` | Verify credentials. Returns user + access token; sets auth cookie. |
| POST | `/auth/logout` | Clear the auth cookie. |
| GET | `/auth/me` | Current user profile. |
| PATCH | `/auth/me` | Update `display_name` and/or `timezone` (IANA timezone validated). |
| DELETE | `/auth/me` | Permanently delete the user account and all owned data. |
| POST | `/auth/forgot-password` | Start a reset (no email delivery yet). |
| POST | `/auth/reset-password` | Consume a reset token and set a new password. |

## Tasks

| Method | Path | Description |
| --- | --- | --- |
| GET | `/tasks` | List the user's tasks. Filters: `status`, `category`, `priority`, `search`. |
| POST | `/tasks` | Create a task (`201`). |
| GET | `/tasks/{task_id}` | Read one task. |
| PATCH | `/tasks/{task_id}` | Update fields. |
| DELETE | `/tasks/{task_id}` | Delete task and subtasks. |
| POST | `/tasks/{task_id}/complete` | Mark complete and record `completed_at`. |

Task fields: `title`, `description`, `category`, `priority`, `status`, `due_at`,
`estimated_duration_minutes`, `scheduled_start`, `scheduled_end`, `source_text`.

Statuses: `Inbox`, `To do`, `In progress`, `Completed`, `Postponed`, `Archived`.
Categories: `Work`, `Personal`, `Education`, `Health`, `Household`, `Financial`,
`Other`. Priorities: `Low`, `Normal`, `High`, `Urgent`.

## Subtasks

| Method | Path | Description |
| --- | --- | --- |
| GET | `/tasks/{task_id}/subtasks` | List subtasks ordered by position. |
| POST | `/tasks/{task_id}/subtasks` | Create a subtask (`201`). |
| PATCH | `/subtasks/{subtask_id}` | Update title/description/position/status/estimate. |
| DELETE | `/subtasks/{subtask_id}` | Delete a subtask. |

## AI

| Method | Path | Description |
| --- | --- | --- |
| GET | `/ai/status` | Availability, provider, model, dev-mode flag, message. |
| POST | `/ai/parse-inbox` | Validate and structure raw text into task suggestions. Nothing is saved. |
| POST | `/ai/breakdown` | Suggest 2–6 small actionable subtasks for an owned task (`task_id`) or title. |

`POST /ai/parse-inbox` request:

```json
{ "text": "I have to finish the website and buy groceries before Thursday." }
```

Response:

```json
{
  "provider": "mock",
  "model": "rule-based-dev",
  "dev_mode": true,
  "tasks": [
    {
      "title": "Finish the website",
      "description": null,
      "category": "Work",
      "priority": "Normal",
      "due_at": "2026-12-03T17:00:00+05:30",
      "estimated_duration_minutes": null,
      "subtasks": [{ "title": "Decide what to include", "estimated_duration_minutes": null }],
      "needs_clarification": false,
      "clarification_question": null
    }
  ]
}
```

Errors: `503` when AI is unavailable, `502` when the provider returns unusable output,
`422` for empty/oversized text (max 4000 characters).

## Calendar

Optional Google Calendar integration. When `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
are set, users can connect their calendar; when they are empty, the app keeps working
without it.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/calendar/google/login` | Redirect to Google's OAuth consent screen (PKCE). |
| GET | `/calendar/google/callback` | Exchange the authorization code and redirect back to the frontend settings page. |
| GET | `/calendar/connections` | List the current user's calendar connections. |
| GET | `/calendar/connections/{id}` | Read one connection. |
| DELETE | `/calendar/connections/{id}` | Revoke tokens and delete the connection. |
| POST | `/calendar/connections/{id}/revoke` | Revoke tokens only. |
| GET | `/calendar/events` | Upcoming events (`start_date`, optional `end_date`). |
| POST | `/calendar/free-periods` | Free slots for `{ date, duration_minutes }`. |
| POST | `/calendar/suggest` | Scheduling suggestions for `{ event_title, estimated_duration_minutes }`. |

All calendar endpoints require authentication. Connections are stored per user and only
the owning user can read or change them.

## Assistant

All assistant routes require authentication and only see the current user's tasks.
The chat route stores conversation history but applies no changes; proposed actions
are applied only after an explicit confirmation call.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/ai/chat` | Send a message. Returns the conversation and both messages. |
| GET | `/ai/conversations` | List the user's conversations, most recent first. |
| GET | `/ai/conversations/{id}` | Conversation with ordered messages. |
| DELETE | `/ai/conversations/{id}` | Delete a conversation and its messages (`204`). |
| POST | `/ai/messages/{id}/apply` | Apply that assistant message's pending actions. |
| POST | `/ai/messages/{id}/dismiss` | Dismiss pending actions without changes. |
| GET | `/ai/recommend-next` | Deterministic next-action recommendation. |
| GET | `/ai/daily-plan` | Focus task, today's tasks, upcoming deadlines, note (user timezone-aware). |
| GET | `/ai/recovery-plan` | Overdue tasks, fixed commitments, flexible tasks, and one gentle next step. |
| GET | `/ai/summary` | Encouraging 7-day completion summary by category. |

`POST /ai/chat` request:

```json
{ "message": "add buy milk and call the dentist", "conversation_id": null }
```

Response (abridged):

```json
{
  "conversation": { "id": 1, "title": "add buy milk and call the dentist", "created_at": "…", "updated_at": "…" },
  "user_message": { "id": 1, "conversation_id": 1, "role": "user", "content": "add buy milk and call the dentist", "actions": null, "actions_status": null, "created_at": "…" },
  "assistant_message": {
    "id": 2,
    "conversation_id": 1,
    "role": "assistant",
    "content": "I can add 2 tasks. Review the suggestion and apply it if it looks right.",
    "actions": [{ "type": "create_task", "title": "Buy milk", "category": "Household", "priority": "Normal" }],
    "actions_status": "pending",
    "created_at": "…"
  }
}
```

Action types: `create_task`, `update_task`, `complete_task`, `create_subtask`.
Proposed actions are validated and filtered against task ownership before they are
stored. `apply` returns per-action results (`applied` or `skipped`); re-applying or
applying a dismissed message returns `409`. Chat is rate-limited and returns `503`
when no provider is configured, `502` on unusable provider output.

`/ai/recommend-next` and `/ai/daily-plan` are deterministic planning helpers and do
not require an AI provider.

## Notifications

Reminders are gentle and bounded: quiet hours are respected, snoozes are capped at
three, and a user can never see or modify another user's reminders. The backend
schedules reminders independently of AI generation.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/notifications/preferences` | Get the user's notification preferences (created with defaults on first read). |
| PATCH | `/notifications/preferences` | Update quiet hours, working hours, and push/email toggles. |
| GET | `/notifications/reminders` | List the user's task reminders, ordered by remind time. |
| POST | `/notifications/reminders` | Schedule a reminder for one of the user's tasks (`201`). |
| GET | `/notifications/reminders/due` | Return pending reminders due now (for polling by clients or workers). |
| PATCH | `/notifications/reminders/{id}` | Reschedule a reminder (quiet hours still respected). |
| POST | `/notifications/reminders/{id}/action` | Handle a notification action: `start_now`, `snooze_later`, `im_busy`, `reschedule`, `mark_complete`. |
| DELETE | `/notifications/reminders/{id}` | Delete a reminder (`204`). |

`POST /notifications/reminders` request:

```json
{ "task_id": 5, "remind_at": "2026-12-05T14:00:00+00:00", "notification_type": "task_due" }
```

Reminder statuses: `pending`, `sent`, `dismissed`, `snoozed`.
Notification types: `task_due`, `task_starting_soon`.
Reminder actions: `start_now` (opens the task), `snooze_later` (moves the fire time
forward, capped at three snoozes), `im_busy` (dismisses), `reschedule` (picks a new
time), `mark_complete` (marks the reminder sent and completes the linked task).

## Ownership rules

- The user ID always comes from the access token.
- Reading or changing another user's task/subtask returns `404`.
- AI parsing does not read or write user records; the client saves accepted suggestions
  through the normal task endpoints.
