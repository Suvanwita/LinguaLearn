"""Adaptation module (simplification & explanation interfaces)."""

from app.adaptation.interface import AdaptationService
from app.adaptation.service import ExplanationAdaptationService

__all__ = ["AdaptationService", "ExplanationAdaptationService"]
