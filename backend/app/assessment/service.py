import re

from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.schemas.assessment import (
    AssessmentGenerateRequest,
    AssessmentGenerateResponse,
    QuizQuestion,
)

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


class AssessmentGeneratorService:
    """Lazy-initialized assessment service with deterministic fallback questions."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._slot: LazyModelSlot[object] = LazyModelSlot(
            "assessment",
            enabled=settings.enable_ml_models,
            required_packages=("transformers", "sklearn"),
            loader=self._load_assessment_models,
        )

    def _load_assessment_models(self) -> object:
        import transformers  # noqa: PLC0415

        return {
            "model_name": self._settings.explanation_model_name,
            "transformers_version": getattr(transformers, "__version__", "unknown"),
        }

    @property
    def model_state(self) -> ModelState:
        return self._slot.state

    def generate(
        self, request: AssessmentGenerateRequest
    ) -> AssessmentGenerateResponse:
        runtime = self._slot.get()
        sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(request.text) if s.strip()]
        if not sentences:
            sentences = [request.text]

        questions: list[QuizQuestion] = []
        for idx in range(min(request.num_questions, len(sentences))):
            snippet = sentences[idx][:120]
            questions.append(
                QuizQuestion(
                    id=f"q{idx + 1}",
                    prompt=f"Which statement best matches this passage excerpt? \"{snippet}\"",
                    options=[
                        snippet,
                        "This passage does not mention any scientific or conceptual process.",
                        "The excerpt argues the opposite of the stated definition.",
                        "None of the above.",
                    ],
                    correct_option_index=0,
                    explanation="Fallback comprehension check derived directly from the passage sentence.",
                )
            )

        mode = "fallback" if runtime is None else "ml"
        return AssessmentGenerateResponse(
            mode=mode,
            target_language=request.target_language,
            difficulty_level=request.difficulty_level,
            questions=questions,
            notice=self._slot.fallback_reason if runtime is None else None,
        )
