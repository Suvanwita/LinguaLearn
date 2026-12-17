from functools import lru_cache
from pathlib import Path
import re
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_EXTENSION_ID_RE = re.compile(r"^[a-p]{32}$")
_DEV_EXTENSION_ORIGIN_REGEX = r"^chrome-extension://[a-p]{32}$"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "LinguaLearn API"
    app_version: str = "0.1.0"
    environment: Literal["development", "staging", "production"] = "development"
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    log_format: Literal["json", "console"] = "json"

    data_dir: Path = Path("./data")
    database_path: Path = Path("./data/lingualearn.db")

    enable_ml_models: bool = False
    use_mock_translation: bool = True
    model_cache_dir: Path = Path("./models")
    translation_model_name: str = "ai4bharat/indictrans2-en-indic-dist-200M"
    translation_batch_size: int = Field(default=8, ge=1, le=64)
    translation_max_chunk_chars: int = Field(default=450, ge=100, le=2000)
    translation_max_length: int = Field(default=256, ge=32, le=1024)
    translation_num_beams: int = Field(default=5, ge=1, le=8)
    translation_cache_size: int = Field(default=512, ge=0, le=10000)
    terminology_subject_strategies: dict[str, str] = Field(
        default_factory=lambda: {
            "computer_science": "preserve_english",
            "mathematics": "glossary_translate",
            "physics": "glossary_translate",
        }
    )
    explanation_model_name: str = "google/flan-t5-base"
    embedding_model_name: str = "sentence-transformers/all-MiniLM-L6-v2"
    spacy_model_name: str = "en_core_web_sm"

    allowed_extension_ids: str = ""
    allow_unpinned_dev_extension: bool = True
    allowed_origins: str = "http://localhost:5173"

    @field_validator("data_dir", "database_path", "model_cache_dir")
    @classmethod
    def normalize_paths(cls, value: Path) -> Path:
        return value.expanduser()

    def get_cors_origins(self) -> list[str]:
        """Build the explicit CORS allowlist for extension IDs and local origins."""
        origins: list[str] = []

        for raw_origin in self.allowed_origins.split(","):
            origin = raw_origin.strip().rstrip("/")
            if origin and origin != "*":
                origins.append(origin)

        for raw_id in self.allowed_extension_ids.split(","):
            ext_id = raw_id.strip().lower()
            if not ext_id:
                continue
            if not _EXTENSION_ID_RE.match(ext_id):
                raise ValueError(
                    f"Invalid Chrome extension ID '{ext_id}'. Expected 32 chars in [a-p]."
                )
            origins.append(f"chrome-extension://{ext_id}")

        return list(dict.fromkeys(origins))

    def get_cors_origin_regex(self) -> str | None:
        """Allow unpacked Chrome extensions only in development when no IDs are pinned."""
        if (
            self.environment == "development"
            and self.allow_unpinned_dev_extension
            and not self.allowed_extension_ids.strip()
        ):
            return _DEV_EXTENSION_ORIGIN_REGEX
        return None


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
