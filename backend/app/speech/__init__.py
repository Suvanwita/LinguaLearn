"""Speech synthesis module."""

from app.speech.interface import SpeechService
from app.speech.service import SpeechSynthesisService

__all__ = ["SpeechService", "SpeechSynthesisService"]
