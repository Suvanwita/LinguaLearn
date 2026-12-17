from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class DependencyStatus(BaseModel):
    """Health status for an individual backend dependency."""

    database: Literal["ok", "error"]


class HealthResponse(BaseModel):
    """Service health-check payload."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    timestamp: datetime
    dependencies: DependencyStatus
