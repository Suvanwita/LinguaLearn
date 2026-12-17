from fastapi import APIRouter, Depends

from app.api.dependencies import get_speech_service
from app.schemas.speech import SpeechSynthesizeRequest, SpeechSynthesizeResponse
from app.speech import SpeechService

router = APIRouter(prefix="/speech", tags=["speech"])


@router.post(
    "/synthesize",
    response_model=SpeechSynthesizeResponse,
    summary="Synthesize pronunciation audio or fallback speech guidance",
)
def synthesize_speech(
    payload: SpeechSynthesizeRequest,
    service: SpeechService = Depends(get_speech_service),
) -> SpeechSynthesizeResponse:
    return service.synthesize(payload)
