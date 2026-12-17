from typing import Protocol

from app.core.lazy_model import ModelState
from app.schemas.adaptation import ExplainRequest, ExplainResponse


class AdaptationService(Protocol):
    """Service interface for adaptive simplification and explanation."""

    @property
    def model_state(self) -> ModelState: ...

    def explain(self, request: ExplainRequest) -> ExplainResponse: ...
