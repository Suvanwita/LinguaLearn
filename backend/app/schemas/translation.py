from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import TargetLanguage, require_non_blank

_TARGET_ALIASES = {
    "bn": "bn",
    "ben": "bn",
    "ben_beng": "bn",
    "bengali": "bn",
    "hi": "hi",
    "hin": "hi",
    "hin_deva": "hi",
    "hindi": "hi",
    "en": "en",
    "eng": "en",
    "eng_latn": "en",
    "english": "en",
    "bilingual": "bilingual",
}

_SOURCE_ALIASES = {
    "en": "en",
    "eng": "en",
    "eng_latn": "en",
    "english": "en",
}


class LanguageMode(str, Enum):
    """Learner output language modes."""

    PURE_BENGALI = "pure_bengali"
    BENGALI_ENGLISH = "bengali_english"
    PURE_HINDI = "pure_hindi"
    HINDI_ENGLISH = "hindi_english"
    ENGLISH = "english"


class TerminologyStrategy(str, Enum):
    """Strategy for rendering domain technical terms during translation."""

    PRESERVE_ENGLISH = "preserve_english"
    TRANSLITERATE = "transliterate"
    GLOSSARY_TRANSLATE = "glossary_translate"


class TranslateRequest(BaseModel):
    """Request payload for translating English educational text."""

    text: str = Field(..., min_length=1, max_length=20000)
    source_language: str = Field(
        default="en",
        description="Source language code (English: 'en' or 'eng_Latn').",
    )
    target_language: TargetLanguage | None = Field(
        default=None,
        description="Target language ('bn', 'hi', 'en', 'bilingual', or FLORES-200 code).",
    )
    language_mode: LanguageMode | None = Field(
        default=None,
        description="Preferred learner presentation mode.",
    )
    subject: str | None = Field(
        default=None,
        max_length=80,
        description="Optional educational subject domain (e.g., biology, physics).",
    )
    preserve_terms: bool = Field(
        default=True,
        description="Preserve or apply strategy to technical terms via EduTerm.",
    )
    terminology_strategy: TerminologyStrategy | None = Field(
        default=None,
        description="Optional override: 'preserve_english', 'transliterate', or 'glossary_translate'.",
    )

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)

    @field_validator("source_language", mode="before")
    @classmethod
    def validate_source_language(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("source_language must be a string.")
        normalized = _SOURCE_ALIASES.get(value.strip().lower())
        if not normalized:
            raise ValueError(
                "Unsupported source_language. IndicTrans2 English-to-Indic expects 'en' or 'eng_Latn'."
            )
        return normalized

    @field_validator("target_language", mode="before")
    @classmethod
    def normalize_target_language(cls, value: object) -> object:
        if isinstance(value, str):
            return _TARGET_ALIASES.get(value.strip().lower(), value)
        return value

    @field_validator("subject")
    @classmethod
    def clean_subject(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class TranslatedSegment(BaseModel):
    """Aligned English and target-language segment."""

    source_text: str
    bengali_text: str | None = None
    hindi_text: str | None = None


class AnnotatedVocabularyItem(BaseModel):
    """Vocabulary item annotated by EduTerm during translation."""

    term: str
    subject: str
    strategy_applied: TerminologyStrategy
    rendered_as: str
    definition: str
    bengali_term: str | None = None
    bengali_definition: str | None = None
    hindi_term: str | None = None
    hindi_definition: str | None = None
    context: str
    frequency: int = Field(ge=1)
    confidence: float = Field(ge=0.0, le=1.0)


class TerminologyConsistencyReport(BaseModel):
    """Validation report confirming placeholder restoration and term consistency."""

    strategy_used: TerminologyStrategy
    all_placeholders_restored: bool = True
    is_consistent: bool = True
    missing_placeholders: list[str] = Field(default_factory=list)
    leftover_placeholders: list[str] = Field(default_factory=list)
    expected_counts: dict[str, int] = Field(default_factory=dict)
    actual_counts: dict[str, int] = Field(default_factory=dict)
    issues: list[str] = Field(default_factory=list)


class TranslateResponse(BaseModel):
    """Translation response with timing, engine diagnostics, and aligned segments."""

    original_text: str
    translated_text: str
    source_language: str
    target_language: TargetLanguage
    processing_time: float = Field(ge=0.0, description="Processing duration in seconds.")
    language_mode: LanguageMode
    subject: str | None = None
    mode: Literal["indictrans2", "mock", "fallback"]
    model_id: str
    model_loaded: bool
    device: str
    cache_hit: bool = False
    chunks_processed: int = 1
    protected_terms: list[str] = Field(default_factory=list)
    annotated_vocabulary: list[AnnotatedVocabularyItem] = Field(default_factory=list)
    terminology_report: TerminologyConsistencyReport | None = None
    segments: list[TranslatedSegment]
    combined_output: str
    notice: str | None = None
