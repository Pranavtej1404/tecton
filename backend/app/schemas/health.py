from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    environment: str
    version: str


class DatabaseHealthResponse(BaseModel):
    status: Literal["ok", "unavailable"]
    database: str
    detail: str | None = None

