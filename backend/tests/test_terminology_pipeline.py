from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.concepts.eduterm import EduTermService
from app.core.config import Settings
from app.main import create_app
from app.schemas.terminology import ExtractedTerm, TermExtractRequest
from app.schemas.translation import LanguageMode, TerminologyStrategy, TranslateRequest
from app.translation.service import IndicTrans2TranslationService
from app.translation.terminology_pipeline import (
    PlaceholderRestorationError,
    mask_protected_terms,
    resolve_terminology_strategy,
    restore_and_validate_placeholders,
)

_REPO_DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def _settings(tmp_path: Path, **overrides) -> Settings:
    return Settings(
        data_dir=_REPO_DATA_DIR,
        database_path=tmp_path / "test.db",
        **overrides,
    )


def _sample_terms() -> list[ExtractedTerm]:
    return [
        ExtractedTerm(
            term="Normalization",
            subject="computer_science",
            definition="Organizing tables to reduce redundancy.",
            bengali_term="নরমালাইজেশন",
            bengali_definition="রিলেশনাল ডেটাবেস সাজানোর প্রক্রিয়া।",
            hindi_term="नॉर्मलाइज़ेशन",
            hindi_definition="डेटाबेस व्यवस्थित करने की प्रक्रिया।",
            context="Normalization reduces redundancy in a relational database.",
            frequency=1,
            confidence=0.92,
            matched_via="glossary",
        ),
        ExtractedTerm(
            term="Redundancy",
            subject="computer_science",
            definition="Unnecessary duplication of data.",
            bengali_term="রিডানড্যান্সি (পুনরাবৃত্তি)",
            bengali_definition="তথ্যের অপ্রয়োজনীয় পুনরাবৃত্তি।",
            hindi_term="रिडंडेंसी (दोहराव)",
            hindi_definition="डेटा का अनावश्यक दोहराव।",
            context="Normalization reduces redundancy in a relational database.",
            frequency=1,
            confidence=0.85,
            matched_via="glossary",
        ),
        ExtractedTerm(
            term="Relational database",
            subject="computer_science",
            definition="Database organized into related tables.",
            bengali_term="রিলেশনাল ডেটাবেস",
            bengali_definition="টেবিলভিত্তিক ডেটাবেস ব্যবস্থা।",
            hindi_term="रिलेशनल डेटाबेस",
            hindi_definition="तालिका आधारित डेटाबेस प्रणाली।",
            context="Normalization reduces redundancy in a relational database.",
            frequency=1,
            confidence=0.95,
            matched_via="glossary",
        ),
    ]


def test_placeholder_collision_avoids_literal_tokens_in_input() -> None:
    text = (
        "Token LLTERM0Z and LLTERM already exist here. "
        "Normalization reduces redundancy in a relational database."
    )
    masked = mask_protected_terms(
        text,
        _sample_terms(),
        target_language="bn",
        strategy=TerminologyStrategy.PRESERVE_ENGLISH,
    )

    assert masked.prefix != "LLTERM"
    assert "LLTERM0Z" in masked.masked_text  # Original literal token preserved
    assert len(masked.mappings) == 3

    simulated_bn = (
        f"Token LLTERM0Z and LLTERM এখানে আছে। "
        f"{masked.mappings[0].placeholder} হলো {masked.mappings[2].placeholder}-এর প্রক্রিয়া "
        f"যা {masked.mappings[1].placeholder} কমায়।"
    )
    restored = restore_and_validate_placeholders(simulated_bn, masked, strict=True)
    assert restored.report.all_placeholders_restored is True
    assert restored.report.is_consistent is True
    assert "LLTERM0Z" in restored.restored_text
    assert "Normalization হলো relational database-এর প্রক্রিয়া" in restored.restored_text


def test_missing_placeholder_raises_in_strict_mode_and_reports_in_lenient_mode() -> None:
    text = "Normalization reduces redundancy in a relational database."
    masked = mask_protected_terms(
        text,
        _sample_terms(),
        target_language="bn",
        strategy=TerminologyStrategy.PRESERVE_ENGLISH,
    )

    # Drop the second placeholder (redundancy)
    broken_translation = (
        f"{masked.mappings[0].placeholder} হলো {masked.mappings[2].placeholder}-এর একটি প্রক্রিয়া।"
    )

    with pytest.raises(PlaceholderRestorationError) as exc_info:
        restore_and_validate_placeholders(broken_translation, masked, strict=True)
    assert masked.mappings[1].placeholder in exc_info.value.missing_placeholders

    lenient = restore_and_validate_placeholders(
        broken_translation, masked, strict=False
    )
    assert lenient.report.all_placeholders_restored is False
    assert lenient.report.is_consistent is False
    assert masked.mappings[1].placeholder in lenient.report.missing_placeholders
    assert lenient.report.issues


def test_repeated_terms_are_all_masked_restored_and_counted() -> None:
    text = (
        "Normalization reduces redundancy in a relational database. "
        "Without normalization, a relational database suffers from redundancy."
    )
    masked = mask_protected_terms(
        text,
        _sample_terms(),
        target_language="bn",
        strategy=TerminologyStrategy.PRESERVE_ENGLISH,
    )

    assert masked.expected_counts == {
        "Normalization": 2,
        "Redundancy": 2,
        "Relational database": 2,
    }
    assert len(masked.mappings) == 6

    restored = restore_and_validate_placeholders(
        masked.masked_text, masked, strict=True
    )
    assert restored.report.is_consistent is True
    assert restored.report.actual_counts == masked.expected_counts
    assert restored.restored_text == text


