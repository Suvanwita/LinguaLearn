from pathlib import Path

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def _make_client(tmp_path: Path, **overrides) -> TestClient:
    data_dir = tmp_path / "data"
    settings = Settings(
        data_dir=data_dir,
        database_path=data_dir / "test.db",
        **overrides,
    )
    return TestClient(create_app(settings))


def test_liveness_and_readiness_endpoints(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        for path in ("/health", "/api/v1/health"):
            res = client.get(path)
            assert res.status_code == 200
            body = res.json()
            assert body["status"] == "ok"
            assert "X-Request-ID" in res.headers

        for path in ("/ready", "/api/v1/ready"):
            res = client.get(path)
            assert res.status_code == 200
            body = res.json()
            assert body["status"] == "ready"
            assert body["dependencies"]["database"] == "ok"
            assert body["dependencies"]["data_dir"] == "ok"
            assert body["models"]["translation"] == "uninitialized"


def test_cors_allows_dev_chrome_extension_and_blocks_unknown_web_origin(tmp_path: Path) -> None:
    with _make_client(tmp_path, environment="development") as client:
        ext_origin = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        allowed = client.options(
            "/api/v1/health",
            headers={
                "Origin": ext_origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert allowed.status_code == 200
        assert allowed.headers.get("access-control-allow-origin") == ext_origin

        blocked = client.options(
            "/api/v1/health",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert blocked.headers.get("access-control-allow-origin") is None


def test_cors_production_requires_explicit_extension_id(tmp_path: Path) -> None:
    pinned_id = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
    other_origin = "chrome-extension://cccccccccccccccccccccccccccccccc"

    with _make_client(
        tmp_path,
        environment="production",
        allowed_extension_ids=pinned_id,
    ) as client:
        ok_res = client.get(
            "/api/v1/health",
            headers={"Origin": f"chrome-extension://{pinned_id}"},
        )
        assert ok_res.headers.get("access-control-allow-origin") == f"chrome-extension://{pinned_id}"

        denied_res = client.get("/api/v1/health", headers={"Origin": other_origin})
        assert denied_res.headers.get("access-control-allow-origin") is None
