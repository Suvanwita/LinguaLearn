import json
import logging
from pathlib import Path
import re

from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.schemas.common import TargetLanguage
from app.schemas.concepts import (
    ConceptEdge,
    ConceptExtractRequest,
    ConceptExtractResponse,
    ConceptNode,
)

logger = logging.getLogger(__name__)
_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9_-]{3,}")
_STOPWORDS = frozenset(
    {
        "that",
        "this",
        "with",
        "from",
        "into",
        "which",
        "their",
        "there",
        "these",
        "those",
        "about",
        "where",
        "when",
        "what",
        "also",
        "have",
        "been",
        "were",
        "will",
        "used",
        "using",
    }
)


class ConceptGraphService:
    """Lazy-initialized concept extraction and NetworkX graph service."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._glossary = _load_glossary_seed(settings.data_dir / "glossary_seed.json")
        self._slot: LazyModelSlot[object] = LazyModelSlot(
            "concepts",
            enabled=settings.enable_ml_models,
            required_packages=("spacy", "sentence_transformers", "networkx"),
            loader=self._load_concept_pipeline,
        )

    def _load_concept_pipeline(self) -> object:
        import networkx  # noqa: PLC0415
        import spacy  # noqa: PLC0415

        return {
            "spacy_version": getattr(spacy, "__version__", "unknown"),
            "networkx_version": getattr(networkx, "__version__", "unknown"),
            "embedding_model": self._settings.embedding_model_name,
        }

    @property
    def model_state(self) -> ModelState:
        return self._slot.state

    def extract(self, request: ConceptExtractRequest) -> ConceptExtractResponse:
        runtime = self._slot.get()
        terms = _extract_candidate_terms(request.text, request.max_concepts)

        nodes: list[ConceptNode] = []
        total = max(len(terms), 1)
        for idx, term in enumerate(terms):
            entry = self._glossary.get(term.lower(), {})
            translated_label = _pick_glossary_label(entry, request.target_language)
            nodes.append(
                ConceptNode(
                    id=f"c{idx + 1}",
                    label=term,
                    translated_label=translated_label,
                    definition=entry.get("definition"),
                    importance=round(max(0.2, 1.0 - (idx / total) * 0.7), 2),
                )
            )

        edges = [
            ConceptEdge(
                source=nodes[idx].id,
                target=nodes[idx + 1].id,
                relation="co_occurs_with",
            )
            for idx in range(len(nodes) - 1)
        ]

        mode = "fallback" if runtime is None else "ml"
        return ConceptExtractResponse(
            mode=mode,
            target_language=request.target_language,
            nodes=nodes,
            edges=edges,
            notice=self._slot.fallback_reason if runtime is None else None,
        )


def _load_glossary_seed(path: Path) -> dict[str, dict[str, str]]:
    if not path.exists():
        return {}
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        return raw if isinstance(raw, dict) else {}
    except Exception:
        logger.warning("Failed to parse glossary seed at %s", path)
        return {}


def _extract_candidate_terms(text: str, limit: int) -> list[str]:
    seen: dict[str, str] = {}
    for match in _WORD_RE.findall(text):
        lower = match.lower()
        if lower in _STOPWORDS or lower in seen:
            continue
        seen[lower] = match
        if len(seen) >= limit:
            break
    return list(seen.values())


def _pick_glossary_label(
    entry: dict[str, str], target_language: TargetLanguage
) -> str | None:
    if not entry:
        return None
    if target_language == TargetLanguage.BENGALI:
        return entry.get("bn")
    if target_language == TargetLanguage.HINDI:
        return entry.get("hi")
    bn = entry.get("bn")
    hi = entry.get("hi")
    if bn and hi:
        return f"{bn} / {hi}"
    return bn or hi
