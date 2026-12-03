# Database

PostgreSQL, accessed through SQLAlchemy 2 and migrated with Alembic.

```bash
# from the repository root
python -m alembic -c backend/alembic.ini upgrade head
python -m alembic -c backend/alembic.ini current
```

## Tables

### `users`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| email | varchar | unique, lower-cased |
| password_hash | varchar | bcrypt hash |
| display_name | varchar | nullable |
| timezone | varchar | default `UTC` |
| created_at | timestamptz | |
| updated_at | timestamptz | nullable |

### `password_reset_tokens`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete |
| token_hash | varchar | hashed token |
| expires_at | timestamptz | |
| used_at | timestamptz | nullable |
| created_at | timestamptz | |

### `tasks`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete |
| title | varchar(512) | required |
| description | text | nullable |
| category | varchar(64) | default `Other` |
| priority | varchar(32) | default `Normal` |
| status | varchar(32) | default `To do` |
| due_at | timestamptz | nullable |
| estimated_duration_minutes | integer | nullable |
| scheduled_start / scheduled_end | timestamptz | nullable |
| completed_at | timestamptz | nullable |
| source_text | text | original capture, nullable |
| created_at | timestamptz | |
| updated_at | timestamptz | nullable |

### `subtasks`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete |
| parent_task_id | integer | FK → `tasks.id`, cascade delete |
| title | varchar(512) | required |
| description | text | nullable |
| position | integer | ordering within the task |
| status | varchar(32) | default `To do` |
| estimated_duration_minutes | integer | nullable |
| completed_at | timestamptz | nullable |
| created_at | timestamptz | |
| updated_at | timestamptz | nullable |

### `conversations`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete |
| title | varchar(200) | starts as `New conversation` |
| created_at | timestamptz | |
| updated_at | timestamptz | nullable |

### `messages`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| conversation_id | integer | FK → `conversations.id`, cascade delete |
| user_id | integer | FK → `users.id`, cascade delete |
| role | varchar(16) | `user` or `assistant` |
| content | text | message text |
| actions | json | proposed actions, nullable |
| actions_status | varchar(16) | `pending`, `applied`, `dismissed`, nullable |
| created_at | timestamptz | |
| applied_at | timestamptz | nullable |

### `calendar_connections`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete, indexed |
| provider | varchar(32) | default `google` |
| calendar_id | varchar(255) | default `primary` |
| account_email | varchar(320) | nullable |
| encrypted_access_token | text | encrypted OAuth access token |
| encrypted_refresh_token | text | nullable encrypted refresh token |
| token_expiry | timestamptz | nullable |
| granted_scope | text | nullable |
| connection_status | varchar(32) | default `connected` |
| created_at / updated_at | timestamptz | |

A user may hold one `google` connection (`uq_calendar_connections_user_provider`), and all
reads/writes are scoped by `user_id`.

### `user_preferences`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete, indexed, unique |
| quiet_hours_enabled | boolean | default `false` |
| quiet_hours_start / quiet_hours_end | time | nullable wall-clock window |
| preferred_working_hours_start / preferred_working_hours_end | time | nullable, informational only |
| reminder_default_intervals_minutes | text | JSON array of minutes, default `[15, 60, 1440]` |
| push_notifications_enabled | boolean | default `false` |
| email_notifications_enabled | boolean | default `false` |
| created_at / updated_at | timestamptz | |

One preferences row per user. Quiet hours are respected when scheduling reminders;
nothing fires during the quiet-hours window.

### `task_reminders`

| Column | Type | Notes |
| --- | --- | --- |
| id | integer | primary key |
| user_id | integer | FK → `users.id`, cascade delete, indexed |
| task_id | integer | FK → `tasks.id`, cascade delete, indexed |
| remind_at | timestamptz | when the reminder should fire (UTC) |
| status | varchar(32) | `pending`, `sent`, `dismissed`, `snoozed` |
| notification_type | varchar(32) | `task_due` or `task_starting_soon` |
| snooze_count | integer | default `0` |
| max_snoozes | integer | default `3`, bounds gentle follow-ups |
| created_at / updated_at | timestamptz | |

All reads/writes are scoped by `user_id`; a reminder can only touch its owning user's
tasks.

## Migrations

| Revision | Description |
| --- | --- |
| 0001 | Initial users table |
| 0002 | Password reset tokens |
| 0003 | Tasks and subtasks |
| 0004 | Conversations and messages |
| 0005 | Calendar connections |
| 0006 | User preferences and task reminders |

## Isolation

Task and subtask rows are scoped by `user_id`. API ownership checks run before every
read/write, and cascading foreign keys keep related rows consistent when a user or task
is deleted.

Conversations and messages also carry `user_id`. Every conversation read, chat, apply,
and dismiss path verifies ownership and returns `404` for another user's records.

Calendar connections, user preferences, and task reminders are all strictly scoped by
`user_id` with cascade delete on the user.
