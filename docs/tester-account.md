# Shared tester access (Priority 4)

**If the app has a login, give testers a shared demo account so they can get
in without signing up.** Here's the caution applied correctly:

## Caution (from the review)

- **Name it `tester`, not "Admin".** (Reviewer suggested a generic Admin
  username/password; the correction is to name it `tester`.)
- **No admin privileges.** This app has **no role/admin system at all**
  (`backend/app/models/user.py` has no role/admin field; every route checks
  only "is this your own data"). A `tester` account is a normal user.
- **No real data.** Nothing is seeded into the account. Run it against a
  **disposable instance / separate database**, never production with real
  user data. `--reset` clears anything a tester added.
- **Credentials will be public.** Use a throwaway shared password; never a
  real secret; never commit it. Rotate with `--reset`.
- Keep feedback separate from user data (it goes to your own Google Sheet via
  a write-only Apps Script endpoint — see `docs/feedback/google-sheet.md`).

## Login

The app authenticates by **email + password** (`POST /api/v1/auth/login`,
`LoginRequest{email, password}`). Account name `tester` ⇒ email
`tester@example.com` (override with `--email`). Display name `tester`.
Login page: `/login`. (Open self-registration also exists at `/register`, but
a shared account means testers don't need to sign up.)

## Seed the account

`backend/scripts/seed_tester.py`, run from the repository root against the
same `DATABASE_URL` the backend uses:

```bash
# create (or leave as-is); generated strong password printed once if none given
python -m backend.scripts.seed_tester

# choose a shared password (public, throwaway)
TESTER_PASSWORD='some-shared-password' python -m backend.scripts.seed_tester
# or: python -m backend.scripts.seed_tester --password 'some-shared-password'

# reset shared credentials + wipe anything the tester added
python -m backend.scripts.seed_tester --reset --password 'new-shared-password'

# customize
python -m backend.scripts.seed_tester --email tester@example.com --display-name tester
```

- Password minimum length 8. If no password is given, a strong random one is
  generated and printed once (not stored in plaintext).
- **No admin privileges.** No role is granted. **No real data** is seeded;
  `--reset` removes tasks/preferences/conversations/calendar links owned by
  the tester account.
- Share only `tester@example.com` + the shared password + your disposable
  instance URL with testers. Rotate anytime with `--reset`.
