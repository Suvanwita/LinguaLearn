from enum import Enum

from pydantic import BaseModel, Field, HttpUrl, field_validator


class TargetLanguage(str, Enum):
    """Supported output modes for educational content."""

    BENGALI = "bn"
    HINDI = "hi"
    BILINGUAL = "bilingual"


class SourceType(str, Enum):
    """Origin format of captured educational material."""

    WEBPAGE = "webpage"
    SELECTION = "selection"
    PDF = "pdf"


class ContentAnalyzeRequest(BaseModel):
    """Request schema for submitting English educational content."""

    text: str = Field(
        ...,
        min_length=1,
        max_length=20000,
        description="English educational text extracted from a webpage or PDF.",
    )
    target_language: TargetLanguage = Field(
        default=TargetLanguage.BILINGUAL,
        description="Target display format: Bengali ('bn'), Hindi ('hi'), or 'bilingual'.",
    )
    source_type: SourceType = Field(
        default=SourceType.WEBPAGE,
        description="Whether text came from full webpage DOM, user selection, or PDF.js.",
    )
    source_url: HttpUrl | None = Field(
        default=None,
        description="Optional URL of the page or PDF being studied.",
    )
    page_title: str | None = Field(
        default=None,
        max_length=300,
        description="Optional document or webpage title.",
    )

    @field_validator("text")
    @classmethod
    def strip_and_require_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Text must contain non-whitespace characters.")
        return cleaned


class ContentAnalyzeResponse(BaseModel):
    """Foundation response schema before AI translation/NLP pipelines are enabled."""

    status: str = "scaffold_ready"
    target_language: TargetLanguage
    source_type: SourceType
    character_count: int
    word_count: int
    preview_text: str
    message: str
    pipeline_modules: dict[str, str]
