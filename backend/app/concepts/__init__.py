"""Concept extraction and knowledge-graph module."""

from app.concepts.interface import ConceptService
from app.concepts.service import ConceptGraphService

__all__ = ["ConceptGraphService", "ConceptService"]
