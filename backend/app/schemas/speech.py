from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ExecutionMode, TargetLanguage, require_non_blank


class SpeechSynthesizeRequest(BaseModel):
    """Request payload for text-to-speech pronunciation support."""

    text: str = Field(..., min_length=1, max_length=2000)
    language: TargetLanguage = TargetLanguage.BILINGUAL
    speaking_rate: float = Field(default=1.0, ge=0.5, le=2.0)

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)


class SpeechSynthesizeResponse(BaseModel):
    """Speech synthesis metadata or fallback pronunciation guidance."""

    mode: ExecutionMode
    language: TargetLanguage
    audio_available: bool
    audio_base64: str | None = None
    mime_type: str | None = None
    fallback_text: str
    notice: str | None = None
