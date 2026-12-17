import importlib
import logging
from threading import Lock
from typing import Any

from app.core.config import Settings
from app.translation.cache import TranslationCache
from app.translation.chunking import chunk_educational_text

logger = logging.getLogger(__name__)

# Verified AI4Bharat IndicTrans2 FLORES-200 script language tags.
FLORES_LANGUAGE_CODES: dict[str, str] = {
    "en": "eng_Latn",
    "eng_latn": "eng_Latn",
    "bn": "ben_Beng",
    "ben_beng": "ben_Beng",
    "hi": "hin_Deva",
    "hin_deva": "hin_Deva",
}

SUPPORTED_LANGUAGE_PAIRS: set[tuple[str, str]] = {
    ("eng_Latn", "ben_Beng"),
    ("eng_Latn", "hin_Deva"),
}


class IndicTransError(RuntimeError):
    """Base error for IndicTrans2 loading or inference failures."""


class IndicTransModelLoadError(IndicTransError):
    """Raised when IndicTrans2 weights or dependencies cannot be loaded."""


class IndicTransInferenceError(IndicTransError):
    """Raised when IndicTrans2 fails during batch tokenization or generation."""


def resolve_flores_code(lang: str) -> str:
    """Resolve ISO/alias code to verified IndicTrans2 FLORES-200 tag."""
    code = FLORES_LANGUAGE_CODES.get(lang.strip().lower())
    if not code:
        raise ValueError(f"Unsupported IndicTrans2 language code: '{lang}'.")
    return code


