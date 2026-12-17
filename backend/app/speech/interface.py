from typing import Protocol

from app.core.lazy_model import ModelState
from app.schemas.speech import SpeechSynthesizeRequest, SpeechSynthesizeResponse


class SpeechService(Protocol):
    """Service interface for text-to-speech pronunciation synthesis."""

    @property
    def model_state(self) -> ModelState: ...

    def synthesize(
        self, request: SpeechSynthesizeRequest
    ) -> SpeechSynthesizeResponse: ...
