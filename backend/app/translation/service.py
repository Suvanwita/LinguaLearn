import logging
import time

from app.concepts.eduterm import EduTermService
from app.core.config import Settings
from app.core.exceptions import ServiceUnavailableError
from app.core.lazy_model import ModelState
from app.schemas.common import TargetLanguage
from app.schemas.terminology import ExtractedTerm, TermExtractRequest
from app.schemas.translation import (
    AnnotatedVocabularyItem,
    LanguageMode,
    TerminologyConsistencyReport,
    TerminologyStrategy,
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
from app.translation.terminology_pipeline import (
    MaskedTextResult,
    build_annotated_vocabulary,
    mask_protected_terms,
    resolve_terminology_strategy,
    restore_and_validate_placeholders,
)

logger = logging.getLogger(__name__)


class IndicTrans2TranslationService:
    """Orchestrates EduTerm terminology-preserving translation with IndicTrans2 and mock fallback."""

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

        # Steps 2 & 3: Identify technical terms and determine terminology strategy.
        extracted_terms: list[ExtractedTerm] = []
        detected_subject = request.subject
        aliases_by_term: dict[str, tuple[str, ...]] | None = None
        if self._terminology is not None:
            term_result = self._terminology.extract(
                TermExtractRequest(text=request.text, subject=request.subject)
            )
            extracted_terms = term_result.terms
            detected_subject = request.subject or term_result.detected_subject
            aliases_by_term = self._terminology.get_aliases_by_term()

        strategy = resolve_terminology_strategy(
            language_mode=language_mode,
            subject=detected_subject,
            settings=self._settings,
            override=request.terminology_strategy,
        )
        protected_terms = (
            [t.term for t in extracted_terms] if request.preserve_terms else []
        )

        # English-only mode needs no IndicTrans2 translation pass.
        if target_language == TargetLanguage.ENGLISH:
            chunks = chunk_educational_text(
                request.text,
                max_chunk_chars=self._settings.translation_max_chunk_chars,
            )
            segments = [TranslatedSegment(source_text=c) for c in chunks]
            dummy_masked = mask_protected_terms(
                request.text,
                extracted_terms if request.preserve_terms else [],
                target_language="en",
                strategy=TerminologyStrategy.PRESERVE_ENGLISH,
                aliases_by_term=aliases_by_term,
            )
            vocab = build_annotated_vocabulary(extracted_terms, dummy_masked)
            elapsed = round(time.perf_counter() - started, 4)
            return TranslateResponse(
                original_text=request.text,
                translated_text=request.text,
                source_language=request.source_language,
                target_language=target_language,
                processing_time=elapsed,
                language_mode=language_mode,
                subject=detected_subject,
                mode="mock" if not self._settings.enable_ml_models else "indictrans2",
                model_id=self._engine.model_id,
                model_loaded=self._engine.is_loaded,
                device=self._engine.device,
                cache_hit=False,
                chunks_processed=len(chunks),
                protected_terms=protected_terms,
                annotated_vocabulary=vocab,
                terminology_report=TerminologyConsistencyReport(
                    strategy_used=TerminologyStrategy.PRESERVE_ENGLISH,
                    expected_counts=dummy_masked.expected_counts,
                    actual_counts=dummy_masked.expected_counts,
                ),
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

        source_chunks = chunk_educational_text(
            request.text,
            max_chunk_chars=self._settings.translation_max_chunk_chars,
        )

        chunks_bn: list[str] = []
        chunks_hi: list[str] = []
        cache_hits: list[bool] = []
        reports: list[TerminologyConsistencyReport] = []
        annotated_vocab: list[AnnotatedVocabularyItem] = []
        mode_used = "indictrans2"
        notice: str | None = None

        active_terms = extracted_terms if request.preserve_terms else []

        def run_for_language(
            lang_code: str, use_mock: bool
        ) -> tuple[list[str], bool, MaskedTextResult, TerminologyConsistencyReport]:
            masked = mask_protected_terms(
                request.text,
                active_terms,
                target_language=lang_code,
                strategy=strategy,
                aliases_by_term=aliases_by_term,
            )
            translator = self._mock_adapter if use_mock else self._engine
            _, raw_translated_chunks, hit = translator.translate_text(
                masked.masked_text,
                source_language=request.source_language,
                target_language=lang_code,
            )
            joined_masked = "\n\n".join(raw_translated_chunks)
            restoration = restore_and_validate_placeholders(
                joined_masked, masked, strict=False
            )
            restored_chunks = [
                c.strip() for c in restoration.restored_text.split("\n\n") if c.strip()
            ]
            if not restored_chunks:
                restored_chunks = [restoration.restored_text]
            return restored_chunks, hit, masked, restoration.report

        if self._settings.enable_ml_models:
            try:
                if include_bn:
                    chunks_bn, hit_bn, masked_bn, rep_bn = run_for_language(
                        "bn", use_mock=False
                    )
                    cache_hits.append(hit_bn)
                    reports.append(rep_bn)
                    annotated_vocab = build_annotated_vocabulary(
                        extracted_terms, masked_bn
                    )
                if include_hi:
                    chunks_hi, hit_hi, masked_hi, rep_hi = run_for_language(
                        "hi", use_mock=False
                    )
                    cache_hits.append(hit_hi)
                    reports.append(rep_hi)
                    if not annotated_vocab:
                        annotated_vocab = build_annotated_vocabulary(
                            extracted_terms, masked_hi
                        )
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
            reports.clear()
            cache_hits.clear()
            annotated_vocab = []
            if include_bn:
                chunks_bn, hit_bn, masked_bn, rep_bn = run_for_language(
                    "bn", use_mock=True
                )
                cache_hits.append(hit_bn)
                reports.append(rep_bn)
                annotated_vocab = build_annotated_vocabulary(
                    extracted_terms, masked_bn
                )
            if include_hi:
                chunks_hi, hit_hi, masked_hi, rep_hi = run_for_language(
                    "hi", use_mock=True
                )
                cache_hits.append(hit_hi)
                reports.append(rep_hi)
                if not annotated_vocab:
                    annotated_vocab = build_annotated_vocabulary(
                        extracted_terms, masked_hi
                    )

        segments = _build_segments(
            source_chunks=source_chunks,
            chunks_bn=chunks_bn,
            chunks_hi=chunks_hi,
        )
        translated_text = _format_translated_output(segments, target_language)
        combined_report = _merge_reports(reports, strategy)
        if combined_report and combined_report.issues:
            issue_note = " ".join(combined_report.issues)
            notice = f"{notice} {issue_note}".strip() if notice else issue_note

        elapsed = round(time.perf_counter() - started, 4)

        return TranslateResponse(
            original_text=request.text,
            translated_text=translated_text,
            source_language=request.source_language,
            target_language=target_language,
            processing_time=elapsed,
            language_mode=language_mode,
            subject=detected_subject,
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
            annotated_vocabulary=annotated_vocab,
            terminology_report=combined_report,
            segments=segments,
            combined_output=translated_text,
            notice=notice,
        )


def _merge_reports(
    reports: list[TerminologyConsistencyReport],
    strategy: TerminologyStrategy,
) -> TerminologyConsistencyReport | None:
    if not reports:
        return None
    if len(reports) == 1:
        return reports[0]

    missing: list[str] = []
    leftover: list[str] = []
    issues: list[str] = []
    for rep in reports:
        missing.extend(rep.missing_placeholders)
        leftover.extend(rep.leftover_placeholders)
        issues.extend(rep.issues)

    return TerminologyConsistencyReport(
        strategy_used=strategy,
        all_placeholders_restored=all(r.all_placeholders_restored for r in reports),
        is_consistent=all(r.is_consistent for r in reports),
        missing_placeholders=list(dict.fromkeys(missing)),
        leftover_placeholders=list(dict.fromkeys(leftover)),
        expected_counts=reports[0].expected_counts,
        actual_counts=reports[0].actual_counts,
        issues=list(dict.fromkeys(issues)),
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
    max_len = max(len(source_chunks), len(chunks_bn), len(chunks_hi))
    for idx in range(max_len):
        segments.append(
            TranslatedSegment(
                source_text=source_chunks[idx] if idx < len(source_chunks) else "",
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
            parts = [seg.source_text] if seg.source_text else []
            if seg.bengali_text:
                parts.append(seg.bengali_text)
            if seg.hindi_text:
                parts.append(seg.hindi_text)
            lines.append(" | ".join(parts))
    return "\n\n".join(lines)