class IndicTrans2Translator:
    """Lazy-loading IndicTrans2 inference engine with chunking, batching, and caching."""

    def __init__(
        self,
        settings: Settings,
        *,
        cache: TranslationCache | None = None,
    ) -> None:
        self._settings = settings
        self.model_id = settings.translation_model_name
        self._cache = cache or TranslationCache(settings.translation_cache_size)
        self._lock = Lock()

        self._tokenizer: Any = None
        self._model: Any = None
        self._processor: Any = None
        self._torch: Any = None
        self._device: str = "cpu"
        self._load_error: str | None = None

    @property
    def is_loaded(self) -> bool:
        return (
            self._model is not None
            and self._tokenizer is not None
            and self._processor is not None
        )

    @property
    def device(self) -> str:
        return self._device

    @property
    def load_error(self) -> str | None:
        return self._load_error

    def check_dependencies_available(self) -> tuple[bool, list[str]]:
        """Check whether required IndicTrans2 runtime packages are importable."""
        required = ("torch", "transformers", "sentencepiece", "IndicTransToolkit")
        missing: list[str] = []
        for pkg in required:
            try:
                importlib.import_module(pkg)
            except ImportError:
                missing.append(pkg)
        return len(missing) == 0, missing

    def load(self) -> None:
        """Lazily load tokenizer, model, and IndicProcessor on CUDA or CPU."""
        if self.is_loaded:
            return

        with self._lock:
            if self.is_loaded:
                return

            if not self._settings.enable_ml_models:
                self._load_error = "ML models disabled via ENABLE_ML_MODELS=false."
                raise IndicTransModelLoadError(self._load_error)

            ok, missing = self.check_dependencies_available()
            if not ok:
                self._load_error = (
                    "Missing IndicTrans2 dependencies: " + ", ".join(missing)
                )
                raise IndicTransModelLoadError(self._load_error)

            try:
                import torch  # noqa: PLC0415
                from IndicTransToolkit.processor import IndicProcessor  # noqa: PLC0415
                from transformers import (  # noqa: PLC0415
                    AutoModelForSeq2SeqLM,
                    AutoTokenizer,
                )

                device = "cuda" if torch.cuda.is_available() else "cpu"
                dtype = torch.float16 if device == "cuda" else torch.float32

                logger.info(
                    "Loading IndicTrans2 model '%s' on device=%s",
                    self.model_id,
                    device,
                )
                tokenizer = AutoTokenizer.from_pretrained(
                    self.model_id,
                    trust_remote_code=True,
                    cache_dir=str(self._settings.model_cache_dir),
                )
                model = AutoModelForSeq2SeqLM.from_pretrained(
                    self.model_id,
                    trust_remote_code=True,
                    torch_dtype=dtype,
                    cache_dir=str(self._settings.model_cache_dir),
                ).to(device)
                model.eval()
                processor = IndicProcessor(inference=True)

                self._torch = torch
                self._device = device
                self._tokenizer = tokenizer
                self._model = model
                self._processor = processor
                self._load_error = None
                logger.info(
                    "IndicTrans2 model '%s' loaded successfully on %s",
                    self.model_id,
                    self._device,
                )
            except Exception as exc:
                self._tokenizer = None
                self._model = None
                self._processor = None
                self._load_error = f"{type(exc).__name__}: {exc}"
                logger.exception("Failed to load IndicTrans2 model '%s'", self.model_id)
                raise IndicTransModelLoadError(
                    f"Failed to load IndicTrans2 model '{self.model_id}': {exc}"
                ) from exc

    def translate_text(
        self,
        text: str,
        *,
        source_language: str = "en",
        target_language: str = "bn",
    ) -> tuple[list[str], list[str], bool]:
        """Chunk long input and batch-translate via IndicTrans2.

        Returns `(source_chunks, translated_chunks, all_from_cache)`.
        """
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
        """Translate a batch of strings using IndicProcessor + Seq2SeqLM + LRU cache."""
        if not texts:
            return [], False

        src_flores = resolve_flores_code(source_language)
        tgt_flores = resolve_flores_code(target_language)
        if (src_flores, tgt_flores) not in SUPPORTED_LANGUAGE_PAIRS:
            raise ValueError(
                f"Unsupported translation pair: {src_flores} -> {tgt_flores}. "
                "Supported pairs: eng_Latn -> ben_Beng, eng_Latn -> hin_Deva."
            )

        results: list[str | None] = [None] * len(texts)
        uncached_indices: list[int] = []
        uncached_texts: list[str] = []

        for idx, segment in enumerate(texts):
            cached = self._cache.get(segment, src_flores, tgt_flores, self.model_id)
            if cached is not None:
                results[idx] = cached
            else:
                uncached_indices.append(idx)
                uncached_texts.append(segment)

        if not uncached_texts:
            return [r or "" for r in results], True

        self.load()

        batch_size = self._settings.translation_batch_size
        generated_outputs: list[str] = []
        try:
            for start in range(0, len(uncached_texts), batch_size):
                sub_batch = uncached_texts[start : start + batch_size]
                preprocessed = self._processor.preprocess_batch(
                    sub_batch, src_lang=src_flores, tgt_lang=tgt_flores
                )
                inputs = self._tokenizer(
                    preprocessed,
                    truncation=True,
                    padding="longest",
                    max_length=self._settings.translation_max_length,
                    return_tensors="pt",
                    return_attention_mask=True,
                ).to(self._device)

                with self._torch.no_grad():
                    generated_tokens = self._model.generate(
                        **inputs,
                        use_cache=True,
                        min_length=0,
                        max_length=self._settings.translation_max_length,
                        num_beams=self._settings.translation_num_beams,
                        num_return_sequences=1,
                    )

                decoded = self._tokenizer.batch_decode(
                    generated_tokens,
                    skip_special_tokens=True,
                    clean_up_tokenization_spaces=True,
                )
                postprocessed = self._processor.postprocess_batch(
                    decoded, lang=tgt_flores
                )
                generated_outputs.extend(postprocessed)
        except IndicTransError:
            raise
        except Exception as exc:
            logger.exception("IndicTrans2 inference failure (%s -> %s)", src_flores, tgt_flores)
            raise IndicTransInferenceError(
                f"IndicTrans2 inference failed: {exc}"
            ) from exc

        for idx, translated in zip(uncached_indices, generated_outputs, strict=True):
            cleaned = translated.strip()
            results[idx] = cleaned
            self._cache.set(
                texts[idx], src_flores, tgt_flores, self.model_id, cleaned
            )

        return [r or "" for r in results], False
