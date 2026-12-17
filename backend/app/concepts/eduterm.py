from collections import defaultdict
import logging
import re
from typing import Any

from app.core.config import Settings
from app.core.lazy_model import LazyModelSlot, ModelState
from app.concepts.glossary import GlossaryTermEntry, TerminologyGlossary
from app.schemas.terminology import (
    ExtractedTerm,
    TermExtractRequest,
    TermExtractResponse,
)

logger = logging.getLogger(__name__)

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+|\n+")
_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9'_-]*")
_ACRONYM_RE = re.compile(r"\b[A-Z]{2,6}\b")
_DEFINITIONAL_RE = re.compile(
    r"\b([A-Z][A-Za-z0-9_-]{2,}(?:\s+[A-Za-z0-9_-]{2,}){0,2})\s+(?:is defined as|refers to|means)\b"
)

_ORDINARY_WORDS = frozenset(
    {
        "a",
        "an",
        "the",
        "this",
        "that",
        "these",
        "those",
        "is",
        "are",
        "was",
        "were",
        "be",
        "been",
        "being",
        "in",
        "on",
        "at",
        "to",
        "for",
        "of",
        "by",
        "with",
        "from",
        "into",
        "and",
        "or",
        "but",
        "reduces",
        "reduce",
        "increases",
        "increase",
        "makes",
        "make",
        "uses",
        "use",
        "using",
        "thing",
        "things",
        "way",
        "ways",
        "example",
        "examples",
        "system",
        "systems",
        "process",
        "processes",
        "method",
        "methods",
        "part",
        "parts",
        "good",
        "bad",
        "new",
        "old",
        "many",
        "much",
        "some",
        "any",
        "each",
        "every",
        "schedule",
        "office",
        "book",
        "room",
        "person",
        "people",
        "time",
        "day",
    }
)


