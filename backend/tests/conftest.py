import pytest
from sqlalchemy.orm import Session

from db.models import Base
from db.session import make_engine, make_session_factory


@pytest.fixture
def session(tmp_path) -> Session:
    engine = make_engine(f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    Base.metadata.create_all(engine)
    with make_session_factory(engine)() as session:
        yield session
    engine.dispose()


@pytest.fixture(autouse=True)
def no_auto_analysis(monkeypatch):
    """Imports in tests do not analyse games on their own; test_auto_analysis turns it on."""
    monkeypatch.setenv("CHESS_COACH_AUTO_ANALYZE", "0")


@pytest.fixture(autouse=True)
def no_opening_theory(monkeypatch):
    """No Stockfish continuation of opening lines in the background; test_openings turns it
    on where needed."""
    monkeypatch.setenv("CHESS_COACH_OPENING_THEORY", "0")


@pytest.fixture(autouse=True)
def no_language_model(monkeypatch):
    """Tests never call a real language model, even if backend/.env configures one (an
    empty value wins over .env, see api.main.load_env_file)."""
    monkeypatch.setenv("CHESS_COACH_EXPLAIN_PROVIDER", "")


@pytest.fixture(autouse=True)
def no_maia(monkeypatch):
    """Bot tests use Stockfish (the fake engine) unless they set up Maia themselves, even if
    backend/.env points to a real Lc0."""
    monkeypatch.setenv("LC0_PATH", "")


@pytest.fixture(autouse=True)
def no_own_engine(monkeypatch):
    """Our own Rust engine stays off unless a test sets it up, even if backend/.env
    points to a build of it."""
    monkeypatch.setenv("OWN_ENGINE_PATH", "")


@pytest.fixture(autouse=True)
def no_opening_book(monkeypatch, tmp_path_factory):
    """Tests name openings only with their own small book, even if backend/data/openings
    holds the downloaded one."""
    monkeypatch.setenv("CHESS_COACH_OPENINGS_DIR", str(tmp_path_factory.mktemp("no-book")))
