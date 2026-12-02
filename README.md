# ADHD Life Organizer

AI-powered personal organizer for people who struggle with organizing responsibilities, prioritizing tasks, starting and finishing tasks, and managing time.

## Status

Development specification complete (v2.1). Scaffolding phase completed; development in progress.

## Tech stack

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Backend:** Python, FastAPI, Pydantic, SQLAlchemy, Alembic
- **Database:** PostgreSQL

## Getting started (milestone 1 baseline)

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Health check: `GET /api/v1/health`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env` and fill in values (database, secrets, AI, Google Calendar).

## Documentation

- Architecture: `docs/architecture.md`
- API: `docs/api.md`
- Database: `docs/database.md`
- Development log: `docs/development-log.md`
