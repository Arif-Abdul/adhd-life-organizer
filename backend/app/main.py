"""ADHD Life Organizer - FastAPI backend application."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.routes import ai, assistant, auth, calendar, feedback, notifications, tasks
from backend.app.core.config import settings

app = FastAPI(title="ADHD Life Organizer API", version="0.1.0")

allowed_origins = {settings.frontend_url.rstrip("/")}
if settings.environment != "production":
    allowed_origins.update({"http://localhost:3000", "http://127.0.0.1:3000"})
for origin in settings.cors_origins.split(","):
    o = origin.strip().rstrip("/")
    if o:
        allowed_origins.add(o)
allowed_origins.discard("")

app.add_middleware(
    CORSMiddleware,
    allow_origins=sorted(allowed_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api/v1")
app.include_router(calendar.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(tasks.router, prefix="/api/v1")
app.include_router(tasks.subtasks_router, prefix="/api/v1")
app.include_router(ai.router, prefix="/api/v1")
app.include_router(assistant.router, prefix="/api/v1")
app.include_router(feedback.router, prefix="/api/v1")


@app.get("/api/v1/health")
async def health_check():
    return {"status": "ok"}

