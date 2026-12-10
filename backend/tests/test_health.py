import os

from fastapi.testclient import TestClient

from api.main import API_VERSION, app

client = TestClient(app)


def test_health_returns_ok_and_version():
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": API_VERSION}


def test_health_matches_contract_operation():
    # Same path and operationId as in contracts/openapi.json, so generated web types line up.
    operation = app.openapi()["paths"]["/api/health"]["get"]

    assert operation["operationId"] == "getHealth"
    assert operation["tags"] == ["meta"]


def test_env_file_fills_missing_variables_only(tmp_path, monkeypatch):
    from api.main import load_env_file

    env = tmp_path / ".env"
    env.write_text('# comment\nCC_TEST_A="from file"\nCC_TEST_B=from file\n\n', encoding="utf-8")
    monkeypatch.delenv("CC_TEST_A", raising=False)
    monkeypatch.setenv("CC_TEST_B", "from shell")

    load_env_file(env)

    assert os.environ["CC_TEST_A"] == "from file"
    assert os.environ["CC_TEST_B"] == "from shell"
    monkeypatch.delenv("CC_TEST_A")
