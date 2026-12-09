from datetime import UTC, datetime

import httpx2
import pytest

from importer.cache import ArchiveCache
from importer.chesscom import ArchiveMonth, ChessComClient, ChessComError, build_user_agent

BASE = "https://api.chess.com/pub/player/aicev2/games"
NOW = datetime(2026, 12, 9, 12, 0, tzinfo=UTC)
ARCHIVES = {"archives": [f"{BASE}/2026/12", f"{BASE}/2026/10", f"{BASE}/2026/11"]}


class FakeChessCom:
    """Serves canned responses and records every request (no real network)."""

    def __init__(self) -> None:
        self.requests: list[httpx2.Request] = []
        self.responses: dict[str, list[httpx2.Response]] = {}

    def add(self, path: str, *responses: httpx2.Response) -> None:
        self.responses.setdefault(f"{BASE}{path}", []).extend(responses)

    def handler(self, request: httpx2.Request) -> httpx2.Response:
        self.requests.append(request)
        queue = self.responses.get(str(request.url))
        if not queue:
            return httpx2.Response(404)
        return queue.pop(0) if len(queue) > 1 else queue[0]

    def paths(self) -> list[str]:
        return [str(r.url).removeprefix(BASE) for r in self.requests]


def games(*ids: str) -> dict:
    return {"games": [{"url": f"https://www.chess.com/game/live/{i}"} for i in ids]}


@pytest.fixture
def fake() -> FakeChessCom:
    return FakeChessCom()


def make_client(fake, tmp_path, now=NOW, sleep=None) -> ChessComClient:
    return ChessComClient(
        cache=ArchiveCache(tmp_path),
        http=httpx2.Client(transport=httpx2.MockTransport(fake.handler)),
        sleep=sleep or (lambda _seconds: None),
        now=lambda: now,
    )


def test_archive_months_are_sorted(fake, tmp_path):
    fake.add("/archives", httpx2.Response(200, json=ARCHIVES))

    months = make_client(fake, tmp_path).archive_months("aicev2")

    assert [m.key for m in months] == ["2026-10", "2026-11", "2026-12"]


def test_username_is_lowercased_in_url(fake, tmp_path):
    fake.add("/archives", httpx2.Response(200, json={"archives": []}))

    make_client(fake, tmp_path).archive_months("AiceV2")

    assert fake.paths() == ["/archives"]


def test_iter_loads_months_in_order_from_since(fake, tmp_path):
    fake.add("/archives", httpx2.Response(200, json=ARCHIVES))
    fake.add("/2026/11", httpx2.Response(200, json=games("1", "2")))
    fake.add("/2026/12", httpx2.Response(200, json=games("3")))

    result = list(make_client(fake, tmp_path).iter_month_games("aicev2", since="2026-11"))

    assert [(m.key, len(g)) for m, g in result] == [("2026-11", 2), ("2026-12", 1)]
    assert fake.paths() == ["/archives", "/2026/11", "/2026/12"]


def test_completed_month_is_served_from_cache(fake, tmp_path):
    fake.add("/2026/10", httpx2.Response(200, json=games("1")))
    client = make_client(fake, tmp_path)

    first = client.month_games("aicev2", ArchiveMonth(2026, 10))
    second = client.month_games("aicev2", ArchiveMonth(2026, 10))

    assert first == second == games("1")["games"]
    assert fake.paths() == ["/2026/10"]


def test_current_month_is_revalidated_with_etag(fake, tmp_path):
    fake.add(
        "/2026/12",
        httpx2.Response(200, json=games("1"), headers={"ETag": '"v1"'}),
        httpx2.Response(304),
    )
    client = make_client(fake, tmp_path)

    client.month_games("aicev2", ArchiveMonth(2026, 12))
    again = client.month_games("aicev2", ArchiveMonth(2026, 12))

    assert again == games("1")["games"]
    assert fake.requests[1].headers["If-None-Match"] == '"v1"'


def test_month_cached_while_running_is_refetched_after_it_ends(fake, tmp_path):
    fake.add(
        "/2026/12",
        httpx2.Response(200, json=games("1")),
        httpx2.Response(200, json=games("1", "2")),
    )
    make_client(fake, tmp_path).month_games("aicev2", ArchiveMonth(2026, 12))

    later = make_client(fake, tmp_path, now=datetime(2027, 1, 5, tzinfo=UTC))
    assert len(later.month_games("aicev2", ArchiveMonth(2026, 12))) == 2
    # Now fetched after the month ended (plus margin): final, no further request.
    assert len(later.month_games("aicev2", ArchiveMonth(2026, 12))) == 2
    assert len(fake.requests) == 2


def test_rate_limit_is_retried_after_waiting(fake, tmp_path):
    waits: list[float] = []
    fake.add(
        "/archives",
        httpx2.Response(429, headers={"Retry-After": "7"}),
        httpx2.Response(200, json=ARCHIVES),
    )

    months = make_client(fake, tmp_path, sleep=waits.append).archive_months("aicev2")

    assert len(months) == 3
    assert waits == [7.0]


def test_unknown_player_raises(fake, tmp_path):
    with pytest.raises(ChessComError) as error:
        make_client(fake, tmp_path).archive_months("nobody")

    assert error.value.status_code == 404


def test_user_agent_is_sent(fake, tmp_path, monkeypatch):
    monkeypatch.delenv("CHESS_COACH_CONTACT", raising=False)
    fake.add("/archives", httpx2.Response(200, json={"archives": []}))

    make_client(fake, tmp_path).archive_months("aicev2")

    assert fake.requests[0].headers["User-Agent"].startswith("chess-coach/")


def test_user_agent_includes_contact_when_configured():
    assert build_user_agent("me@example.org").endswith(
        "(private hobby project; contact: me@example.org)"
    )
