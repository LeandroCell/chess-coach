"""Player profile: aggregates a player's imported and analyzed games (contract v2).

Move statistics (phases, motifs, time trouble) come only from analyzed games and only from
the player's own moves. Win/draw/loss counts per opening use all imported games.
"""

from collections import Counter, defaultdict
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from analysis.tags import ERRORS, add_tags
from db.models import Game, ImportRun, Player
from openings.games import opening_dict
from player_profile.records import summarize

PHASES = ("opening", "middlegame", "endgame")


class UnknownPlayer(LookupError):
    pass


def default_username(session: Session) -> str | None:
    """The most recently imported account."""
    return session.scalar(
        select(Player.username).join(ImportRun).order_by(ImportRun.started_at.desc()).limit(1)
    )


def _own_color(game: Game, username: str) -> str:
    return "white" if game.white_username.lower() == username.lower() else "black"


def _outcome(game: Game, color: str) -> str:
    if game.result == "1/2-1/2":
        return "draw"
    won = (game.result == "1-0") == (color == "white")
    return "win" if won else "loss"


def _round(value: float | None) -> float | None:
    return None if value is None else round(value, 1)


@dataclass
class _PhaseCounter:
    moves: int = 0
    inaccuracies: int = 0
    mistakes: int = 0
    blunders: int = 0
    loss_sum: float = 0.0

    def add(self, move: dict) -> None:
        self.moves += 1
        self.loss_sum += move["winPercentLoss"]
        if move["classification"] == "inaccuracy":
            self.inaccuracies += 1
        elif move["classification"] == "mistake":
            self.mistakes += 1
        elif move["classification"] == "blunder":
            self.blunders += 1

    def as_dict(self) -> dict:
        return {
            "moves": self.moves,
            "inaccuracies": self.inaccuracies,
            "mistakes": self.mistakes,
            "blunders": self.blunders,
            "averageWinPercentLoss": _round(self.loss_sum / self.moves) if self.moves else None,
        }


def build_profile(session: Session, username: str | None, time_class: str | None) -> dict:
    """PlayerProfile in contract form; raises UnknownPlayer without games."""
    username = username or default_username(session)
    if username is None:
        raise UnknownPlayer("no imported account")
    query = (
        select(Game)
        .where((Game.white_username == username) | (Game.black_username == username))
        .options(selectinload(Game.analysis))
        .order_by(Game.played_at, Game.id)
    )
    if time_class:
        query = query.where(Game.time_class == time_class)
    games = session.scalars(query).all()
    if not games and session.scalar(select(Player.id).where(Player.username == username)) is None:
        raise UnknownPlayer(f"unknown player: {username}")

    phases = {phase: _PhaseCounter() for phase in PHASES}
    motifs: Counter[str] = Counter()
    history = []
    trouble = {"moves": 0, "errors": 0, "movesOtherwise": 0, "errorsOtherwise": 0}
    openings: dict[tuple, dict] = {}
    opening_accuracy: dict[tuple, list[float]] = defaultdict(list)
    lost_on_time = 0
    played = []

    for game in games:
        color = _own_color(game, username)
        outcome = _outcome(game, color)
        played.append((game, color, outcome))
        if outcome == "loss" and game.termination == "timeout":
            lost_on_time += 1
        key = (game.eco, game.opening_name, color)
        stats = openings.setdefault(
            key,
            {
                "games": 0,
                "win": 0,
                "draw": 0,
                "loss": 0,
                "opening": opening_dict(
                    game.eco, game.opening_name, game.initial_fen, game.opening_line
                ),
            },
        )
        stats["games"] += 1
        stats[outcome] += 1

        if game.analysis is None or game.analysis.status != "done":
            continue
        report = game.analysis.result
        if "phases" not in report:
            report = add_tags(report, game.time_control)
        accuracy = report["accuracy"][color]
        history.append(
            {
                "gameId": game.id,
                "playedAt": game.played_at.isoformat() + "Z",
                "timeClass": game.time_class,
                "color": color,
                "accuracy": accuracy,
            }
        )
        opening_accuracy[key].append(accuracy)
        for move in report["moves"]:
            if move["color"] != color:
                continue
            phases[move["phase"]].add(move)
            if move["classification"] in ERRORS:
                motifs.update(move["missedMotifs"])
        if report["timeTrouble"] is not None:
            for field, value in report["timeTrouble"][color].items():
                trouble[field] += value

    accuracies = [point["accuracy"] for point in history]
    return {
        "username": username,
        "timeClass": time_class,
        "gamesTotal": len(games),
        "gamesAnalyzed": len(history),
        "averageAccuracy": _round(sum(accuracies) / len(accuracies)) if accuracies else None,
        "accuracyHistory": history,
        "phases": {phase: counter.as_dict() for phase, counter in phases.items()},
        "motifs": [
            {"motif": motif, "missed": count}
            for motif, count in sorted(motifs.items(), key=lambda item: (-item[1], item[0]))
        ],
        "openings": [
            {
                "opening": stats["opening"],
                "color": color,
                "games": stats["games"],
                "wins": stats["win"],
                "draws": stats["draw"],
                "losses": stats["loss"],
                "averageAccuracy": _round(
                    sum(opening_accuracy[(eco, name, color)])
                    / len(opening_accuracy[(eco, name, color)])
                )
                if opening_accuracy[(eco, name, color)]
                else None,
            }
            for (eco, name, color), stats in sorted(
                openings.items(), key=lambda item: (-item[1]["games"], str(item[0]))
            )
        ],
        "timeTrouble": {**trouble, "gamesLostOnTime": lost_on_time},
        **summarize(played),
    }
