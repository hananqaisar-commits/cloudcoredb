"""Serve the Vite build and API from the same Render web service."""
from pathlib import Path

from fastapi.staticfiles import StaticFiles

from backend.main import app


@app.get("/healthz", include_in_schema=False)
def health():
    return {"status": "ok"}


# Register last so FastAPI handles the API and documentation first.
dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
