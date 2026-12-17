import logging

from fastapi import APIRouter, Depends

from app.api.dependencies import get_concept_service, get_translation_service
from app.concepts import ConceptService
from app.schemas.content import ContentAnalyzeRequest, ContentAnalyzeResponse
from app.translation import TranslationService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/content", tags=["content"])


@router.post(
    "/analyze",
    response_model=ContentAnalyzeResponse,
    summary="Validate and preview educational content payload",
)
def analyze_content(
    payload: ContentAnalyzeRequest,
    translation_service: TranslationService = Depends(get_translation_service),
    concept_service: ConceptService = Depends(get_concept_service),
) -> ContentAnalyzeResponse:
    """Validate extension payloads and report live service availability."""
    words = payload.text.split()
    preview = payload.text[:180] + ("..." if len(payload.text) > 180 else "")
    logger.info(
        "Validated content payload",
        extra={
            "structured_data": {
                "source_type": payload.source_type.value,
                "target_language": payload.target_language.value,
                "word_count": len(words),
            }
        },
    )
    return ContentAnalyzeResponse(
        target_language=payload.target_language,
        source_type=payload.source_type,
        character_count=len(payload.text),
        word_count=len(words),
        preview_text=preview,
        message=(
            "Backend foundation received and validated your content. "
            "Modular translation, adaptation, concept, assessment, and speech services are wired with lazy fallback."
        ),
        pipeline_modules={
            "translation": f"{translation_service.model_state} (IndicTrans2)",
            "concepts": f"{concept_service.model_state} (spaCy + Sentence Transformers + NetworkX)",
            "adaptation": "lazy (Hugging Face Transformers)",
            "assessment": "lazy (Scikit-learn + Transformers)",
            "speech": "lazy (TTS / Web Speech fallback)",
        },
    )
