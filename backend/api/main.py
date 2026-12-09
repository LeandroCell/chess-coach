"""FastAPI application entry point.

Run locally from backend/: uv run uvicorn api.main:app --reload
"""

from typing import Literal

from fastapi import FastAPI
from pydantic import BaseModel

API_VERSION = "0.1.0"

app = FastAPI(title="Chess Coach API", version=API_VERSION)


class Health(BaseModel):
    status: Literal["ok"]
    version: str


@app.get("/api/health", tags=["meta"], operation_id="getHealth", summary="Health check")
def get_health() -> Health:
    return Health(status="ok", version=API_VERSION)
