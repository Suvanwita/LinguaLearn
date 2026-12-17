from collections import Counter
from dataclasses import dataclass
import re

from app.core.config import Settings
from app.schemas.terminology import ExtractedTerm
from app.schemas.translation import (
    AnnotatedVocabularyItem,
    LanguageMode,
    TerminologyConsistencyReport,
    TerminologyStrategy,
)


class PlaceholderRestorationError(RuntimeError):
    """Raised in strict mode when placeholders are missing or corrupted after translation."""

    def __init__(
        self,
        message: str,
        *,
        missing_placeholders: list[str] | None = None,
        leftover_placeholders: list[str] | None = None,
    ) -> None:
        super().__init__(message)
        self.missing_placeholders = missing_placeholders or []
        self.leftover_placeholders = leftover_placeholders or []


@dataclass(frozen=True)
class PlaceholderMapping:
    """Tracks a single protected term occurrence replaced by a placeholder."""

    placeholder: str
    original_surface: str
    canonical_term: str
    replacement_text: str
    occurrence_index: int


@dataclass(frozen=True)
class MaskedTextResult:
    """Result of replacing protected terms with collision-free placeholders."""

    original_text: str
    masked_text: str
    prefix: str
    strategy: TerminologyStrategy
    mappings: tuple[PlaceholderMapping, ...]
    expected_counts: dict[str, int]


@dataclass(frozen=True)
class RestorationResult:
    """Result of restoring placeholders and checking terminology consistency."""

    restored_text: str
    report: TerminologyConsistencyReport


def resolve_terminology_strategy(
    *,
    language_mode: LanguageMode,
    subject: str | None,
    settings: Settings,
    override: TerminologyStrategy | None = None,
) -> TerminologyStrategy:
    """Determine the terminology strategy from language mode, subject, and settings."""
    if override is not None:
        return override

    if language_mode in (
        LanguageMode.BENGALI_ENGLISH,
        LanguageMode.HINDI_ENGLISH,
        LanguageMode.ENGLISH,
    ):
        return TerminologyStrategy.PRESERVE_ENGLISH

    if subject:
        normalized_subject = subject.strip().lower().replace(" ", "_")
        configured = settings.terminology_subject_strategies.get(normalized_subject)
        if configured in (
            TerminologyStrategy.PRESERVE_ENGLISH.value,
            TerminologyStrategy.TRANSLITERATE.value,
            TerminologyStrategy.GLOSSARY_TRANSLATE.value,
        ):
            # Pure Bengali / Pure Hindi should avoid leaving raw English unless explicitly configured as transliterate/glossary.
            if configured == TerminologyStrategy.PRESERVE_ENGLISH.value:
                return TerminologyStrategy.TRANSLITERATE
            return TerminologyStrategy(configured)

    return TerminologyStrategy.GLOSSARY_TRANSLATE


def resolve_target_term_text(
    term: ExtractedTerm,
    *,
    original_surface: str,
    target_language: str,
    strategy: TerminologyStrategy,
) -> str:
    """Compute the final rendered term text according to the chosen strategy."""
    if strategy == TerminologyStrategy.PRESERVE_ENGLISH or target_language == "en":
        return original_surface

    raw_target = term.bengali_term if target_language == "bn" else term.hindi_term
    if not raw_target:
        return original_surface

    if strategy == TerminologyStrategy.TRANSLITERATE:
        # Strip any parenthetical native gloss, keeping the transliterated form.
        return re.sub(r"\s*\([^)]*\)\s*", "", raw_target).strip() or original_surface

    return raw_target.strip() or original_surface


def allocate_collision_free_prefix(text: str, base_prefix: str = "LLTERM") -> str:
    """Allocate a placeholder prefix guaranteed not to collide with existing text."""
    if base_prefix not in text:
        return base_prefix

    nonce = 1
    while True:
        candidate = f"{base_prefix}{nonce}_"
        if candidate not in text:
            return candidate
        nonce += 1


