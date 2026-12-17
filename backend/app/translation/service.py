import logging
import time

from app.concepts.eduterm import EduTermService
from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError
from app.core.lazy_model import ModelState
from app.schemas.common import TargetLanguage
from app.schemas.translation import (
    LanguageMode,
    TranslatedSegment,
    TranslateRequest,
    TranslateResponse,
)
from app.translation.cache import TranslationCache
from app.translation.chunking import chunk_educational_text
from app.translation.indictrans import (
    IndicTrans2Translator,
    IndicTransInferenceError,
    IndicTransModelLoadError,
)
from app.translation.mock_adapter import MockTranslationAdapter

logger = logging.getLogger(__name__)


class IndicTrans2TranslationService:
    """Orchestrates IndicTrans2 translation with lazy loading, chunking, cache, and mock fallback."""

    def __init__(
        self,
        settings: Settings,
        *,
        engine: IndicTrans2Translator | None = None,
        mock_adapter: MockTranslationAdapter | None = None,
        terminology_service: EduTermService | None = None,
    ) -> None:
        self._settings = settings
        shared_cache = TranslationCache(settings.translation_cache_size)
        self._engine = engine or IndicTrans2Translator(settings, cache=shared_cache)
        self._mock_adapter = mock_adapter or MockTranslationAdapter(
            settings, cache=shared_cache
        )
        self._terminology = terminology_service
        self._attempted = False

    @property
    def model_state(self) -> ModelState:
        if self._engine.is_loaded:
            return "ready"
        if self._attempted:
            return "fallback"
        return "uninitialized"

    def translate(self, request: TranslateRequest) -> TranslateResponse:
        started = time.perf_counter()
        self._attempted = True

        target_language = _resolve_target_language(
            request.target_language, request.language_mode
        )
        language_mode = request.language_mode or _default_language_mode(
            target_language
        )

        protected_terms: list[str] = []
        if request.preserve_terms and self._terminology is not None:
            protected_terms = [
                t.term
                for t in self._terminology.get_protected_terms(
                    request.text, subject=request.subject
                )
            ]

        # English-only mode needs no IndicTrans2 translation pass.
        if target_language == TargetLanguage.ENGLISH:
            chunks = chunk_educational_text(
                request.text,
                max_chunk_chars=self._settings.translation_max_chunk_chars,
            )
            segments = [TranslatedSegment(source_text=c) for c in chunks]
            elapsed = round(time.perf_counter() - started, 4)
            return TranslateResponse(
                original_text=request.text,
                translated_text=request.text,
                source_language=request.source_language,
                target_language=target_language,
                processing_time=elapsed,
                language_mode=language_mode,
                subject=request.subject,
                mode="mock" if not self._settings.enable_ml_models else "indictrans2",
                model_id=self._engine.model_id,
                model_loaded=self._engine.is_loaded,
                device=self._engine.device,
                cache_hit=False,
                chunks_processed=len(chunks),
                protected_terms=protected_terms,
                segments=segments,
                combined_output=request.text,
                notice=None,
            )

        include_bn = target_language in (
            TargetLanguage.BENGALI,
            TargetLanguage.BILINGUAL,
        )
        include_hi = target_language in (
            TargetLanguage.HINDI,
            TargetLanguage.BILINGUAL,
        )

        chunks_bn: list[str] = []
        chunks_hi: list[str] = []
        source_chunks: list[str] = []
        cache_hits: list[bool] = []
        mode_used = "indictrans2"
        notice: str | None = None

        if self._settings.enable_ml_models:
            try:
                if include_bn:
                    source_chunks, chunks_bn, hit_bn = self._engine.translate_text(
                        request.text,
                        source_language=request.source_language,
                        target_language="bn",
                    )
                    cache_hits.append(hit_bn)
                if include_hi:
                    source_chunks, chunks_hi, hit_hi = self._engine.translate_text(
                        request.text,
                        source_language=request.source_language,
                        target_language="hi",
                    )
                    cache_hits.append(hit_hi)
            except (IndicTransModelLoadError, IndicTransInferenceError) as exc:
                if not self._settings.use_mock_translation:
                    raise ServiceUnavailableError(
                        str(exc),
                        details={"model_id": self._engine.model_id},
                    ) from exc

                logger.warning(
                    "IndicTrans2 unavailable (%s); falling back to MockTranslationAdapter.",
                    exc,
                )
                mode_used = "fallback"
                notice = str(exc)
        else:
            if not self._settings.use_mock_translation:
                raise ServiceUnavailableError(
                    "Translation model is disabled (ENABLE_ML_MODELS=false) and mock adapter is off."
                )
            mode_used = "mock"
            notice = (
                "Running lightweight mock translation adapter "
                "(set ENABLE_ML_MODELS=true with IndicTrans2 dependencies for neural inference)."
            )

        if mode_used in ("mock", "fallback"):
            if include_bn:
                source_chunks, chunks_bn, hit_bn = self._mock_adapter.translate_text(
                    request.text,
                    source_language=request.source_language,
                    target_language="bn",
                )
                cache_hits.append(hit_bn)
            if include_hi:
                source_chunks, chunks_hi, hit_hi = self._mock_adapter.translate_text(
                    request.text,
                    source_language=request.source_language,
                    target_language="hi",
                )
                cache_hits.append(hit_hi)

        segments = _build_segments(
            source_chunks=source_chunks,
            chunks_bn=chunks_bn,
            chunks_hi=chunks_hi,
        )
        translated_text = _format_translated_output(segments, target_language)
        elapsed = round(time.perf_counter() - started, 4)

        return TranslateResponse(
            original_text=request.text,
            translated_text=translated_text,
            source_language=request.source_language,
            target_language=target_language,
            processing_time=elapsed,
            language_mode=language_mode,
            subject=request.subject,
            mode=mode_used,  # type: ignore[arg-type]
            model_id=(
                self._engine.model_id
                if mode_used == "indictrans2"
                else self._mock_adapter.model_id
            ),
            model_loaded=self._engine.is_loaded,
            device=self._engine.device,
            cache_hit=bool(cache_hits) and all(cache_hits),
            chunks_processed=len(source_chunks),
            protected_terms=protected_terms,
            segments=segments,
            combined_output=translated_text,
            notice=notice,
        )


