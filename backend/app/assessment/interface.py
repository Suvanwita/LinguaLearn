from typing import Protocol

from app.core.lazy_model import ModelState
from app.schemas.assessment import (
    AssessmentGenerateRequest,
    AssessmentGenerateResponse,
)


class AssessmentService(Protocol):
    """Service interface for generating comprehension quizzes."""

    @property
    def model_state(self) -> ModelState: ...

    def generate(
        self, request: AssessmentGenerateRequest
    ) -> AssessmentGenerateResponse: ...