def mask_protected_terms(
    text: str,
    terms: list[ExtractedTerm],
    *,
    target_language: str,
    strategy: TerminologyStrategy,
    aliases_by_term: dict[str, tuple[str, ...]] | None = None,
) -> MaskedTextResult:
    """Replace all occurrences of protected terms with unique collision-free placeholders."""
    if not terms or not text:
        return MaskedTextResult(
            original_text=text,
            masked_text=text,
            prefix=allocate_collision_free_prefix(text),
            strategy=strategy,
            mappings=(),
            expected_counts={},
        )

    surface_to_term: dict[str, ExtractedTerm] = {}
    for term_obj in terms:
        surface_to_term[term_obj.term.lower()] = term_obj
        for alias in (aliases_by_term or {}).get(term_obj.term.lower(), ()):
            surface_to_term.setdefault(alias.lower(), term_obj)

    sorted_surfaces = sorted(surface_to_term.keys(), key=len, reverse=True)
    occupied: list[tuple[int, int]] = []
    span_matches: list[tuple[int, int, str, ExtractedTerm]] = []

    for surface in sorted_surfaces:
        pattern = re.compile(rf"\b{re.escape(surface)}\b", re.IGNORECASE)
        for m in pattern.finditer(text):
            start, end = m.span()
            if any(not (end <= o_s or start >= o_e) for o_s, o_e in occupied):
                continue
            occupied.append((start, end))
            span_matches.append((start, end, m.group(0), surface_to_term[surface]))

    span_matches.sort(key=lambda item: item[0])
    if not span_matches:
        return MaskedTextResult(
            original_text=text,
            masked_text=text,
            prefix=allocate_collision_free_prefix(text),
            strategy=strategy,
            mappings=(),
            expected_counts={},
        )

    prefix = allocate_collision_free_prefix(text)
    mappings: list[PlaceholderMapping] = []
    expected_counts: Counter[str] = Counter()
    pieces: list[str] = []
    cursor = 0

    for idx, (start, end, surface_text, term_obj) in enumerate(span_matches):
        placeholder = f"{prefix}{idx}Z"
        replacement = resolve_target_term_text(
            term_obj,
            original_surface=surface_text,
            target_language=target_language,
            strategy=strategy,
        )
        pieces.append(text[cursor:start])
        pieces.append(placeholder)
        cursor = end

        mappings.append(
            PlaceholderMapping(
                placeholder=placeholder,
                original_surface=surface_text,
                canonical_term=term_obj.term,
                replacement_text=replacement,
                occurrence_index=idx,
            )
        )
        expected_counts[term_obj.term] += 1

    pieces.append(text[cursor:])
    return MaskedTextResult(
        original_text=text,
        masked_text="".join(pieces),
        prefix=prefix,
        strategy=strategy,
        mappings=tuple(mappings),
        expected_counts=dict(expected_counts),
    )


