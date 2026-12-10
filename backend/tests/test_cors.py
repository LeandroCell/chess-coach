"""The deployed web app may call the local backend; other sites may not read its answers."""

import pytest
from fastapi.testclient import TestClient

from api.main import create_app

PROD = "https://chess-coach-five-beta.vercel.app"
PREVIEW = "https://chess-coach-git-b-puzzles-leandro-5a61.vercel.app"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("CHESS_COACH_CORS_ORIGINS", raising=False)
    monkeypatch.delenv("CHESS_COACH_CORS_ORIGIN_REGEX", raising=False)
    with TestClient(create_app(f"sqlite:///{tmp_path / 'cors.db'}")) as c:
        yield c


def preflight(client, origin, private_network=False):
    headers = {
        "Origin": origin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
    }
    if private_network:
        headers["Access-Control-Request-Private-Network"] = "true"
    return client.options("/api/imports", headers=headers)


@pytest.mark.parametrize("origin", [PROD, PREVIEW])
def test_web_app_origins_are_allowed(client, origin):
    response = client.get("/api/health", headers={"Origin": origin})
    assert response.headers["access-control-allow-origin"] == origin


def test_preflight_allows_post_and_private_network(client):
    response = preflight(client, PROD, private_network=True)
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == PROD
    assert response.headers["access-control-allow-private-network"] == "true"


@pytest.mark.parametrize(
    "origin",
    [
        "https://evil.example",
        "https://chess-coach.vercel.app",  # someone else's project
        "https://chess-coach-x-other-team.vercel.app",
        "https://chess-coach-x-leandro-5a61.vercel.app.evil.example",
    ],
)
def test_other_origins_are_not_allowed(client, origin):
    response = client.get("/api/health", headers={"Origin": origin})
    assert "access-control-allow-origin" not in response.headers
    assert preflight(client, origin).status_code == 400


def test_origins_come_from_the_environment(tmp_path, monkeypatch):
    monkeypatch.setenv("CHESS_COACH_CORS_ORIGINS", "https://mine.example")
    monkeypatch.setenv("CHESS_COACH_CORS_ORIGIN_REGEX", "")
    with TestClient(create_app(f"sqlite:///{tmp_path / 'cors.db'}")) as c:
        assert (
            c.get("/api/health", headers={"Origin": "https://mine.example"}).headers[
                "access-control-allow-origin"
            ]
            == "https://mine.example"
        )
        assert (
            "access-control-allow-origin"
            not in c.get("/api/health", headers={"Origin": PROD}).headers
        )
