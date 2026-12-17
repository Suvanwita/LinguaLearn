import json
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings
from app.main import create_app
from app.translation.chunking import chunk_educational_text
from app.translation.indictrans import (
    IndicTrans2Translator,
    IndicTransInferenceError,
    IndicTransModelLoadError,
    resolve_flores_code,
)


def _settings(tmp_path: Path, **overrides) -> Settings:
    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "glossary_seed.json").write_text(
        json.dumps(
            {
                "photosynthesis": {
                    "bn": "সালোকসংশ্লেষ",
                    "hi": "प्रकाश संश्लेषण",
                }
            }
        ),
        encoding="utf-8",
    )
    return Settings(
        data_dir=data_dir,
        database_path=data_dir / "test.db",
        **overrides,
    )


def test_flores_language_code_mapping() -> None:
    assert resolve_flores_code("en") == "eng_Latn"
    assert resolve_flores_code("bn") == "ben_Beng"
    assert resolve_flores_code("hi") == "hin_Deva"
    with pytest.raises(ValueError):
        resolve_flores_code("fr")


def test_chunk_educational_text_handles_long_paragraphs() -> None:
    long_para = (
        "Sentence one explains light absorption in leaves. "
        "Sentence two describes electron transport across membranes. "
        "Sentence three details ATP synthesis for carbon fixation."
    )
    chunks = chunk_educational_text(long_para, max_chunk_chars=110)
    assert len(chunks) >= 2
    assert all(len(c) <= 110 for c in chunks)


def test_indictrans_does_not_pretend_model_is_loaded_when_unavailable(
    tmp_path: Path,
) -> None:
    translator = IndicTrans2Translator(_settings(tmp_path, enable_ml_models=False))
    assert translator.is_loaded is False

    with pytest.raises(IndicTransModelLoadError):
        translator.load()
    assert translator.is_loaded is False


def test_indictrans_lazy_loads_with_cuda_selection_batching_and_cache(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    calls = {"generate": 0, "preprocess": 0}

    class FakeTensor(dict):
        def to(self, _device: str):
            return self

    class FakeTokenizer:
        @classmethod
        def from_pretrained(cls, _name: str, **_kwargs):
            return cls()

        def __call__(self, batch: list[str], **_kwargs):
            return FakeTensor({"batch": batch})

        def batch_decode(self, tokens: list[str], **_kwargs) -> list[str]:
            return [f"decoded:{t}" for t in tokens]

    class FakeModel:
        @classmethod
        def from_pretrained(cls, _name: str, **_kwargs):
            return cls()

        def to(self, device: str):
            self.device = device
            return self

        def eval(self):
            return self

        def generate(self, **kwargs):
            calls["generate"] += 1
            return kwargs["batch"]

    class FakeIndicProcessor:
        def __init__(self, inference: bool = True) -> None:
            assert inference is True

        def preprocess_batch(self, batch: list[str], src_lang: str, tgt_lang: str):
            calls["preprocess"] += 1
            return [f"{src_lang}->{tgt_lang}:{item}" for item in batch]

        def postprocess_batch(self, decoded: list[str], lang: str):
            return [f"[{lang}] {item}" for item in decoded]

    fake_torch = ModuleType("torch")
    fake_torch.float16 = "fp16"
    fake_torch.float32 = "fp32"
    fake_torch.cuda = SimpleNamespace(is_available=lambda: True)

    class _NoGrad:
        def __enter__(self):
            return None

        def __exit__(self, *_args):
            return False

    fake_torch.no_grad = lambda: _NoGrad()

    fake_transformers = ModuleType("transformers")
    fake_transformers.AutoTokenizer = FakeTokenizer
    fake_transformers.AutoModelForSeq2SeqLM = FakeModel

    fake_sentencepiece = ModuleType("sentencepiece")

    fake_toolkit = ModuleType("IndicTransToolkit")
    fake_processor_mod = ModuleType("IndicTransToolkit.processor")
    fake_processor_mod.IndicProcessor = FakeIndicProcessor

    monkeypatch.setitem(sys.modules, "torch", fake_torch)
    monkeypatch.setitem(sys.modules, "transformers", fake_transformers)
    monkeypatch.setitem(sys.modules, "sentencepiece", fake_sentencepiece)
    monkeypatch.setitem(sys.modules, "IndicTransToolkit", fake_toolkit)
    monkeypatch.setitem(sys.modules, "IndicTransToolkit.processor", fake_processor_mod)

    translator = IndicTrans2Translator(
        _settings(tmp_path, enable_ml_models=True, translation_batch_size=2)
    )
    assert translator.is_loaded is False  # Lazy until first inference!

    first, cache_hit_1 = translator.translate_batch(
        ["Sentence A.", "Sentence B.", "Sentence C."],
        source_language="en",
        target_language="bn",
    )
    assert translator.is_loaded is True
    assert translator.device == "cuda"
    assert cache_hit_1 is False
    assert calls["generate"] == 2  # Batch size 2 -> 2 batches for 3 sentences
    assert first[0].startswith("[ben_Beng]")

    # Second identical call hits LRU cache without invoking model.generate again.
    second, cache_hit_2 = translator.translate_batch(
        ["Sentence A.", "Sentence B.", "Sentence C."],
        source_language="en",
        target_language="bn",
    )
    assert cache_hit_2 is True
    assert second == first
    assert calls["generate"] == 2


def test_indictrans_inference_error_surfaces_explicit_exception(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    translator = IndicTrans2Translator(_settings(tmp_path, enable_ml_models=True))
    translator._tokenizer = SimpleNamespace(
        __call__=lambda *_a, **_k: (_ for _ in ()).throw(RuntimeError("OOM"))
    )
    translator._model = object()
    translator._processor = SimpleNamespace(
        preprocess_batch=lambda b, **_k: b,
    )
    translator._torch = object()

    with pytest.raises(IndicTransInferenceError):
        translator.translate_batch(["Test"], source_language="en", target_language="hi")


def test_translate_endpoint_mock_adapter_contract_and_cache(tmp_path: Path) -> None:
    app = create_app(_settings(tmp_path, enable_ml_models=False, use_mock_translation=True))
    with TestClient(app) as client:
        payload = {
            "text": "Photosynthesis converts light energy into chemical energy.",
            "source_language": "en",
            "target_language": "bn",
            "language_mode": "bengali_english",
            "subject": "biology",
        }
        res1 = client.post("/api/v1/translate", json=payload)
        assert res1.status_code == 200
        body1 = res1.json()
        assert body1["original_text"] == payload["text"]
        assert body1["source_language"] == "en"
        assert body1["target_language"] == "bn"
        assert body1["language_mode"] == "bengali_english"
        assert body1["subject"] == "biology"
        assert body1["mode"] == "mock"
        assert body1["model_loaded"] is False
        assert body1["cache_hit"] is False
        assert isinstance(body1["processing_time"], float)
        assert "সালোকসংশ্লেষ" in body1["translated_text"]

        res2 = client.post("/api/v1/translate", json=payload)
        assert res2.status_code == 200
        assert res2.json()["cache_hit"] is True


def test_translate_endpoint_strict_mode_returns_503_when_model_unavailable(
    tmp_path: Path,
) -> None:
    app = create_app(
        _settings(tmp_path, enable_ml_models=True, use_mock_translation=False)
    )
    with TestClient(app) as client:
        res = client.post(
            "/api/v1/translate",
            json={"text": "Gravity pulls objects toward mass.", "target_language": "hi"},
        )
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "service_unavailable"
