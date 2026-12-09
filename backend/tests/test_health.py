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