def restore_and_validate_placeholders(
    translated_masked_text: str,
    masked: MaskedTextResult,
    *,
    strict: bool = False,
) -> RestorationResult:
    """Restore placeholders in translated text, validate completeness, and check consistency."""
    if not masked.mappings:
        leftover_scan = re.findall(
            rf"{re.escape(masked.prefix)}\d+Z", translated_masked_text
        )
        is_ok = len(leftover_scan) == 0
        issues = (
            [f"Unexpected leftover placeholders: {', '.join(leftover_scan)}"]
            if leftover_scan
            else []
        )
        if strict and not is_ok:
            raise PlaceholderRestorationError(
                "; ".join(issues), leftover_placeholders=leftover_scan
            )
        return RestorationResult(
            restored_text=translated_masked_text,
            report=TerminologyConsistencyReport(
                strategy_used=masked.strategy,
                all_placeholders_restored=is_ok,
                is_consistent=is_ok,
                leftover_placeholders=leftover_scan,
                issues=issues,
            ),
        )

    placeholder_map = {m.placeholder: m for m in masked.mappings}
    missing_placeholders: list[str] = []
    duplicated_placeholders: list[str] = []

    for mapping in masked.mappings:
        count_in_output = len(
            re.findall(re.escape(mapping.placeholder), translated_masked_text)
        )
        if count_in_output == 0:
            missing_placeholders.append(mapping.placeholder)
        elif count_in_output > 1:
            duplicated_placeholders.append(mapping.placeholder)

    # Single-pass replacement avoids cascading substitutions.
    replace_re = re.compile(
        "|".join(re.escape(p) for p in placeholder_map.keys())
    )
    restored_text = replace_re.sub(
        lambda match: placeholder_map[match.group(0)].replacement_text,
        translated_masked_text,
    )

    leftover_placeholders = re.findall(
        rf"{re.escape(masked.prefix)}\d+Z", restored_text
    )
    all_restored = (
        len(missing_placeholders) == 0 and len(leftover_placeholders) == 0
    )

    actual_counts = _count_restored_terms(restored_text, masked.mappings)
    issues: list[str] = []

    if missing_placeholders:
        issues.append(
            f"Missing placeholders during restoration: {', '.join(missing_placeholders)}"
        )
    if leftover_placeholders:
        issues.append(
            f"Unrecognized leftover placeholders: {', '.join(leftover_placeholders)}"
        )
    if duplicated_placeholders:
        issues.append(
            f"Duplicated placeholders detected: {', '.join(duplicated_placeholders)}"
        )

    for canonical, expected in masked.expected_counts.items():
        actual = actual_counts.get(canonical, 0)
        if actual < expected:
            issues.append(
                f"Inconsistent term '{canonical}': expected {expected} occurrence(s), found {actual}."
            )
        elif actual > expected and duplicated_placeholders:
            issues.append(
                f"Duplicated restoration for '{canonical}': expected {expected}, found {actual}."
            )

    is_consistent = all_restored and len(issues) == 0

    if strict and not all_restored:
        raise PlaceholderRestorationError(
            "; ".join(issues) or "Placeholder restoration validation failed.",
            missing_placeholders=missing_placeholders,
            leftover_placeholders=leftover_placeholders,
        )

    return RestorationResult(
        restored_text=restored_text,
        report=TerminologyConsistencyReport(
            strategy_used=masked.strategy,
            all_placeholders_restored=all_restored,
            is_consistent=is_consistent,
            missing_placeholders=missing_placeholders,
            leftover_placeholders=leftover_placeholders,
            expected_counts=masked.expected_counts,
            actual_counts=actual_counts,
            issues=issues,
        ),
    )


def build_annotated_vocabulary(
    terms: list[ExtractedTerm],
    masked: MaskedTextResult,
) -> list[AnnotatedVocabularyItem]:
    """Construct annotated vocabulary entries paired with how each term was rendered."""
    rendered_by_term: dict[str, str] = {}
    for mapping in masked.mappings:
        rendered_by_term.setdefault(mapping.canonical_term, mapping.replacement_text)

    items: list[AnnotatedVocabularyItem] = []
    for term_obj in terms:
        items.append(
            AnnotatedVocabularyItem(
                term=term_obj.term,
                subject=term_obj.subject,
                strategy_applied=masked.strategy,
                rendered_as=rendered_by_term.get(term_obj.term, term_obj.term),
                definition=term_obj.definition,
                bengali_term=term_obj.bengali_term,
                bengali_definition=term_obj.bengali_definition,
                hindi_term=term_obj.hindi_term,
                hindi_definition=term_obj.hindi_definition,
                context=term_obj.context,
                frequency=term_obj.frequency,
                confidence=term_obj.confidence,
            )
        )
    return items


def _count_restored_terms(
    restored_text: str, mappings: tuple[PlaceholderMapping, ...]
) -> dict[str, int]:
    """Count restored occurrences per canonical term without double counting surfaces."""
    surfaces_by_canonical: dict[str, set[str]] = {}
    for mapping in mappings:
        surfaces_by_canonical.setdefault(mapping.canonical_term, set()).add(
            mapping.replacement_text
        )

    counts: dict[str, int] = {}
    for canonical, surfaces in surfaces_by_canonical.items():
        total = 0
        seen_ascii_lower: set[str] = set()
        for surface in surfaces:
            if surface.isascii():
                lowered = surface.lower()
                if lowered in seen_ascii_lower:
                    continue
                seen_ascii_lower.add(lowered)
                total += len(
                    re.findall(rf"\b{re.escape(surface)}\b", restored_text, re.IGNORECASE)
                )
            else:
                total += restored_text.count(surface)
        counts[canonical] = total
    return counts
