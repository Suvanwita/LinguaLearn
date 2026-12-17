import importlib
import logging
from threading import Lock
from typing import Callable, Generic, Literal, TypeVar

ModelState = Literal["uninitialized", "ready", "fallback"]
TModel = TypeVar("TModel")

logger = logging.getLogger(__name__)


class LazyModelSlot(Generic[TModel]):
    """Thread-safe lazy initializer for optional heavy ML/NLP dependencies."""

    def __init__(
        self,
        name: str,
        *,
        enabled: bool,
        required_packages: tuple[str, ...],
        loader: Callable[[], TModel],
    ) -> None:
        self.name = name
        self._enabled = enabled
        self._required_packages = required_packages
        self._loader = loader
        self._lock = Lock()
        self._initialized = False
        self._model: TModel | None = None
        self._state: ModelState = "uninitialized"
        self._fallback_reason: str | None = (
            None if enabled else "ML models disabled via ENABLE_ML_MODELS=false."
        )

    def get(self) -> TModel | None:
        """Load the model once on demand; return None when falling back."""
        if self._initialized:
            return self._model

        with self._lock:
            if self._initialized:
                return self._model

            self._initialized = True
            if not self._enabled:
                self._state = "fallback"
                logger.info(
                    "Service '%s' initialized in fallback mode (%s)",
                    self.name,
                    self._fallback_reason,
                )
                return None

            missing = [pkg for pkg in self._required_packages if not _can_import(pkg)]
            if missing:
                self._state = "fallback"
                self._fallback_reason = (
                    f"Optional ML packages not installed: {', '.join(missing)}."
                )
                logger.warning(
                    "Service '%s' falling back because dependencies are missing: %s",
                    self.name,
                    ", ".join(missing),
                )
                return None

            try:
                self._model = self._loader()
                self._state = "ready"
                self._fallback_reason = None
                logger.info("Service '%s' loaded ML runtime successfully.", self.name)
            except Exception as exc:
                self._model = None
                self._state = "fallback"
                self._fallback_reason = f"Model load failed ({type(exc).__name__}): {exc}"
                logger.warning(
                    "Service '%s' model initialization failed; using fallback: %s",
                    self.name,
                    exc,
                )

            return self._model

    @property
    def state(self) -> ModelState:
        return self._state

    @property
    def fallback_reason(self) -> str | None:
        return self._fallback_reason


def _can_import(package_name: str) -> bool:
    try:
        importlib.import_module(package_name)
        return True
    except ImportError:
        return False
