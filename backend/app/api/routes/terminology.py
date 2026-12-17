from fastapi import APIRouter, Depends

from app.api.dependencies import get_terminology_service
from app.concepts import EduTermService
from app.schemas.terminology import TermExtractRequest, TermExtractResponse

router = APIRouter(prefix="/terms", tags=["terminology"])


@router.post(
    "/extract",
    response_model=TermExtractResponse,
    summary="Extract domain-specific technical terms using EduTerm",
)
def extract_terms(
    payload: TermExtractRequest,
    service: EduTermService = Depends(get_terminology_service),
) -> TermExtractResponse:
    return service.extract(payload)
