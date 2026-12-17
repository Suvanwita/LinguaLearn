from fastapi import APIRouter, Depends

from app.api.dependencies import get_concept_service
from app.concepts import ConceptService
from app.schemas.concepts import ConceptExtractRequest, ConceptExtractResponse

router = APIRouter(prefix="/concepts", tags=["concepts"])


@router.post(
    "/extract",
    response_model=ConceptExtractResponse,
    summary="Extract key educational concepts and build a concept graph",
)
def extract_concepts(
    payload: ConceptExtractRequest,
    service: ConceptService = Depends(get_concept_service),
) -> ConceptExtractResponse:
    return service.extract(payload)