class EduTermService:
    """EduTerm terminology extraction service with lazy spaCy and domain glossaries."""

    def __init__(
        self,
        settings: Settings,
        *,
        glossary: TerminologyGlossary | None = None,
    ) -> None:
        self._settings = settings
        self._glossary = glossary or TerminologyGlossary.from_directory(
            settings.data_dir / "glossaries"
        )
        self._spacy_slot: LazyModelSlot[Any] = LazyModelSlot(
            "eduterm_spacy",
            enabled=settings.enable_ml_models,
            required_packages=("spacy",),
            loader=self._load_spacy_nlp,
        )

    def _load_spacy_nlp(self) -> Any:
        import spacy  # noqa: PLC0415

        return spacy.load(self._settings.spacy_model_name)

    @property
    def model_state(self) -> ModelState:
        return self._spacy_slot.state

    def extract(self, request: TermExtractRequest) -> TermExtractResponse:
        nlp = self._spacy_slot.get()
        nlp_mode = "spacy" if nlp is not None else "heuristic"

        sentences = [
            s.strip() for s in _SENTENCE_SPLIT_RE.split(request.text) if s.strip()
        ]
        if not sentences:
            sentences = [request.text]

        noun_phrases = self._extract_noun_phrases(request.text, nlp)
        sentence_matches: list[list[tuple[GlossaryTermEntry, str]]] = []
        term_occurrences: dict[str, list[str]] = defaultdict(list)
        entry_by_key: dict[str, GlossaryTermEntry] = {}

        for sentence in sentences:
            matches = _match_glossary_terms(sentence, self._glossary)
            sentence_matches.append(matches)
            for entry, _surface in matches:
                entry_by_key[entry.canonical_key] = entry
                term_occurrences[entry.canonical_key].append(sentence)

        detected_subject, subject_scores = self._detect_subject(
            sentences=sentences,
            sentence_matches=sentence_matches,
            subject_hint=request.subject,
        )

        extracted: list[ExtractedTerm] = []
        for canonical_key, entry in entry_by_key.items():
            contexts = term_occurrences[canonical_key]
            frequency = len(contexts)

            local_keyword_hits, cooccurring_subject_terms = _count_local_context(
                entry=entry,
                contexts=contexts,
                sentences=sentences,
                sentence_matches=sentence_matches,
                glossary=self._glossary,
            )

            # Avoid classifying ambiguous/ordinary words without sufficient domain context.
            if entry.requires_context and (
                local_keyword_hits == 0 and cooccurring_subject_terms == 0
            ):
                continue

            confidence = _score_glossary_term(
                entry=entry,
                frequency=frequency,
                local_keyword_hits=local_keyword_hits,
                cooccurring_subject_terms=cooccurring_subject_terms,
                detected_subject=detected_subject,
            )
            if confidence < request.min_confidence:
                continue

            extracted.append(
                ExtractedTerm(
                    term=entry.term,
                    subject=entry.subject,
                    definition=entry.definition,
                    bengali_term=entry.bengali_term,
                    bengali_definition=entry.bengali_definition,
                    hindi_term=entry.hindi_term,
                    hindi_definition=entry.hindi_definition,
                    context=contexts[0],
                    frequency=frequency,
                    confidence=confidence,
                    matched_via="glossary",
                    protect_in_translation=True,
                )
            )

        # Secondary pass: context-verified out-of-glossary technical acronyms/definitional noun phrases.
        if detected_subject is not None:
            matched_surfaces = {
                k for k in entry_by_key
            } | {
                alias.lower()
                for entry in entry_by_key.values()
                for alias in entry.aliases
            }
            extra_terms = self._extract_contextual_unknown_terms(
                text=request.text,
                sentences=sentences,
                noun_phrases=noun_phrases,
                matched_surfaces=matched_surfaces,
                detected_subject=detected_subject,
                nlp_mode=nlp_mode,
                min_confidence=request.min_confidence,
            )
            extracted.extend(extra_terms)

        extracted.sort(key=lambda item: (-item.confidence, -item.frequency, item.term))
        extracted = extracted[: request.max_terms]
        protected_terms = [t.term for t in extracted if t.protect_in_translation]

        notice = (
            self._spacy_slot.fallback_reason
            if nlp is None and self._settings.enable_ml_models
            else None
        )

        return TermExtractResponse(
            detected_subject=detected_subject,
            subject_scores=subject_scores,
            nlp_mode=nlp_mode,
            terms=extracted,
            protected_terms=protected_terms,
            notice=notice,
        )

    def get_protected_terms(
        self, text: str, *, subject: str | None = None
    ) -> list[ExtractedTerm]:
        """Convenience helper returning high-confidence terms to protect during translation."""
        result = self.extract(TermExtractRequest(text=text, subject=subject))
        return result.terms

    def get_aliases_by_term(self) -> dict[str, tuple[str, ...]]:
        """Return canonical-term -> alias surfaces mapping for placeholder masking."""
        return {
            entry.canonical_key: entry.aliases
            for entry in self._glossary.entries_by_phrase.values()
        }

    def _extract_noun_phrases(self, text: str, nlp: Any) -> list[str]:
        if nlp is not None:
            doc = nlp(text)
            phrases: list[str] = []
            for chunk in getattr(doc, "noun_chunks", []):
                cleaned = _strip_leading_stopwords(chunk.text)
                if cleaned:
                    phrases.append(cleaned)
            return list(dict.fromkeys(phrases))

        # Heuristic fallback: acronyms and multi-word capitalized/compound noun phrases.
        candidates: list[str] = []
        candidates.extend(_ACRONYM_RE.findall(text))
        for match in _DEFINITIONAL_RE.findall(text):
            cleaned = _strip_leading_stopwords(match)
            if cleaned:
                candidates.append(cleaned)
        return list(dict.fromkeys(candidates))

    def _detect_subject(
        self,
        *,
        sentences: list[str],
        sentence_matches: list[list[tuple[GlossaryTermEntry, str]]],
        subject_hint: str | None,
    ) -> tuple[str | None, dict[str, float]]:
        raw_scores: dict[str, float] = {
            subject: 0.0 for subject in self._glossary.subject_keywords
        }

        for matches in sentence_matches:
            for entry, _surface in matches:
                weight = 1.0 if entry.requires_context else 2.2
                raw_scores[entry.subject] = raw_scores.get(entry.subject, 0.0) + weight

        all_words = {
            w.lower() for sentence in sentences for w in _WORD_RE.findall(sentence)
        }
        for subject, keywords in self._glossary.subject_keywords.items():
            hits = len(all_words & keywords)
            raw_scores[subject] = raw_scores.get(subject, 0.0) + hits * 0.55

        if subject_hint and subject_hint in raw_scores:
            raw_scores[subject_hint] += 1.5

        total = sum(raw_scores.values())
        if total <= 0:
            return None, {k: 0.0 for k in raw_scores}

        normalized = {
            subject: round(score / total, 3) for subject, score in raw_scores.items()
        }
        best_subject, best_raw = max(raw_scores.items(), key=lambda kv: kv[1])
        if best_raw < 1.5:
            return None, normalized
        return best_subject, normalized

    def _extract_contextual_unknown_terms(
        self,
        *,
        text: str,
        sentences: list[str],
        noun_phrases: list[str],
        matched_surfaces: set[str],
        detected_subject: str,
        nlp_mode: str,
        min_confidence: float,
    ) -> list[ExtractedTerm]:
        subject_keywords = self._glossary.subject_keywords.get(
            detected_subject, frozenset()
        )
        results: list[ExtractedTerm] = []

        definitional_hits = {
            m.lower() for m in _DEFINITIONAL_RE.findall(text)
        }
        acronyms = set(_ACRONYM_RE.findall(text))

        for phrase in noun_phrases:
            lower = phrase.lower()
            if lower in matched_surfaces or lower in _ORDINARY_WORDS:
                continue

            words = [w.lower() for w in _WORD_RE.findall(phrase)]
            if not words or all(w in _ORDINARY_WORDS for w in words):
                continue

            is_acronym = phrase in acronyms and len(phrase) >= 2
            is_definitional = lower in definitional_hits
            if not (is_acronym or is_definitional):
                continue

            matching_sentence = next(
                (s for s in sentences if re.search(rf"\b{re.escape(phrase)}\b", s)),
                sentences[0],
            )
            sentence_words = {w.lower() for w in _WORD_RE.findall(matching_sentence)}
            if len(sentence_words & subject_keywords) == 0 and not is_definitional:
                continue

            freq = len(re.findall(rf"\b{re.escape(phrase)}\b", text))
            confidence = round(
                min(0.85, 0.58 + (0.08 if is_definitional else 0.05) + 0.04 * min(freq - 1, 2)),
                2,
            )
            if confidence < min_confidence:
                continue

            results.append(
                ExtractedTerm(
                    term=phrase,
                    subject=detected_subject,
                    definition=f"Technical term identified in {detected_subject.replace('_', ' ')} context.",
                    context=matching_sentence,
                    frequency=max(1, freq),
                    confidence=confidence,
                    matched_via="spacy_context"
                    if nlp_mode == "spacy"
                    else "heuristic_context",
                    protect_in_translation=True,
                )
            )

        return results


