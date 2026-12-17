from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Depends, Response, status

from app.api.dependencies import ServiceContainer, get_service_container
from app.core.config import Settings, get_settings
from app.database import check_database_health
from app.schemas.health import (
    DependencyStatus,
    HealthResponse,
    ModelRegistryStatus,
    ReadinessResponse,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Liveness health check",
)
def liveness_check(
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    """Fast liveness probe confirming the API process is up."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/ready",
    response_model=ReadinessResponse,
    summary="Readiness check",
)
def readiness_check(
    response: Response,
    settings: Settings = Depends(get_settings),
    services: ServiceContainer = Depends(get_service_container),
) -> ReadinessResponse:
    """Verify SQLite/data directory readiness and report lazy ML model states."""
    db_ok = False
    try:
        db_ok = check_database_health(settings.database_path)
    except Exception:
        logger.exception("SQLite readiness check failed.")

    data_dir_ok = settings.data_dir.exists() and settings.data_dir.is_dir()
    ready = db_ok and data_dir_ok
    if not ready:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return ReadinessResponse(
        status="ready" if ready else "not_ready",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
        dependencies=DependencyStatus(
            database="ok" if db_ok else "error",
            data_dir="ok" if data_dir_ok else "error",
        ),
        models=ModelRegistryStatus(
            translation=services.translation.model_state,
            adaptation=services.adaptation.model_state,
            concepts=services.concepts.model_state,
            assessment=services.assessment.model_state,
            speech=services.speech.model_state,
        ),
    )