def _default_language_mode(target_language: TargetLanguage) -> LanguageMode:
    if target_language == TargetLanguage.BENGALI:
        return LanguageMode.BENGALI_ENGLISH
    if target_language == TargetLanguage.HINDI:
        return LanguageMode.HINDI_ENGLISH
    if target_language == TargetLanguage.ENGLISH:
        return LanguageMode.ENGLISH
    return LanguageMode.BENGALI_ENGLISH


def _resolve_target_language(
    requested: TargetLanguage | None, language_mode: LanguageMode | None
) -> TargetLanguage:
    if requested is not None:
        return requested
    if language_mode in (LanguageMode.PURE_BENGALI, LanguageMode.BENGALI_ENGLISH):
        return TargetLanguage.BENGALI
    if language_mode in (LanguageMode.PURE_HINDI, LanguageMode.HINDI_ENGLISH):
        return TargetLanguage.HINDI
    if language_mode == LanguageMode.ENGLISH:
        return TargetLanguage.ENGLISH
    return TargetLanguage.BILINGUAL


def _build_segments(
    *,
    source_chunks: list[str],
    chunks_bn: list[str],
    chunks_hi: list[str],
) -> list[TranslatedSegment]:
    segments: list[TranslatedSegment] = []
    for idx, src in enumerate(source_chunks):
        segments.append(
            TranslatedSegment(
                source_text=src,
                bengali_text=chunks_bn[idx] if idx < len(chunks_bn) else None,
                hindi_text=chunks_hi[idx] if idx < len(chunks_hi) else None,
            )
        )
    return segments


def _format_translated_output(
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
    return "\n\n".join(lines)
