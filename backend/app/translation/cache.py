from collections import OrderedDict
from threading import Lock


class TranslationCache:
    """Thread-safe bounded LRU cache for translated text segments."""

    def __init__(self, max_size: int = 512) -> None:
        self._max_size = max(0, max_size)
        self._store: OrderedDict[tuple[str, str, str, str], str] = OrderedDict()
        self._lock = Lock()

    def get(
        self, text: str, src_lang: str, tgt_lang: str, model_id: str
    ) -> str | None:
        if self._max_size == 0:
            return None
        key = (text, src_lang, tgt_lang, model_id)
        with self._lock:
            value = self._store.get(key)
            if value is not None:
                self._store.move_to_end(key)
            return value

    def set(
        self,
        text: str,
        src_lang: str,
        tgt_lang: str,
        model_id: str,
        translated: str,
    ) -> None:
        if self._max_size == 0:
            return
        key = (text, src_lang, tgt_lang, model_id)
        with self._lock:
            if key in self._store:
                self._store.move_to_end(key)
            self._store[key] = translated
            while len(self._store) > self._max_size:
                self._store.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._store.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._store)
