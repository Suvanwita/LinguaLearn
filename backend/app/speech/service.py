from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.schemas.speech import SpeechSynthesizeRequest, SpeechSynthesizeResponse


class SpeechSynthesisService:
    """Lazy-initialized speech service with text/Web Speech API fallback guidance."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._slot: LazyModelSlot[object] = LazyModelSlot(
            "speech",
            enabled=settings.enable_ml_models,
            required_packages=("torch", "transformers"),
            loader=self._load_speech_model,
        )

    def _load_speech_model(self) -> object:
        import transformers  # noqa: PLC0415

        return {
            "transformers_version": getattr(transformers, "__version__", "unknown"),
        }

    @property
    def model_state(self) -> ModelState:
        return self._slot.state

    def synthesize(
        self, request: SpeechSynthesizeRequest
    ) -> SpeechSynthesizeResponse:
        runtime = self._slot.get()
        if runtime is None:
            return SpeechSynthesizeResponse(
                mode="fallback",
                language=request.language,
                audio_available=False,
                audio_base64=None,
                mime_type=None,
                fallback_text=request.text,
                notice=self._slot.fallback_reason,
            )

        return SpeechSynthesizeResponse(
            mode="ml",
            language=request.language,
            audio_available=False,
            audio_base64=None,
            mime_type=None,
            fallback_text=request.text,
            notice="TTS audio waveform generation is scheduled for the speech milestone.",
        )
