"""Create (or reset) a shared, no-privilege demo account for testers.

Reviewer ask (Priority 4): if the app has a login, provide a shared demo
account so testers can get in without signing up. Cautions applied here:

- Name it `tester`, NOT "Admin". This app has no role/admin system at all;
  the account is a normal user with no admin privileges.
- Holds no real data. Nothing is seeded into the account. Use a disposable
  instance / separate database. `--reset` clears anything a tester added.
- Credentials will be public. Never commit a real secret. Password comes
  from `TESTER_PASSWORD` / `--password`, or a strong random one is generated
  and printed once. Rotate/reset anytime with `--reset`.

Login is by email; the account name is `tester` and the email defaults to
`tester@example.com` (override with `--email` / `TESTER_EMAIL`).

Usage (from repository root):

    python -m backend.scripts.seed_tester                      # create or leave as-is
    python -m backend.scripts.seed_tester --reset              # reset password + wipe data
    TESTER_PASSWORD='some-shared-password' python -m backend.scripts.seed_tester
    python -m backend.scripts.seed_tester --email tester@example.com --display-name tester

Runs against the same DATABASE_URL the backend uses.
"""

from __future__ import annotations

import argparse
import secrets
import sys

from sqlalchemy import delete, select

from backend.app.core import security
from backend.app.db.session import SessionLocal
from backend.app.models.calendar_connection import CalendarConnection
from backend.app.models.conversation import Conversation
from backend.app.models.message import Message
from backend.app.models.password_reset_token import PasswordResetToken
from backend.app.models.subtask import Subtask
from backend.app.models.task import Task
from backend.app.models.user import User
from backend.app.models.user_preferences import TaskReminder, UserPreferences

DEFAULT_EMAIL = "tester@example.com"
DISPLAY_NAME = "tester"


def _wipe_user_data(db, user_id: int) -> None:
    """Remove anything a tester added so the demo account holds no real data."""
    db.execute(delete(TaskReminder).where(TaskReminder.user_id == user_id))
    db.execute(delete(UserPreferences).where(UserPreferences.user_id == user_id))
    db.execute(delete(CalendarConnection).where(CalendarConnection.user_id == user_id))
    db.execute(delete(Message).where(Message.user_id == user_id))
    db.execute(delete(Conversation).where(Conversation.user_id == user_id))
    db.execute(delete(Subtask).where(Subtask.user_id == user_id))
    db.execute(delete(Task).where(Task.user_id == user_id))
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user_id))


def seed_tester(email: str, password: str | None, reset: bool, display_name: str = DISPLAY_NAME) -> tuple[str, str, bool]:
    """Return (email, password_or_placeholder, created)."""
    email = email.strip().lower()
    db = SessionLocal()
    try:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        created = user is None

        if password is None:
            password = secrets.token_urlsafe(12)
            generated = True
        else:
            generated = False

        if len(password) < 8:
            raise SystemExit("Password must be at least 8 characters.")

        if user is None:
            user = User(
                email=email,
                password_hash=security.hash_password(password),
                display_name=display_name,
                timezone="UTC",
            )
            db.add(user)
            db.flush()  # assign id
        elif reset or created:
            # Reset shared credentials + wipe anything added during testing.
            user.password_hash = security.hash_password(password)
            user.display_name = display_name
            _wipe_user_data(db, user.id)

        db.commit()
        return email, (password if (generated or reset or created) else "(unchanged)"), created
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Seed a shared no-privilege `tester` demo account.")
    parser.add_argument("--email", default=DEFAULT_EMAIL, help=f"Account email (default {DEFAULT_EMAIL}).")
    parser.add_argument("--display-name", default=DISPLAY_NAME, help="Display name (default `tester`).")
    parser.add_argument("--password", default=None, help="Shared password (or set TESTER_PASSWORD). Min 8 chars.")
    parser.add_argument("--reset", action="store_true", help="Reset password + wipe data owned by the tester account.")
    args = parser.parse_args(argv)

    import os

    password = args.password or os.environ.get("TESTER_PASSWORD") or None

    email, result_password, created = seed_tester(
        email=args.email,
        password=password,
        reset=args.reset,
        display_name=args.display_name,
    )

    action = "created" if created else ("reset" if args.reset else "already existed")
    print(f"tester account {action}: {email}")
    print("no admin privileges (this app has no role/admin system); no real data seeded.")
    if result_password == "(unchanged)":
        print("password: (unchanged; pass --reset to set a new shared password)")
    else:
        print(f"shared password: {result_password}")
        print("NOTE: credentials are meant to be public for a disposable tester instance; rotate with --reset.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
