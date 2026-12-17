from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ExecutionMode, TargetLanguage, require_non_blank


class ConceptExtractRequest(BaseModel):
    """Request payload for key concept and knowledge-graph extraction."""

    text: str = Field(..., min_length=1, max_length=15000)
    target_language: TargetLanguage = TargetLanguage.BILINGUAL
    max_concepts: int = Field(default=8, ge=1, le=25)

    @field_validator("text")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        return require_non_blank(value)


class ConceptNode(BaseModel):
    """Extracted educational concept with optional bilingual gloss."""

    id: str
    label: str
    translated_label: str | None = None
    definition: str | None = None
    importance: float = Field(ge=0.0, le=1.0)


class ConceptEdge(BaseModel):
    """Directed relationship between two concepts."""

    source: str
    target: str
    relation: str


class ConceptExtractResponse(BaseModel):
    """Concept list and lightweight graph structure."""

    mode: ExecutionMode
    target_language: TargetLanguage
    nodes: list[ConceptNode]
    edges: list[ConceptEdge]
    notice: str | None = None
