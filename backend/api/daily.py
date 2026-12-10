"""Daily plan endpoint: today's training tasks."""

from fastapi import APIRouter

from api.deps import SessionDep
from api.schemas import DailyPlan
from player_profile.daily import build_daily

router = APIRouter(prefix="/api", tags=["daily"])


@router.get(
    "/daily",
    operation_id="getDailyPlan",
    summary="Today's training tasks: due own mistakes, weakest motif, rated puzzles",
    response_description="OK",
)
def get_daily(session: SessionDep) -> DailyPlan:
    plan = build_daily(session)
    session.commit()  # own-game puzzles created from new analyses
    return DailyPlan(**plan)
