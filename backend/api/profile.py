"""Player profile endpoint (contract v2)."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import WithJsonSchema

from api.deps import SessionDep
from api.schemas import Error, PlayerProfile, TimeClass
from player_profile.service import UnknownPlayer, build_profile

router = APIRouter(prefix="/api", tags=["profile"])


@router.get(
    "/profile",
    operation_id="getProfile",
    summary="Player profile aggregated over imported and analyzed games",
    response_description="OK",
    responses={404: {"model": Error, "description": "Unknown player or no imported games"}},
)
def get_profile(
    session: SessionDep,
    # Optional, but documented as plain values like in the contract (not "or null").
    username: Annotated[str | None, WithJsonSchema({"type": "string"})] = None,
    time_class: Annotated[
        TimeClass | None,
        WithJsonSchema({"type": "string", "enum": ["bullet", "blitz", "rapid", "daily"]}),
        Query(alias="timeClass"),
    ] = None,
) -> PlayerProfile:
    try:
        profile = PlayerProfile(**build_profile(session, username, time_class))
        session.commit()  # reports tagged again on the way (analysis/tags.py) are kept
        return profile
    except UnknownPlayer as error:
        raise HTTPException(404, str(error)) from error
