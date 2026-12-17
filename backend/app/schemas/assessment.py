from pydantic import BaseModel, Field, field_validator

from app.schemas.common import (
    DifficultyLevel,
    ExecutionMode,
    TargetLanguage,
    require_non_blank,
)


class AssessmentGenerateRequest(BaseModel):
    """Request payload for generating comprehension practice questions."""

    text: str = Field(..., min_length=1, max_length=15000)
    target_language: TargetLanguage = TargetLanguage.BILINGUAL
    difficulty_level: DifficultyLevel = DifficultyLevel.BEGINNER
    num_questions: int = Field(default=3, ge=1, le=10)

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)


class QuizQuestion(BaseModel):
    """Single comprehension check question."""

    id: str
    prompt: str
    options: list[str]
    correct_option_index: int = Field(ge=0)
    explanation: str


class AssessmentGenerateResponse(BaseModel):
    """Generated comprehension assessment payload."""

    mode: ExecutionMode
    target_language: TargetLanguage
    difficulty_level: DifficultyLevel
    questions: list[QuizQuestion]
    notice: str | None = None
