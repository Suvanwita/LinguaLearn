from pydantic import BaseModel, Field, field_validator

from app.schemas.common import (
    DifficultyLevel,
    ExecutionMode,
    TargetLanguage,
    require_non_blank,
)


class ExplainRequest(BaseModel):
    """Request payload for adaptive simplification and explanation."""

    text: str = Field(..., min_length=1, max_length=10000)
    target_language: TargetLanguage = TargetLanguage.BILINGUAL
    difficulty_level: DifficultyLevel = DifficultyLevel.BEGINNER

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)


class ExplainResponse(BaseModel):
    """Adapted explanation response."""

    mode: ExecutionMode
    target_language: TargetLanguage
    difficulty_level: DifficultyLevel
    simplified_summary: str
    key_takeaways: list[str]
    notice: str | None = None
