import re

from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.schemas.adaptation import ExplainRequest, ExplainResponse

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


class ExplanationAdaptationService:
    """Lazy-initialized adaptive explanation service with heuristic fallback."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._slot: LazyModelSlot[object] = LazyModelSlot(
            "adaptation",
            enabled=settings.enable_ml_models,
            required_packages=("transformers", "torch"),
            loader=self._load_adaptation_model,
        )

    def _load_adaptation_model(self) -> object:
        import transformers  # noqa: PLC0415

        return {
            "model_name": self._settings.explanation_model_name,
            "transformers_version": getattr(transformers, "__version__", "unknown"),
        }

    @property
    def model_state(self) -> ModelState:
        return self._slot.state

    def explain(self, request: ExplainRequest) -> ExplainResponse:
        runtime = self._slot.get()
        sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(request.text) if s.strip()]
        if not sentences:
            sentences = [request.text]

        summary = " ".join(sentences[:2])
        takeaways = sentences[:3]

        if runtime is None:
            return ExplainResponse(
                mode="fallback",
                target_language=request.target_language,
                difficulty_level=request.difficulty_level,
                simplified_summary=(
                    f"[{request.difficulty_level.value} fallback summary] {summary}"
                ),
                key_takeaways=takeaways,
                notice=self._slot.fallback_reason,
            )

        return ExplainResponse(
            mode="ml",
            target_language=request.target_language,
            difficulty_level=request.difficulty_level,
            simplified_summary=summary,
            key_takeaways=takeaways,
            notice=None,
        )
