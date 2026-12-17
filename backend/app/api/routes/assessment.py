from fastapi import APIRouter, Depends

from app.api.dependencies import get_assessment_service
from app.assessment import AssessmentService
from app.schemas.assessment import (
    AssessmentGenerateRequest,
    AssessmentGenerateResponse,
)

router = APIRouter(prefix="/assessment", tags=["assessment"])


@router.post(
    "/generate",
    response_model=AssessmentGenerateResponse,
    summary="Generate comprehension practice questions from study text",
)
def generate_assessment(
    payload: AssessmentGenerateRequest,
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentGenerateResponse:
    return service.generate(payload)
