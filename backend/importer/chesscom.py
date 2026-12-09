"""Client for the Chess.com Published-Data API (public, read-only).

Rules from https://www.chess.com/news/view/published-data-api (checked 2026-12-09):
- Serial requests are never rate limited; parallel ones may get "429 Too Many Requests".
  So this client only ever has one request in flight and loads months one after another.
- A recognizable User-Agent with contact information lets Chess.com reach us before blocking.
- Responses carry ETag/Last-Modified; conditional requests get "304 Not Modified".
- Data refreshes at most every 12-24 hours (the page states both).
"""

import os
import re
import threading
import time
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx2

from importer.cache import ArchiveCache, CacheEntry

BASE_URL = "https://api.chess.com/pub"
CLIENT_VERSION = "0.1.0"

# A month's archive can still change shortly after the month ends (late games, the API's
# 12-24 h refresh). Only after this margin do we treat a cached month as final.
FINAL_AFTER = timedelta(days=2)
MAX_RETRIES = 3
DEFAULT_RETRY_SECONDS = 5.0

# Shared by all clients in this process: at most one request to Chess.com is in flight,
# even when two imports run at the same time.
_REQUEST_LOCK = threading.Lock()

_ARCHIVE_URL = re.compile(r"/games/(\d{4})/(\d{2})$")


class ChessComError(Exception):
    def __init__(self, url: str, status_code: int) -> None:
        super().__init__(f"Chess.com returned {status_code} for {url}")
        self.url = url
        self.status_code = status_code


@dataclass(frozen=True, order=True)
class ArchiveMonth:
    year: int
    month: int

    @property
    def key(self) -> str:
        return f"{self.year:04d}-{self.month:02d}"

    def end(self) -> datetime:
        """Start of the following month (UTC), i.e. when this month's games are complete."""
        if self.month == 12:
            return datetime(self.year + 1, 1, 1, tzinfo=UTC)
        return datetime(self.year, self.month + 1, 1, tzinfo=UTC)

    @classmethod
    def parse(cls, key: str) -> "ArchiveMonth":
        """Parse "YYYY-MM", the format of ImportRequest.since in the contract."""
        year, month = key.split("-")
        return cls(int(year), int(month))


def build_user_agent(contact: str | None = None) -> str:
    """Contact comes from CHESS_COACH_CONTACT (in .env), so no address is hard-coded."""
    contact = contact if contact is not None else os.environ.get("CHESS_COACH_CONTACT")
    details = "private hobby project"
    if contact:
        details += f"; contact: {contact}"
    return f"chess-coach/{CLIENT_VERSION} ({details})"


class ChessComClient:
    def __init__(
        self,
        cache: ArchiveCache | None = None,
        http: httpx2.Client | None = None,
        sleep: Callable[[float], None] = time.sleep,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self.cache = cache or ArchiveCache()
        self.http = http or httpx2.Client(timeout=30.0)
        self.http.headers["User-Agent"] = build_user_agent()
        self._sleep = sleep
        self._now = now

    def __enter__(self) -> "ChessComClient":
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.http.close()

    def archive_months(self, username: str) -> list[ArchiveMonth]:
        """All months in which the player has games, oldest first."""
        user = username.lower()
        body = self._get_json(f"{BASE_URL}/player/{user}/games/archives", user, "archives")
        months = []
        for url in body["archives"]:
            match = _ARCHIVE_URL.search(url)
            if match:
                months.append(ArchiveMonth(int(match[1]), int(match[2])))
        return sorted(months)

    def month_games(self, username: str, month: ArchiveMonth) -> list[dict[str, Any]]:
        """Raw game objects of one month, as the API returns them (oldest first)."""
        user = username.lower()
        url = f"{BASE_URL}/player/{user}/games/{month.year:04d}/{month.month:02d}"
        return self._get_json(url, user, month.key, final_after=month.end() + FINAL_AFTER)["games"]

    def iter_month_games(
        self, username: str, since: str | None = None
    ) -> Iterator[tuple[ArchiveMonth, list[dict[str, Any]]]]:
        """Load the months one after another (never in parallel), optionally from `since` on."""
        months = self.archive_months(username)
        if since:
            first = ArchiveMonth.parse(since)
            months = [month for month in months if month >= first]
        for month in months:
            yield month, self.month_games(username, month)

    def _get_json(
        self, url: str, username: str, name: str, final_after: datetime | None = None
    ) -> Any:
        cached = self.cache.load(username, name)
        # A month fetched after it was complete never changes again: no request needed.
        if cached and final_after and cached.fetched_at >= final_after:
            return cached.body

        headers = {}
        if cached and cached.etag:
            headers["If-None-Match"] = cached.etag
        if cached and cached.last_modified:
            headers["If-Modified-Since"] = cached.last_modified

        response = self._request(url, headers)
        if response.status_code == 304 and cached:
            body = cached.body
        elif response.status_code == 200:
            body = response.json()
        else:
            raise ChessComError(url, response.status_code)

        self.cache.save(
            username,
            name,
            CacheEntry(
                body=body,
                fetched_at=self._now(),
                # A 304 may omit the headers; then the cached ones stay valid.
                etag=response.headers.get("ETag") or (cached and cached.etag),
                last_modified=response.headers.get("Last-Modified")
                or (cached and cached.last_modified),
            ),
        )
        return body

    def _request(self, url: str, headers: dict[str, str]) -> httpx2.Response:
        for attempt in range(MAX_RETRIES + 1):
            with _REQUEST_LOCK:
                response = self.http.get(url, headers=headers)
            if response.status_code != 429 or attempt == MAX_RETRIES:
                return response
            self._sleep(_retry_seconds(response, attempt))
        raise AssertionError("unreachable")


def _retry_seconds(response: httpx2.Response, attempt: int) -> float:
    retry_after = response.headers.get("Retry-After", "")
    if retry_after.isdigit():
        return float(retry_after)
    return DEFAULT_RETRY_SECONDS * 2**attempt
