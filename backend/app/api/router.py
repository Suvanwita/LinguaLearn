from fastapi import APIRouter

from app.api.routes import (
    adaptation,
    assessment,
    concepts,
    content,
    health,
    speech,
    terminology,
    translation,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(content.router)
api_router.include_router(translation.router)
api_router.include_router(adaptation.router)
api_router.include_router(concepts.router)
api_router.include_router(terminology.router)
api_router.include_router(assessment.router)
api_router.include_router(speech.router)
