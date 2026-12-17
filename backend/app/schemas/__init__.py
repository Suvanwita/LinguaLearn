"""Pydantic request and response schemas."""

from app.schemas.adaptation import ExplainRequest, ExplainResponse
from app.schemas.assessment import (
    AssessmentGenerateRequest,
    AssessmentGenerateResponse,
    QuizQuestion,
)
from app.schemas.common import (
    DifficultyLevel,
    ErrorDetail,
    ErrorResponse,
    ExecutionMode,
    SourceType,
    TargetLanguage,
)
from app.schemas.concepts import (
    ConceptEdge,
    ConceptExtractRequest,
    ConceptExtractResponse,
    ConceptNode,
)
from app.schemas.content import ContentAnalyzeRequest, ContentAnalyzeResponse
from app.schemas.health import (
    DependencyStatus,
    HealthResponse,
    ModelRegistryStatus,
    ReadinessResponse,
)
from app.schemas.speech import SpeechSynthesizeRequest, SpeechSynthesizeResponse
from app.schemas.terminology import (
    ExtractedTerm,
    TermExtractRequest,
    TermExtractResponse,
)
from app.schemas.translation import (
    TranslatedSegment,
    TranslateRequest,
    TranslateResponse,
)

__all__ = [
    "AssessmentGenerateRequest",
    "AssessmentGenerateResponse",
    "ConceptEdge",
    "ConceptExtractRequest",
    "ConceptExtractResponse",
    "ConceptNode",
    "ContentAnalyzeRequest",
    "ContentAnalyzeResponse",
    "DependencyStatus",
    "DifficultyLevel",
    "ErrorDetail",
    "ErrorResponse",
    "ExecutionMode",
    "ExplainRequest",
    "ExplainResponse",
    "ExtractedTerm",
    "HealthResponse",
    "ModelRegistryStatus",
    "QuizQuestion",
    "ReadinessResponse",
    "SourceType",
    "SpeechSynthesizeRequest",
    "SpeechSynthesizeResponse",
    "TargetLanguage",
    "TermExtractRequest",
    "TermExtractResponse",
    "TranslateRequest",
    "TranslateResponse",
    "TranslatedSegment",
]
