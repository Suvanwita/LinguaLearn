from fastapi import APIRouter, Depends

from app.api.dependencies import get_translation_service
from app.schemas.translation import TranslateRequest, TranslateResponse
from app.translation import TranslationService

router = APIRouter(prefix="/translate", tags=["translation"])


@router.post(
    "",
    response_model=TranslateResponse,
    summary="Translate English educational text to Bengali, Hindi, or bilingual format",
)
def translate_content(
    payload: TranslateRequest,
    service: TranslationService = Depends(get_translation_service),
) -> TranslateResponse:
    return service.translate(payload)
