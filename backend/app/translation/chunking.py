import re

_PARAGRAPH_SPLIT_RE = re.compile(r"\n\s*\n+")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def split_long_sentence(sentence: str, max_chars: int) -> list[str]:
    """Split an oversized sentence at word boundaries without exceeding max_chars."""
    words = sentence.split()
    if not words:
        return []

    pieces: list[str] = []
    current = ""
    for word in words:
        if len(word) > max_chars:
            if current:
                pieces.append(current)
                current = ""
            for i in range(0, len(word), max_chars):
                pieces.append(word[i : i + max_chars])
            continue

        candidate = f"{current} {word}".strip() if current else word
        if len(candidate) <= max_chars:
            current = candidate
        else:
            pieces.append(current)
            current = word

    if current:
        pieces.append(current)
    return pieces


def chunk_educational_text(text: str, max_chunk_chars: int = 450) -> list[str]:
    """Segment long paragraphs into sentence-aligned chunks <= max_chunk_chars."""
    cleaned = text.strip()
    if not cleaned:
        return []

    limit = max(100, max_chunk_chars)
    paragraphs = [p.strip() for p in _PARAGRAPH_SPLIT_RE.split(cleaned) if p.strip()]
    chunks: list[str] = []

    for paragraph in paragraphs:
        if len(paragraph) <= limit:
            chunks.append(paragraph)
            continue

        sentences = [
            s.strip() for s in _SENTENCE_SPLIT_RE.split(paragraph) if s.strip()
        ]
        current = ""
        for sentence in sentences:
            if len(sentence) > limit:
                if current:
                    chunks.append(current)
                    current = ""
                chunks.extend(split_long_sentence(sentence, limit))
                continue

            candidate = f"{current} {sentence}".strip() if current else sentence
            if len(candidate) <= limit:
                current = candidate
            else:
                chunks.append(current)
                current = sentence

        if current:
            chunks.append(current)

    return chunks
