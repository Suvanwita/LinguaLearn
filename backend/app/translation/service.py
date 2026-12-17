import re

from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.schemas.common import TargetLanguage
from app.schemas.translation import (
    TranslatedSegment,
    TranslateRequest,
    TranslateResponse,
)

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


class IndicTrans2TranslationService:
    """Lazy-initialized translation service with deterministic fallback."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._slot: LazyModelSlot[object] = LazyModelSlot(
            "translation",
            enabled=settings.enable_ml_models,
            required_packages=("torch", "transformers"),
            loader=self._load_indictrans2,
        )

    def _load_indictrans2(self) -> object:
        import transformers  # noqa: PLC0415

        return {
            "model_name": self._settings.translation_model_name,
            "transformers_version": getattr(transformers, "__version__", "unknown"),
        }

    @property
    def model_state(self) -> ModelState:
        return self._slot.state

    def translate(self, request: TranslateRequest) -> TranslateResponse:
        runtime = self._slot.get()
        sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(request.text) if s.strip()]
        if not sentences:
            sentences = [request.text]

        include_bn = request.target_language in (
            TargetLanguage.BENGALI,
            TargetLanguage.BILINGUAL,
        )
        include_hi = request.target_language in (
            TargetLanguage.HINDI,
            TargetLanguage.BILINGUAL,
        )

        if runtime is None:
            segments = [
                TranslatedSegment(
                    source_text=sentence,
                    bengali_text=f"[BN fallback] {sentence}" if include_bn else None,
                    hindi_text=f"[HI fallback] {sentence}" if include_hi else None,
                )
                for sentence in sentences
            ]
            combined = _format_combined_output(segments, request.target_language)
            return TranslateResponse(
                mode="fallback",
                target_language=request.target_language,
                segments=segments,
                combined_output=combined,
                notice=self._slot.fallback_reason,
            )

        # Placeholder hook once IndicTrans2 weights are loaded.
        segments = [
            TranslatedSegment(
                source_text=sentence,
                bengali_text=f"[BN model-ready] {sentence}" if include_bn else None,
                hindi_text=f"[HI model-ready] {sentence}" if include_hi else None,
            )
            for sentence in sentences
        ]
        return TranslateResponse(
            mode="ml",
            target_language=request.target_language,
            segments=segments,
            combined_output=_format_combined_output(segments, request.target_language),
            notice=None,
        )


def _format_combined_output(
    segments: list[TranslatedSegment], target_language: TargetLanguage
) -> str:
    lines: list[str] = []
    for seg in segments:
        if target_language == TargetLanguage.BENGALI and seg.bengali_text:
            lines.append(seg.bengali_text)
        elif target_language == TargetLanguage.HINDI and seg.hindi_text:
            lines.append(seg.hindi_text)
        else:
            parts = [seg.source_text]
            if seg.bengali_text:
                parts.append(seg.bengali_text)
            if seg.hindi_text:
                parts.append(seg.hindi_text)
            lines.append(" | ".join(parts))
    return "\n".join(lines)
