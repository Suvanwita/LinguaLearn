from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import TargetLanguage, require_non_blank


class TermExtractRequest(BaseModel):
    """Request payload for EduTerm technical terminology extraction."""

    text: str = Field(..., min_length=1, max_length=20000)
    subject: str | None = Field(
        default=None,
        max_length=80,
        description="Optional subject hint ('computer_science', 'mathematics', 'physics').",
    )
    target_language: TargetLanguage = Field(default=TargetLanguage.BILINGUAL)
    min_confidence: float = Field(default=0.55, ge=0.0, le=1.0)
    max_terms: int = Field(default=20, ge=1, le=50)

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)

    @field_validator("subject")
    @classmethod
    def clean_subject(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower().replace(" ", "_")
        return cleaned or None


class ExtractedTerm(BaseModel):
    """Structured technical term metadata returned by EduTerm."""

    term: str
    subject: str
    definition: str
    bengali_term: str | None = None
    bengali_definition: str | None = None
    hindi_term: str | None = None
    hindi_definition: str | None = None
    context: str
    frequency: int = Field(ge=1)
    confidence: float = Field(ge=0.0, le=1.0)
    matched_via: Literal["glossary", "spacy_context", "heuristic_context"]
    protect_in_translation: bool = True


class TermExtractResponse(BaseModel):
    """EduTerm extraction response with subject detection and protected terms."""

    detected_subject: str | None
    subject_scores: dict[str, float]
    nlp_mode: Literal["spacy", "heuristic"]
    terms: list[ExtractedTerm]
    protected_terms: list[str]
    notice: str | None = None
