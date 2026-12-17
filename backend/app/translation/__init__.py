"""Translation module (IndicTrans2 interface and lazy fallback service)."""

from app.translation.interface import TranslationService
from app.translation.service import IndicTrans2TranslationService

__all__ = ["IndicTrans2TranslationService", "TranslationService"]
