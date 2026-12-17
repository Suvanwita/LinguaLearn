import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.api.dependencies import get_translation_service
from app.core.config import Settings
from app.main import create_app
from app.schemas.translation import (
    TranslatedSegment,
    TranslateRequest,
    TranslateResponse,
)


def _make_client(tmp_path: Path, **overrides) -> TestClient:
    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "glossary_seed.json").write_text(
        json.dumps(
            {
                "photosynthesis": {
                    "bn": "সালোকসংশ্লেষ",
                    "hi": "प्रकाश संश्लेषण",
                    "definition": "Light energy to chemical energy.",
                }
            }
        ),
        encoding="utf-8",
    )
    settings = Settings(
        data_dir=data_dir,
        database_path=data_dir / "test.db",
        **overrides,
    )
    return TestClient(create_app(settings))


def test_all_domain_endpoints_fallback_gracefully_even_when_ml_enabled_without_packages(
    tmp_path: Path,
) -> None:
    with _make_client(tmp_path, enable_ml_models=True) as client:
        text = "Photosynthesis converts sunlight into chemical energy. Plants use chlorophyll."

        translate_res = client.post(
            "/api/v1/translate",
            json={"text": text, "target_language": "bilingual"},
        )
        assert translate_res.status_code == 200
        translate_body = translate_res.json()
        assert translate_body["mode"] == "fallback"
        assert translate_body["model_loaded"] is False
        assert translate_body["original_text"] == text
        assert len(translate_body["segments"]) == 1
        assert translate_body["notice"]

        explain_res = client.post(
            "/api/v1/explain",
            json={"text": text, "target_language": "bn", "difficulty_level": "beginner"},
        )
        assert explain_res.status_code == 200
        assert explain_res.json()["mode"] == "fallback"
        assert explain_res.json()["difficulty_level"] == "beginner"

        concept_res = client.post(
            "/api/v1/concepts/extract",
            json={"text": text, "target_language": "bilingual"},
        )
        assert concept_res.status_code == 200
        concepts_body = concept_res.json()
        assert concepts_body["mode"] == "fallback"
        assert concepts_body["nodes"][0]["label"] == "Photosynthesis"
        assert concepts_body["nodes"][0]["translated_label"] == "সালোকসংশ্লেষ / प्रकाश संश्लेषण"

        assess_res = client.post(
            "/api/v1/assessment/generate",
            json={"text": text, "num_questions": 2},
        )
        assert assess_res.status_code == 200
        assert assess_res.json()["mode"] == "fallback"
        assert len(assess_res.json()["questions"]) == 2

        speech_res = client.post(
            "/api/v1/speech/synthesize",
            json={"text": "Photosynthesis", "language": "bn"},
        )
        assert speech_res.status_code == 200
        assert speech_res.json()["mode"] == "fallback"
        assert speech_res.json()["audio_available"] is False

        ready_res = client.get("/api/v1/ready")
        assert ready_res.status_code == 200
        assert ready_res.json()["models"]["translation"] == "fallback"
        assert ready_res.json()["models"]["concepts"] == "fallback"


def test_dependency_injection_override_for_translation_service(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    app = create_app(Settings(data_dir=data_dir, database_path=data_dir / "test.db"))

    class FakeTranslationService:
        model_state = "ready"

        def translate(self, request: TranslateRequest) -> TranslateResponse:
            return TranslateResponse(
                original_text=request.text,
                translated_text="পরীক্ষা",
                source_language=request.source_language,
                target_language=request.target_language or "bn",
                processing_time=0.001,
                language_mode="pure_bengali",
                subject=request.subject,
                mode="indictrans2",
                model_id="ai4bharat/indictrans2-en-indic-dist-200M",
                model_loaded=True,
                device="cpu",
                cache_hit=False,
                chunks_processed=1,
                segments=[
                    TranslatedSegment(
                        source_text=request.text,
                        bengali_text="পরীক্ষা",
                        hindi_text=None,
                    )
                ],
                combined_output="পরীক্ষা",
                notice=None,
            )

    app.dependency_overrides[get_translation_service] = lambda: FakeTranslationService()

    with TestClient(app) as client:
        res = client.post(
            "/api/v1/translate",
            json={"text": "Test", "target_language": "bn"},
        )
        assert res.status_code == 200
        assert res.json()["mode"] == "indictrans2"
        assert res.json()["translated_text"] == "পরীক্ষা"
