from fastapi import APIRouter, Depends

from app.adaptation import AdaptationService
from app.api.dependencies import get_adaptation_service
from app.schemas.adaptation import ExplainRequest, ExplainResponse

router = APIRouter(prefix="/explain", tags=["adaptation"])


@router.post(
    "",
    response_model=ExplainResponse,
    summary="Adapt and simplify educational content by difficulty level",
)
def explain_content(
    payload: ExplainRequest,
    service: AdaptationService = Depends(get_adaptation_service),
) -> ExplainResponse:
    return service.explain(payload)
