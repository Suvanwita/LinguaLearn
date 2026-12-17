"""Translation module (IndicTrans2 engine, EduTerm pipeline, mock adapter, chunking, cache)."""

from app.translation.cache import TranslationCache
from app.translation.chunking import chunk_educational_text
from app.translation.indictrans import (
    FLORES_LANGUAGE_CODES,
    IndicTrans2Translator,
    IndicTransError,
    IndicTransInferenceError,
    IndicTransModelLoadError,
)
from app.translation.interface import TranslationService
from app.translation.mock_adapter import MockTranslationAdapter
from app.translation.service import IndicTrans2TranslationService
from app.translation.terminology_pipeline import (
    MaskedTextResult,
    PlaceholderMapping,
    PlaceholderRestorationError,
    RestorationResult,
    allocate_collision_free_prefix,
    build_annotated_vocabulary,
    mask_protected_terms,
    resolve_terminology_strategy,
    restore_and_validate_placeholders,
)

__all__ = [
    "FLORES_LANGUAGE_CODES",
    "IndicTrans2TranslationService",
    "IndicTrans2Translator",
    "IndicTransError",
    "IndicTransInferenceError",
    "IndicTransModelLoadError",
    "MaskedTextResult",
    "MockTranslationAdapter",
    "PlaceholderMapping",
    "PlaceholderRestorationError",
    "RestorationResult",
    "TranslationCache",
    "TranslationService",
    "allocate_collision_free_prefix",
    "build_annotated_vocabulary",
    "chunk_educational_text",
    "mask_protected_terms",
    "resolve_terminology_strategy",
    "restore_and_validate_placeholders",
]
