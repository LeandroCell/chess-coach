"""FastAPI application entry point.

Run locally from backend/: uv run uvicorn api.main:app --reload
"""

import logging
import os
import threading
from collections.abc import Callable
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from alembic import command
from alembic.config import Config
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, WithJsonSchema

from analysis.engine import Engine, SharedEngine
from analysis.jobs import default_engine
from analysis.maia import Maia, default_maia
from analysis.own_engine import default_own_engine
from api import analysis, bot, daily, explain, games, imports, profile, puzzles
from db.session import database_url, make_engine, make_session_factory
from explain.providers import Provider, configured_provider
from importer.chesscom import ChessComClient
from openings.games import name_pending
from openings.theory import run_fill_theory

API_VERSION = "0.1.0"
BACKEND_DIR = Path(__file__).resolve().parent.parent


class Health(BaseModel):
    status: Annotated[Literal["ok"], WithJsonSchema({"type": "string", "enum": ["ok"]})]
    version: str


logger = logging.getLogger(__name__)


def load_env_file(path: Path = BACKEND_DIR / ".env") -> None:
    """Read KEY=VALUE lines from backend/.env; variables already set in the shell win."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key and not key.startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def migrate(db_url: str) -> None:
    """Bring the database to the latest schema, so a fresh checkout just works."""
    config = Config(BACKEND_DIR / "alembic.ini")
    config.set_main_option("sqlalchemy.url", db_url)
    config.attributes["configure_logger"] = False  # keep uvicorn's logging setup
    command.upgrade(config, "head")


# The web app on Vercel runs in the browser and calls this backend on the user's own machine
# (http://127.0.0.1:8000). Only these origins may read the responses: the production domain
# and every preview of the project, whose URLs end in the team slug (unique to the account).
DEFAULT_CORS_ORIGINS = "https://chess-coach-five-beta.vercel.app"
DEFAULT_CORS_ORIGIN_REGEX = r"https://chess-coach-[a-z0-9-]+-leandro-5a61\.vercel\.app"


def add_cors(app: FastAPI) -> None:
    """Allow the deployed web app to call the local backend.

    `CHESS_COACH_CORS_ORIGINS` (comma-separated) and `CHESS_COACH_CORS_ORIGIN_REGEX` replace
    the defaults; an empty value switches that part off. `allow_private_network` answers
    Chrome's preflight for requests from a public site to 127.0.0.1.
    """
    origins = os.environ.get("CHESS_COACH_CORS_ORIGINS", DEFAULT_CORS_ORIGINS)
    regex = os.environ.get("CHESS_COACH_CORS_ORIGIN_REGEX", DEFAULT_CORS_ORIGIN_REGEX)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in origins.split(",") if o.strip()],
        allow_origin_regex=regex or None,
        allow_methods=["*"],
        allow_headers=["*"],
        allow_private_network=True,
    )


def name_openings(session_factory, engine_factory: Callable[[], Engine] | None = None) -> None:
    """Name older games, then compute missing theory lines (openings/theory.py)."""
    try:
        with session_factory() as session:
            named = name_pending(session)
            session.commit()
        if named:
            logger.info("named the openings of %d games", named)
    except Exception:
        logger.exception("naming openings failed")
    if engine_factory is not None:
        run_fill_theory(session_factory, engine_factory)


def create_app(
    db_url: str | None = None,
    client_factory: Callable[[], ChessComClient] = ChessComClient,
    engine_factory: Callable[[], Engine] = default_engine,
    explain_provider_factory: Callable[[], Provider] = configured_provider,
    maia_factory: Callable[[], Maia] = default_maia,
    own_engine_factory: Callable[[], Engine] = default_own_engine,
) -> FastAPI:
    """Tests pass their own database URL, a Chess.com client without network, a fake
    engine and a fake language model."""
    load_env_file()
    db_url = db_url or database_url()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        migrate(db_url)
        engine = make_engine(db_url)
        app.state.session_factory = make_session_factory(engine)
        # Name openings of games imported before the opening book and continue the named
        # lines with Stockfish (in the background: the book takes about two seconds to load,
        # the theory a few seconds per opening the first time).
        threading.Thread(
            target=name_openings, args=(app.state.session_factory, engine_factory), daemon=True
        ).start()
        app.state.client_factory = client_factory
        app.state.engine_factory = engine_factory
        app.state.explain_provider_factory = explain_provider_factory
        app.state.quick_engine = SharedEngine(engine_factory)
        # Own process for the bot, so its strength options never touch the evaluations.
        app.state.bot_engine = SharedEngine(engine_factory)
        # Maia (Lc0) for human-like bot moves; missing Lc0 or nets means Stockfish only.
        app.state.maia = SharedEngine(maia_factory)
        # Our own Rust engine (engine/) as a further opponent; missing OWN_ENGINE_PATH: off.
        app.state.own_engine = SharedEngine(own_engine_factory)
        yield
        app.state.own_engine.close()
        app.state.maia.close()
        app.state.quick_engine.close()
        app.state.bot_engine.close()
        engine.dispose()

    app = FastAPI(title="Chess Coach API", version=API_VERSION, lifespan=lifespan)
    add_cors(app)

    @app.get(
        "/api/health",
        tags=["meta"],
        operation_id="getHealth",
        summary="Health check",
        response_description="OK",
    )
    def get_health() -> Health:
        return Health(status="ok", version=API_VERSION)

    app.include_router(imports.router)
    app.include_router(games.router)
    app.include_router(analysis.router)
    app.include_router(puzzles.router)
    app.include_router(profile.router)
    app.include_router(bot.router)
    app.include_router(daily.router)
    app.include_router(explain.router)
    return app


app = create_app()