def test_incorrect_replacements_duplicated_and_leftover_placeholders_detected() -> None:
    text = "Normalization reduces redundancy in a relational database."
    masked = mask_protected_terms(
        text,
        _sample_terms(),
        target_language="bn",
        strategy=TerminologyStrategy.PRESERVE_ENGLISH,
    )

    # Model hallucinates an unknown placeholder LLTERM99Z and duplicates LLTERM0Z
    corrupted = (
        f"{masked.mappings[0].placeholder} এবং {masked.mappings[0].placeholder} "
        f"হলো {masked.mappings[2].placeholder} এবং LLTERM99Z ও {masked.mappings[1].placeholder}।"
    )
    result = restore_and_validate_placeholders(corrupted, masked, strict=False)
    assert result.report.all_placeholders_restored is False
    assert result.report.is_consistent is False
    assert "LLTERM99Z" in result.report.leftover_placeholders
    assert any("Duplicated" in issue for issue in result.report.issues)


def test_overlapping_terms_are_not_corrupted_by_substring_replacement() -> None:
    terms = [
        *_sample_terms(),
        ExtractedTerm(
            term="Normal",
            subject="mathematics",
            definition="Perpendicular.",
            context="",
            frequency=1,
            confidence=0.7,
            matched_via="glossary",
        ),
    ]
    text = "Normalization reduces redundancy in a relational database."
    masked = mask_protected_terms(
        text,
        terms,
        target_language="bn",
        strategy=TerminologyStrategy.PRESERVE_ENGLISH,
    )
    restored = restore_and_validate_placeholders(masked.masked_text, masked, strict=True)
    assert restored.restored_text == text
    assert masked.expected_counts.get("Normal") is None


def test_strategy_resolution_configurable_by_language_mode_and_subject(
    tmp_path: Path,
) -> None:
    settings = _settings(
        tmp_path,
        terminology_subject_strategies={
            "computer_science": "transliterate",
            "mathematics": "glossary_translate",
            "physics": "glossary_translate",
        },
    )

    assert (
        resolve_terminology_strategy(
            language_mode=LanguageMode.BENGALI_ENGLISH,
            subject="computer_science",
            settings=settings,
        )
        == TerminologyStrategy.PRESERVE_ENGLISH
    )
    assert (
        resolve_terminology_strategy(
            language_mode=LanguageMode.PURE_BENGALI,
            subject="computer_science",
            settings=settings,
        )
        == TerminologyStrategy.TRANSLITERATE
    )
    assert (
        resolve_terminology_strategy(
            language_mode=LanguageMode.PURE_HINDI,
            subject="mathematics",
            settings=settings,
        )
        == TerminologyStrategy.GLOSSARY_TRANSLATE
    )


def test_end_to_end_pipeline_with_natural_bengali_engine_and_vocabulary(
    tmp_path: Path,
) -> None:
    settings = _settings(tmp_path, enable_ml_models=True)
    eduterm = EduTermService(settings)

    class StubIndicTransEngine:
        model_id = "ai4bharat/indictrans2-en-indic-dist-200M"
        is_loaded = True
        device = "cpu"

        def translate_text(self, masked_text: str, **_kwargs):
            import re

            # Preserve placeholders while translating surrounding English prose to Bengali.
            tokens = re.findall(r"LLTERM\d+Z", masked_text)
            bn_sentence = (
                f"{tokens[0]} হলো {tokens[2]}-এর একটি প্রক্রিয়া, "
                f"যার মাধ্যমে data {tokens[1]} কমানো হয়।"
            )
            return [masked_text], [bn_sentence], False

    service = IndicTrans2TranslationService(
        settings,
        engine=StubIndicTransEngine(),  # type: ignore[arg-type]
        terminology_service=eduterm,
    )

    response = service.translate(
        TranslateRequest(
            text="Normalization reduces redundancy in a relational database.",
            target_language="bn",
            language_mode=LanguageMode.BENGALI_ENGLISH,
        )
    )

    assert response.mode == "indictrans2"
    assert (
        response.translated_text
        == "Normalization হলো relational database-এর একটি প্রক্রিয়া, যার মাধ্যমে data redundancy কমানো হয়।"
    )
    assert response.terminology_report is not None
    assert response.terminology_report.all_placeholders_restored is True
    assert response.terminology_report.is_consistent is True
    assert len(response.annotated_vocabulary) >= 3
    vocab_terms = {v.term for v in response.annotated_vocabulary}
    assert {"Normalization", "Redundancy", "Relational database"}.issubset(vocab_terms)


def test_api_translate_returns_annotated_vocabulary_and_report(tmp_path: Path) -> None:
    app = create_app(_settings(tmp_path, enable_ml_models=False, use_mock_translation=True))
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/translate",
            json={
                "text": "Normalization reduces redundancy in a relational database.",
                "target_language": "bn",
                "language_mode": "bengali_english",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["terminology_report"]["all_placeholders_restored"] is True
        assert body["terminology_report"]["is_consistent"] is True
        assert body["terminology_report"]["strategy_used"] == "preserve_english"
        assert len(body["annotated_vocabulary"]) >= 3
        assert body["annotated_vocabulary"][0]["bengali_definition"]
