"""Create (or promote) a single feedback-admin.

Admin here means **feedback viewing only**: `is_admin` unlocks
`GET /api/v1/feedback`. It grants **no other** privilege — app data stays
per-user, and there's no other admin surface. Accounts are NOT "Admin"-named;
the email is just which user is admin.

Password: `--password`, `ADMIN_PASSWORD`, or a strong random one generated and
printed once. Nothing real-secret is committed. Run from repo root:

    python -m backend.scripts.seed_admin --email arifabdul331@gmail.com
    python -m backend.scripts.seed_admin --email you@example.com --password '...'
"""

from __future__ import annotations

import argparse
import os
import secrets
import sys

from sqlalchemy import select

from backend.app.core import security
from backend.app.db.session import SessionLocal
from backend.app.models.password_reset_token import PasswordResetToken  # noqa: F401 - register mapper
from backend.app.models.user import User


def seed_admin(email: str, password: str | None) -> tuple[str, str, bool]:
    email = email.strip().lower()
    db = SessionLocal()
    try:
        user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        created = user is None
        generated = False

        if created:
            if password is None:
                password = secrets.token_urlsafe(12)
                generated = True
            if len(password) < 8:
                raise SystemExit("Password must be at least 8 characters.")
            user = User(
                email=email,
                password_hash=security.hash_password(password),
                display_name=email.split("@", 1)[0],
                timezone="UTC",
                is_admin=True,
            )
            db.add(user)
        else:
            user.is_admin = True
            if password is not None:
                if len(password) < 8:
                    raise SystemExit("Password must be at least 8 characters.")
                user.password_hash = security.hash_password(password)
                generated = False

        db.commit()
        return email, (password if (created or generated) else "(unchanged)"), created
    finally:
        db.close()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create/promote a feedback-admin.")
    parser.add_argument("--email", required=True, help="Admin email.")
    parser.add_argument("--password", default=None, help="Optional password (or ADMIN_PASSWORD). Min 8.")
    args = parser.parse_args(argv)

    password = args.password or os.environ.get("ADMIN_PASSWORD") or None
    email, result_password, created = seed_admin(args.email, password)

    print(f"feedback-admin {'created' if created else 'promoted'}: {email}")
    print("is_admin=true -> can view feedback ONLY (GET /api/v1/feedback); no other privileges.")
    if result_password != "(unchanged)":
        print(f"password: {result_password}")
        print("NOTE: not a committed secret; change/rotate anytime.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
