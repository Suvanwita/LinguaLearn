"""Translation module (IndicTrans2 engine, mock adapter, chunking, and cache)."""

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

__all__ = [
    "FLORES_LANGUAGE_CODES",
    "IndicTrans2TranslationService",
    "IndicTrans2Translator",
    "IndicTransError",
    "IndicTransInferenceError",
    "IndicTransModelLoadError",
    "MockTranslationAdapter",
    "TranslationCache",
    "TranslationService",
    "chunk_educational_text",
]
