from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator


def init_database(db_path: Path) -> None:
    """Ensure the SQLite database directory and baseline schema exist."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db_path) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS study_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source_url TEXT,
                page_title TEXT,
                target_language TEXT NOT NULL,
                word_count INTEGER NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.commit()


@contextmanager
def get_db_connection(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Yield a SQLite connection configured with Row factory."""
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def check_database_health(db_path: Path) -> bool:
    """Verify SQLite is reachable and responds to a trivial query."""
    with get_db_connection(db_path) as conn:
        row = conn.execute("SELECT 1 AS ok;").fetchone()
        return bool(row and row["ok"] == 1)
