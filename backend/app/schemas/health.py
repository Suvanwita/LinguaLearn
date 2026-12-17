from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from app.core.lazy_model import ModelState


class DependencyStatus(BaseModel):
    """Health status for core infrastructure dependencies."""

    database: Literal["ok", "error"]
    data_dir: Literal["ok", "error"]


class ModelRegistryStatus(BaseModel):
    """Lazy-initialization status for optional AI/ML service modules."""

    translation: ModelState
    adaptation: ModelState
    concepts: ModelState
    assessment: ModelState
    speech: ModelState


class HealthResponse(BaseModel):
    """Liveness health-check payload."""

    status: Literal["ok"]
    service: str
    version: str
    environment: str
    timestamp: datetime


class ReadinessResponse(BaseModel):
    """Readiness probe payload reporting core infra and lazy ML module state."""

    status: Literal["ready", "not_ready"]
    service: str
    version: str
    environment: str
    timestamp: datetime
    dependencies: DependencyStatus
    models: ModelRegistryStatus
