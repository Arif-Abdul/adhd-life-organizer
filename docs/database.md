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

## Migrations

| Revision | Description |
| --- | --- |
| 0001 | Initial users table |
| 0002 | Password reset tokens |
| 0003 | Tasks and subtasks |
| 0004 | Conversations and messages |
| 0005 | Calendar connections |

## Isolation

Task and subtask rows are scoped by `user_id`. API ownership checks run before every
read/write, and cascading foreign keys keep related rows consistent when a user or task
is deleted.

Conversations and messages also carry `user_id`. Every conversation read, chat, apply,
and dismiss path verifies ownership and returns `404` for another user's records.
