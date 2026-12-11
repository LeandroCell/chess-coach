from datetime import UTC
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, HTTPException, Path, Request

from analysis.auto import analyze_after_import
from api.deps import SessionDep
from api.schemas import Error, ImportJob, ImportRequest
from db.models import ImportRun
from importer.chesscom import ChessComError
from importer.jobs import create_import, run_import
from openings.theory import run_fill_theory

router = APIRouter(prefix="/api/imports", tags=["imports"])


def to_import_job(run: ImportRun) -> ImportJob:
    return ImportJob(
        id=str(run.id),
        username=run.player.username,
        status=run.status,
        archives_total=run.archives_total,
        archives_done=run.archives_done,
        games_imported=run.games_imported,
        error=run.error,
        started_at=run.started_at.replace(tzinfo=UTC),
        finished_at=run.finished_at.replace(tzinfo=UTC) if run.finished_at else None,
    )


@router.post(
    "",
    operation_id="startImport",
    summary="Start a Chess.com import (archives fetched sequentially in the background)",
    status_code=202,
    response_description="Accepted",
    responses={404: {"model": Error, "description": "Chess.com user not found"}},
)
def start_import(
    body: ImportRequest,
    request: Request,
    background: BackgroundTasks,
    session: SessionDep,
) -> ImportJob:
    state = request.app.state
    try:
        with state.client_factory() as client:
            run, months = create_import(session, client, body.username, body.since)
    except ChessComError as error:
        if error.status_code == 404:
            raise HTTPException(404, f"Chess.com user '{body.username}' not found") from error
        raise HTTPException(502, f"Chess.com request failed ({error.status_code})") from error
    # Runs after the response is sent; the client polls GET /api/imports/{id}.
    background.add_task(run_import, state.session_factory, state.client_factory, run.id, months)
    # Then continue the newly named opening lines with Stockfish (issue #73).
    background.add_task(run_fill_theory, state.session_factory, state.engine_factory)
    # Then analyse the newest unanalysed games of this player (issue #38), one at a time.
    background.add_task(analyze_after_import, state.session_factory, state.engine_factory, run.id)
    return to_import_job(run)


@router.get(
    "/{importId}",
    operation_id="getImport",
    summary="Get import job status",
    response_description="OK",
    responses={404: {"model": Error, "description": "Not found"}},
)
def get_import(session: SessionDep, import_id: Annotated[str, Path(alias="importId")]) -> ImportJob:
    run = session.get(ImportRun, int(import_id)) if import_id.isdigit() else None
    if run is None:
        raise HTTPException(404, "Import not found")
    return to_import_job(run)
