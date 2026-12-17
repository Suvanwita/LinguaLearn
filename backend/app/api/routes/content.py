import logging

from fastapi import APIRouter

from app.schemas.content import ContentAnalyzeRequest, ContentAnalyzeResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/content", tags=["content"])

_PLANNED_PIPELINE_MODULES = {
    "translation": "pending (IndicTrans2)",
    "nlp": "pending (spaCy + Hugging Face Transformers)",
    "embeddings": "pending (Sentence Transformers + Scikit-learn)",
    "knowledge_graph": "pending (NetworkX)",
}


@router.post(
    "/analyze",
    response_model=ContentAnalyzeResponse,
    summary="Validate and preview educational content payload",
)
def analyze_content(payload: ContentAnalyzeRequest) -> ContentAnalyzeResponse:
    """Foundation endpoint validating extension payloads before AI modules are wired."""
    words = payload.text.split()
    preview = payload.text[:180] + ("..." if len(payload.text) > 180 else "")
    logger.info(
        "Received content payload: source_type=%s target_language=%s words=%d",
        payload.source_type.value,
        payload.target_language.value,
        len(words),
    )
    return ContentAnalyzeResponse(
        target_language=payload.target_language,
        source_type=payload.source_type,
        character_count=len(payload.text),
        word_count=len(words),
        preview_text=preview,
        message=(
            "Backend foundation received and validated your content. "
            "AI translation and knowledge-graph modules will be attached in the next milestone."
        ),
        pipeline_modules=_PLANNED_PIPELINE_MODULES,
    )
