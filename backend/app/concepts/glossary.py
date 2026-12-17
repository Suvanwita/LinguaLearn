from dataclasses import dataclass
import json
import logging
from pathlib import Path

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class GlossaryTermEntry:
    """Single domain terminology entry loaded from JSON."""

    term: str
    canonical_key: str
    subject: str
    aliases: tuple[str, ...]
    requires_context: bool
    context_keywords: frozenset[str]
    definition: str
    bengali_term: str | None
    bengali_definition: str | None
    hindi_term: str | None
    hindi_definition: str | None


class TerminologyGlossary:
    """In-memory index of domain-specific educational terminology dictionaries."""

    def __init__(
        self,
        entries_by_phrase: dict[str, GlossaryTermEntry],
        subject_keywords: dict[str, frozenset[str]],
    ) -> None:
        self.entries_by_phrase = entries_by_phrase
        self.subject_keywords = subject_keywords
        # Longest phrases first so multi-word terms like 'relational database' win.
        self.sorted_phrases: tuple[str, ...] = tuple(
            sorted(entries_by_phrase.keys(), key=len, reverse=True)
        )

    @classmethod
    def from_directory(cls, directory: Path) -> "TerminologyGlossary":
        entries_by_phrase: dict[str, GlossaryTermEntry] = {}
        subject_keywords: dict[str, frozenset[str]] = {}

        if not directory.exists() or not directory.is_dir():
            logger.warning("Glossary directory not found at %s", directory)
            return cls(entries_by_phrase, subject_keywords)

        for json_file in sorted(directory.glob("*.json")):
            try:
                raw = json.loads(json_file.read_text(encoding="utf-8"))
            except Exception:
                logger.exception("Failed to load terminology glossary %s", json_file)
                continue

            subject = str(raw.get("subject") or json_file.stem).strip().lower()
            raw_keywords = raw.get("context_keywords") or []
            subject_keywords[subject] = frozenset(
                str(k).strip().lower() for k in raw_keywords if str(k).strip()
            )

            for item in raw.get("terms") or []:
                term = str(item.get("term") or "").strip()
                if not term:
                    continue
                aliases = tuple(
                    str(a).strip() for a in (item.get("aliases") or []) if str(a).strip()
                )
                entry = GlossaryTermEntry(
                    term=term,
                    canonical_key=term.lower(),
                    subject=subject,
                    aliases=aliases,
                    requires_context=bool(item.get("requires_context", False)),
                    context_keywords=frozenset(
                        str(k).strip().lower()
                        for k in (item.get("context_keywords") or [])
                        if str(k).strip()
                    ),
                    definition=str(item.get("definition") or "").strip(),
                    bengali_term=item.get("bengali_term"),
                    bengali_definition=item.get("bengali_definition"),
                    hindi_term=item.get("hindi_term"),
                    hindi_definition=item.get("hindi_definition"),
                )

                for surface in (term, *aliases):
                    key = surface.lower()
                    if key not in entries_by_phrase:
                        entries_by_phrase[key] = entry

        return cls(entries_by_phrase, subject_keywords)
