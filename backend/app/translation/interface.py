from typing import Protocol

from app.core.lazy_model import ModelState
from app.schemas.translation import TranslateRequest, TranslateResponse


class TranslationService(Protocol):
    """Service interface for English -> Bengali / Hindi / bilingual translation."""

    @property
    def model_state(self) -> ModelState: ...

    def translate(self, request: TranslateRequest) -> TranslateResponse: ...
