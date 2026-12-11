"""Compare the OpenAPI schema FastAPI generates with contracts/openapi.json.

Only endpoints the backend already implements are compared; the contract also describes
later phases (profile, daily tasks). The comparison is semantic: $refs are resolved, allOf is
merged, and titles/descriptions are ignored, so pure formatting differences do not count.
"""

import json
from pathlib import Path

import pytest

from api.main import app

CONTRACT = json.loads(
    (Path(__file__).resolve().parents[2] / "contracts" / "openapi.json").read_text(encoding="utf-8")
)
GENERATED = app.openapi()

IGNORED_KEYS = {"title", "description"}


def normalize(node, doc):
    """Resolve $refs and allOf, drop titles/descriptions, sort `required`."""
    if isinstance(node, list):
        return [normalize(item, doc) for item in node]
    if not isinstance(node, dict):
        return node
    if "$ref" in node:
        name = node["$ref"].removeprefix("#/components/schemas/")
        return normalize(doc["components"]["schemas"][name], doc)
    if "allOf" in node:
        merged = {"type": "object", "properties": {}, "required": []}
        for part in normalize(node["allOf"], doc):
            merged["properties"] |= part.get("properties", {})
            merged["required"] += part.get("required", [])
        return normalize(merged, doc)
    result = {k: normalize(v, doc) for k, v in node.items() if k not in IGNORED_KEYS}
    if isinstance(result.get("required"), list):
        result["required"] = sorted(result["required"])
    return result


def operation_view(operation: dict, doc: dict) -> dict:
    return {
        "operationId": operation.get("operationId"),
        "tags": operation.get("tags"),
        "summary": operation.get("summary"),
        "parameters": {
            p["name"]: normalize({k: v for k, v in p.items() if k != "name"}, doc)
            for p in operation.get("parameters", [])
        },
        "requestBody": normalize(operation.get("requestBody"), doc),
        "responses": {
            code: normalize(response, doc) | {"description": response.get("description")}
            for code, response in operation["responses"].items()
        },
    }


OPERATIONS = [(path, method) for path, methods in GENERATED["paths"].items() for method in methods]


@pytest.mark.parametrize(("path", "method"), OPERATIONS)
def test_operation_matches_contract(path, method):
    contract = CONTRACT["paths"].get(path, {}).get(method)
    assert contract is not None, f"{method.upper()} {path} is not in the contract"

    generated = operation_view(GENERATED["paths"][path][method], GENERATED)

    assert generated == operation_view(contract, CONTRACT)


def test_every_contract_operation_of_phase_1_is_implemented():
    phase_1 = ["/api/health", "/api/imports", "/api/imports/{importId}", "/api/games"]
    phase_1 += ["/api/games/{gameId}"]

    assert all(path in GENERATED["paths"] for path in phase_1)


def test_every_contract_operation_of_phase_2_is_implemented():
    phase_2 = ["/api/games/{gameId}/analysis", "/api/games/{gameId}/analysis/status"]
    phase_2 += ["/api/evaluate"]

    for path in phase_2:
        assert set(GENERATED["paths"][path]) == set(CONTRACT["paths"][path])


def test_every_contract_operation_of_phase_3_is_implemented():
    phase_3 = ["/api/puzzles/next", "/api/puzzles/{puzzleId}/attempt", "/api/puzzles/rating"]

    for path in phase_3:
        assert set(GENERATED["paths"][path]) == set(CONTRACT["paths"][path])


def test_every_contract_operation_of_phase_4_is_implemented():
    assert set(GENERATED["paths"]["/api/profile"]) == set(CONTRACT["paths"]["/api/profile"])


def test_bot_move_of_contract_v2_1_is_implemented():
    assert set(GENERATED["paths"]["/api/bot/move"]) == set(CONTRACT["paths"]["/api/bot/move"])


def test_daily_plan_of_phase_5_is_implemented():
    assert set(GENERATED["paths"]["/api/daily"]) == set(CONTRACT["paths"]["/api/daily"])


def test_explanation_of_phase_5_is_implemented():
    path = "/api/games/{gameId}/moves/{ply}/explanation"
    assert set(GENERATED["paths"][path]) == set(CONTRACT["paths"][path])


def test_puzzle_history_of_issues_79_and_80_is_implemented():
    for path in ("/api/puzzles/history", "/api/puzzles/{puzzleId}/give-up"):
        assert set(GENERATED["paths"][path]) == set(CONTRACT["paths"][path])
