"""File cache for Chess.com API responses.

One JSON file per URL we fetch, below backend/data/cache/chesscom/ (ignored by git):
    <username>/archives.json   the list of monthly archives
    <username>/<YYYY-MM>.json  the games of one month

Each entry keeps the ETag/Last-Modified headers, so a refetch can ask the server
"changed since?" and get a cheap 304 instead of the full month again.
"""

import json
from dataclasses import asdict, dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

DEFAULT_CACHE_DIR = Path(__file__).resolve().parent.parent / "data" / "cache" / "chesscom"


@dataclass
class CacheEntry:
    body: Any
    fetched_at: datetime
    etag: str | None = None
    last_modified: str | None = None


class ArchiveCache:
    def __init__(self, root: Path = DEFAULT_CACHE_DIR) -> None:
        self.root = root

    def load(self, username: str, name: str) -> CacheEntry | None:
        path = self._path(username, name)
        if not path.exists():
            return None
        data = json.loads(path.read_text(encoding="utf-8"))
        data["fetched_at"] = datetime.fromisoformat(data["fetched_at"])
        return CacheEntry(**data)

    def save(self, username: str, name: str, entry: CacheEntry) -> None:
        path = self._path(username, name)
        path.parent.mkdir(parents=True, exist_ok=True)
        data = asdict(entry) | {"fetched_at": entry.fetched_at.isoformat()}
        # Write to a temp file first, so an interrupted import never leaves half a file.
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        tmp.replace(path)

    def _path(self, username: str, name: str) -> Path:
        return self.root / username.lower() / f"{name}.json"
