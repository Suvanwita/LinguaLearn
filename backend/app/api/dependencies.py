from dataclasses import dataclass
import sqlite3
from typing import Iterator

from fastapi import Depends, Request

from app.adaptation import AdaptationService, ExplanationAdaptationService
from app.assessment import AssessmentGeneratorService, AssessmentService
from app.concepts import ConceptGraphService, ConceptService, EduTermService
from app.core.config import Settings, get_settings
from app.database import get_db_connection
from app.speech import SpeechService, SpeechSynthesisService
from app.translation import IndicTrans2TranslationService, TranslationService


@dataclass
class ServiceContainer:
    """Holds reusable, lazily initialized domain services for an app instance."""

    translation: TranslationService
    adaptation: AdaptationService
    concepts: ConceptService
    terminology: EduTermService
    assessment: AssessmentService
    speech: SpeechService

    @classmethod
    def from_settings(cls, settings: Settings) -> "ServiceContainer":
        terminology = EduTermService(settings)
        return cls(
            translation=IndicTrans2TranslationService(
                settings, terminology_service=terminology
            ),
            adaptation=ExplanationAdaptationService(settings),
            concepts=ConceptGraphService(settings),
            terminology=terminology,
            assessment=AssessmentGeneratorService(settings),
            speech=SpeechSynthesisService(settings),
        )


def get_service_container(request: Request) -> ServiceContainer:
    """Retrieve the app-scoped service container from FastAPI state."""
    return request.app.state.services


def get_translation_service(
    container: ServiceContainer = Depends(get_service_container),
) -> TranslationService:
    return container.translation


def get_adaptation_service(
    container: ServiceContainer = Depends(get_service_container),
) -> AdaptationService:
    return container.adaptation


def get_concept_service(
    container: ServiceContainer = Depends(get_service_container),
) -> ConceptService:
    return container.concepts


def get_terminology_service(
    container: ServiceContainer = Depends(get_service_container),
) -> EduTermService:
    return container.terminology


def get_assessment_service(
    container: ServiceContainer = Depends(get_service_container),
) -> AssessmentService:
    return container.assessment


def get_speech_service(
    container: ServiceContainer = Depends(get_service_container),
) -> SpeechService:
    return container.speech


def get_db(
    settings: Settings = Depends(get_settings),
) -> Iterator[sqlite3.Connection]:
    """Provide a scoped SQLite connection for request handlers."""
    with get_db_connection(settings.database_path) as conn:
        yield conn
