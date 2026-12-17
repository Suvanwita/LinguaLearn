from typing import Protocol

from app.core.lazy_model import ModelState
from app.schemas.concepts import ConceptExtractRequest, ConceptExtractResponse


class ConceptService(Protocol):
    """Service interface for concept extraction and knowledge-graph building."""

    @property
    def model_state(self) -> ModelState: ...

    def extract(self, request: ConceptExtractRequest) -> ConceptExtractResponse: ...
