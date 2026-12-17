from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ExecutionMode, TargetLanguage, require_non_blank


class TranslateRequest(BaseModel):
    """Request payload for translating English educational text."""

    text: str = Field(..., min_length=1, max_length=10000)
    target_language: TargetLanguage = TargetLanguage.BILINGUAL
    preserve_terms: bool = Field(
        default=True,
        description="Keep key English STEM terms annotated alongside translations.",
    )

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)


class TranslatedSegment(BaseModel):
    """Aligned English and target-language segment."""

    source_text: str
    bengali_text: str | None = None
    hindi_text: str | None = None


class TranslateResponse(BaseModel):
    """Translation result with explicit execution mode and fallback notice."""

    mode: ExecutionMode
    target_language: TargetLanguage
    segments: list[TranslatedSegment]
    combined_output: str
    notice: str | None = None
