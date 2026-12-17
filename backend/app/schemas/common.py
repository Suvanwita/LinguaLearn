from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel


class TargetLanguage(str, Enum):
    """Supported output modes for educational content."""

    BENGALI = "bn"
    HINDI = "hi"
    ENGLISH = "en"
    BILINGUAL = "bilingual"


class SourceType(str, Enum):
    """Origin format of captured educational material."""

    WEBPAGE = "webpage"
    SELECTION = "selection"
    PDF = "pdf"


class DifficultyLevel(str, Enum):
    """Target reading and explanation complexity level."""

    BEGINNER = "beginner"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


ExecutionMode = Literal["ml", "fallback"]


def require_non_blank(value: str) -> str:
    """Strip input text and reject whitespace-only strings."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Text must contain non-whitespace characters.")
    return cleaned


class ErrorDetail(BaseModel):
    """Structured error body returned by centralized exception handlers."""

    code: str
    message: str
    request_id: str | None = None
    details: Any = None


class ErrorResponse(BaseModel):
    """Top-level error envelope."""

    error: ErrorDetail
