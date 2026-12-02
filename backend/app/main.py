"""ADHD Life Organizer - FastAPI backend application."""

from fastapi import FastAPI

app = FastAPI(title="ADHD Life Organizer API", version="0.1.0")


@app.get("/api/v1/health")
async def health_check():
    return {"status": "ok"}
