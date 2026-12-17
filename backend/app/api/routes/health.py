from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Depends, Response, status

from app.core.config import Settings, get_settings
from app.core.database import check_database_health
from app.schemas.health import DependencyStatus, HealthResponse

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


def evaluate_health(settings: Settings) -> HealthResponse:
    """Check core dependencies and construct a HealthResponse."""
    db_ok = False
    try:
        db_ok = check_database_health(settings.database_path)
    except Exception:
        logger.exception("SQLite health check failed.")

    overall_status = "ok" if db_ok else "degraded"
    return HealthResponse(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        timestamp=datetime.now(timezone.utc),
        dependencies=DependencyStatus(database="ok" if db_ok else "error"),
    )


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health check",
)
def health_check(
    response: Response,
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    """Return service and SQLite database health status."""
    health = evaluate_health(settings)
    if health.status != "ok":
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return health