def _strip_leading_stopwords(phrase: str) -> str:
    tokens = phrase.strip().split()
    while tokens and tokens[0].lower() in _ORDINARY_WORDS:
        tokens.pop(0)
    while tokens and tokens[-1].lower() in _ORDINARY_WORDS:
        tokens.pop()
    return " ".join(tokens)


def _match_glossary_terms(
    sentence: str, glossary: TerminologyGlossary
) -> list[tuple[GlossaryTermEntry, str]]:
    """Match longest non-overlapping glossary phrases inside a sentence."""
    occupied: list[tuple[int, int]] = []
    matches: list[tuple[int, GlossaryTermEntry, str]] = []

    for phrase in glossary.sorted_phrases:
        pattern = re.compile(rf"\b{re.escape(phrase)}\b", re.IGNORECASE)
        for m in pattern.finditer(sentence):
            start, end = m.span()
            if any(not (end <= o_start or start >= o_end) for o_start, o_end in occupied):
                continue
            occupied.append((start, end))
            matches.append((start, glossary.entries_by_phrase[phrase], m.group(0)))

    matches.sort(key=lambda item: item[0])
    return [(entry, surface) for _, entry, surface in matches]


def _count_local_context(
    *,
    entry: GlossaryTermEntry,
    contexts: list[str],
    sentences: list[str],
    sentence_matches: list[list[tuple[GlossaryTermEntry, str]]],
    glossary: TerminologyGlossary,
) -> tuple[int, int]:
    subject_keywords = glossary.subject_keywords.get(entry.subject, frozenset())
    combined_keywords = entry.context_keywords | subject_keywords

    keyword_hits = 0
    cooccurring_terms = 0
    seen_kw: set[str] = set()
    seen_terms: set[str] = set()

    for idx, sentence in enumerate(sentences):
        if sentence not in contexts:
            continue
        words = {w.lower() for w in _WORD_RE.findall(sentence)}
        for kw in words & combined_keywords:
            if kw != entry.canonical_key and kw not in seen_kw:
                seen_kw.add(kw)
                keyword_hits += 1

        for other_entry, _surface in sentence_matches[idx]:
            if (
                other_entry.canonical_key != entry.canonical_key
                and other_entry.subject == entry.subject
                and other_entry.canonical_key not in seen_terms
            ):
                seen_terms.add(other_entry.canonical_key)
                cooccurring_terms += 1

    return keyword_hits, cooccurring_terms


def _score_glossary_term(
    *,
    entry: GlossaryTermEntry,
    frequency: int,
    local_keyword_hits: int,
    cooccurring_subject_terms: int,
    detected_subject: str | None,
) -> float:
    score = 0.58
    if " " in entry.term:
        score += 0.08
    score += min(0.18, 0.09 * (local_keyword_hits + cooccurring_subject_terms))
    if detected_subject == entry.subject:
        score += 0.10
    elif entry.requires_context and detected_subject is not None:
        score -= 0.08
    score += min(0.08, 0.04 * max(0, frequency - 1))
    return round(max(0.0, min(0.99, score)), 2)
