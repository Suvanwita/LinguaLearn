from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace

from fastapi.testclient import TestClient
import pytest

from app.concepts.eduterm import EduTermService
from app.core.config import Settings
from app.main import create_app
from app.schemas.terminology import TermExtractRequest

_REPO_DATA_DIR = Path(__file__).resolve().parents[1] / "data"


def _settings(tmp_path: Path, **overrides) -> Settings:
    return Settings(
        data_dir=_REPO_DATA_DIR,
        database_path=tmp_path / "test.db",
        **overrides,
    )


def test_eduterm_prompt_example_extracts_expected_cs_terms(tmp_path: Path) -> None:
    service = EduTermService(_settings(tmp_path, enable_ml_models=False))
    text = "Normalization reduces redundancy in a relational database."
    result = service.extract(TermExtractRequest(text=text))

    assert result.detected_subject == "computer_science"
    extracted_names = {item.term for item in result.terms}
    assert {"Normalization", "Redundancy", "Relational database"}.issubset(
        extracted_names
    )

    for item in result.terms:
        assert item.subject == "computer_science"
        assert item.definition
        assert item.bengali_definition
        assert item.hindi_definition
        assert item.context == text
        assert 0.55 <= item.confidence <= 0.99

    assert "Normalization" in result.protected_terms
    assert "Relational database" in result.protected_terms


def test_eduterm_avoids_ordinary_and_uncontextualized_words(tmp_path: Path) -> None:
    service = EduTermService(_settings(tmp_path, enable_ml_models=False))

    non_tech = service.extract(
        TermExtractRequest(
            text="The manager reduced redundancy in the daily office schedule."
        )
    )
    assert non_tech.detected_subject is None
    assert non_tech.terms == []

    ambiguous_everyday = service.extract(
        TermExtractRequest(
            text="Please set the book on the table and turn off the power."
        )
    )
    assert ambiguous_everyday.terms == []


def test_eduterm_detects_mathematics_and_physics_subjects(tmp_path: Path) -> None:
    service = EduTermService(_settings(tmp_path, enable_ml_models=False))

    math_res = service.extract(
        TermExtractRequest(
            text="An eigenvalue scales an eigenvector under a linear matrix transformation."
        )
    )
    assert math_res.detected_subject == "mathematics"
    math_terms = {t.term for t in math_res.terms}
    assert "Eigenvalue" in math_terms
    assert "Matrix" in math_terms

    phys_res = service.extract(
        TermExtractRequest(
            text="Kinetic energy and momentum are conserved in elastic collisions, while electric field exerts force on charge."
        )
    )
    assert phys_res.detected_subject == "physics"
    phys_terms = {t.term for t in phys_res.terms}
    assert {"Kinetic energy", "Momentum", "Field"}.issubset(phys_terms)


def test_eduterm_spacy_noun_chunk_extraction_when_enabled(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    class FakeDoc:
        def __init__(self, _text: str) -> None:
            self.noun_chunks = [
                SimpleNamespace(text="Relational database"),
                SimpleNamespace(text="ACID"),
                SimpleNamespace(text="the daily chores"),
            ]

    fake_spacy = ModuleType("spacy")
    fake_spacy.load = lambda _name: (lambda text: FakeDoc(text))
    monkeypatch.setitem(sys.modules, "spacy", fake_spacy)

    service = EduTermService(_settings(tmp_path, enable_ml_models=True))
    result = service.extract(
        TermExtractRequest(
            text="Relational database transactions guarantee ACID properties during SQL queries."
        )
    )

    assert result.nlp_mode == "spacy"
    names = {t.term for t in result.terms}
    assert "Relational database" in names
    assert "ACID" in names
    assert "daily chores" not in {n.lower() for n in names}


def test_terms_extract_endpoint_and_translation_protection(tmp_path: Path) -> None:
    app = create_app(_settings(tmp_path, enable_ml_models=False))
    with TestClient(app) as client:
        terms_res = client.post(
            "/api/v1/terms/extract",
            json={"text": "Normalization reduces redundancy in a relational database."},
        )
        assert terms_res.status_code == 200
        terms_body = terms_res.json()
        assert terms_body["detected_subject"] == "computer_science"
        assert "Normalization" in terms_body["protected_terms"]

        trans_res = client.post(
            "/api/v1/translate",
            json={
                "text": "Normalization reduces redundancy in a relational database.",
                "target_language": "bn",
                "preserve_terms": True,
            },
        )
        assert trans_res.status_code == 200
        assert "Normalization" in trans_res.json()["protected_terms"]
        assert "Relational database" in trans_res.json()["protected_terms"]
