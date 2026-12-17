"""Assessment generation module."""

from app.assessment.interface import AssessmentService
from app.assessment.service import AssessmentGeneratorService

__all__ = ["AssessmentGeneratorService", "AssessmentService"]
