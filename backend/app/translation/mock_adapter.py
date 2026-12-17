import json
import logging
from pathlib import Path
import re

from app.core.config import Settings
from app.translation.cache import TranslationCache
from app.translation.chunking import chunk_educational_text

logger = logging.getLogger(__name__)


class MockTranslationAdapter:
    """Lightweight deterministic translation adapter for local frontend dev and tests."""

    model_id = "mock-indictrans2-adapter"

    def __init__(
        self,
        settings: Settings,
        *,
        cache: TranslationCache | None = None,
    ) -> None:
        self._settings = settings
        self._cache = cache or TranslationCache(settings.translation_cache_size)
        self._glossary = _load_glossary(settings.data_dir / "glossary_seed.json")

    def translate_text(
        self,
        text: str,
        *,
        source_language: str = "en",
        target_language: str = "bn",
    ) -> tuple[list[str], list[str], bool]:
        chunks = chunk_educational_text(
            text, max_chunk_chars=self._settings.translation_max_chunk_chars
        )
        if not chunks:
            return [], [], False
        translated, all_cached = self.translate_batch(
            chunks,
            source_language=source_language,
            target_language=target_language,
        )
        return chunks, translated, all_cached

    def translate_batch(
        self,
        texts: list[str],
        *,
        source_language: str = "en",
        target_language: str = "bn",
    ) -> tuple[list[str], bool]:
        if not texts:
            return [], False

        results: list[str] = []
        all_cached = True

        for chunk in texts:
            cached = self._cache.get(
                chunk, source_language, target_language, self.model_id
            )
            if cached is not None:
                results.append(cached)
                continue

            all_cached = False
            rendered = self._render_mock_chunk(chunk, target_language)
            self._cache.set(
                chunk, source_language, target_language, self.model_id, rendered
            )
            results.append(rendered)

        return results, all_cached

    def _render_mock_chunk(self, chunk: str, target_language: str) -> str:
        lang = target_language.strip().lower()
        if lang == "en":
            return chunk

        annotated = chunk
        for term, entry in self._glossary.items():
            replacement = entry.get(lang)
            if not replacement:
                continue
            pattern = re.compile(rf"\b({re.escape(term)})\b", re.IGNORECASE)
            annotated = pattern.sub(rf"\1 ({replacement})", annotated)

        prefix = "[BN mock]" if lang == "bn" else "[HI mock]"
        return f"{prefix} {annotated}"


def _load_glossary(path: Path) -> dict[str, dict[str, str]]:
    if not path.exists():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        logger.warning("Could not parse glossary seed at %s", path)
        return {}
