from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _make_client(tmp_path: Path) -> TestClient:
    settings = Settings(database_path=tmp_path / "test.db")
    return TestClient(create_app(settings))


def test_content_analyze_valid_payload(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        res = client.post(
            "/api/v1/content/analyze",
            json={
                "text": "Photosynthesis converts light energy into chemical energy.",
                "target_language": "bilingual",
                "source_type": "webpage",
                "source_url": "https://en.wikipedia.org/wiki/Photosynthesis",
                "page_title": "Photosynthesis",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "scaffold_ready"
        assert body["target_language"] == "bilingual"
        assert body["word_count"] == 7
        assert "translation" in body["pipeline_modules"]


def test_content_analyze_validation_error_uses_central_envelope(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        res = client.post(
            "/api/v1/content/analyze",
            headers={"X-Request-ID": "req-123"},
            json={"text": "   ", "target_language": "bn"},
        )
        assert res.status_code == 422
        body = res.json()
        assert body["error"]["code"] == "validation_error"
        assert body["error"]["request_id"] == "req-123"
