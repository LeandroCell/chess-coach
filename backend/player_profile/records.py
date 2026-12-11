"""Rating history, results, streaks, records and opening families for the profile (#81).

All from the imported games (no analysis needed), oldest first, from the player's view.
"""

from db.models import Game

FAMILY_ENDINGS = {
    "Opening",
    "Defense",
    "Defence",
    "Game",
    "Gambit",
    "Countergambit",
    "Attack",
    "System",
}


def opening_family(name: str | None) -> str | None:
    """'Italian Game: Two Knights' or 'Sicilian Defense Najdorf Variation' -> the family.

    Names from the Chess.com URL slug have no colon, so the family ends at the first word
    like Opening, Defense or Game. Without such a word the whole name is the family.
    """
    if not name:
        return None
    if ":" in name:
        return name.split(":", 1)[0].strip()
    words = name.split()
    for index, word in enumerate(words):
        if word in FAMILY_ENDINGS:
            return " ".join(words[: index + 1])
    return name


def own_moves(game: Game, color: str) -> int:
    """Moves the player made (White moves first from the usual start)."""
    return (game.ply_count + 1) // 2 if color == "white" else game.ply_count // 2


def _counts() -> dict:
    return {"wins": 0, "draws": 0, "losses": 0}


def _add(counts: dict, outcome: str) -> None:
    counts[{"win": "wins", "draw": "draws", "loss": "losses"}[outcome]] += 1


def _played_at(game: Game) -> str:
    return game.played_at.isoformat() + "Z"


def summarize(games: list[tuple[Game, str, str]]) -> dict:
    """(game, own color, outcome) in playing order -> the #81 profile fields."""
    rating_history = []
    total, by_color, by_time_class = _counts(), {"white": _counts(), "black": _counts()}, {}
    longest = current = wins_after_loss = 0
    previous = None
    highest = strongest = fastest_mate = longest_game = None
    families: dict[str, dict] = {}

    for game, color, outcome in games:
        own = game.white_rating if color == "white" else game.black_rating
        opponent_rating = game.black_rating if color == "white" else game.white_rating
        if own is not None:
            rating_history.append(
                {
                    "gameId": game.id,
                    "playedAt": _played_at(game),
                    "timeClass": game.time_class,
                    "rating": own,
                }
            )
            if highest is None or own > highest["rating"]:
                highest = {
                    "gameId": game.id,
                    "playedAt": _played_at(game),
                    "timeClass": game.time_class,
                    "rating": own,
                }

        _add(total, outcome)
        _add(by_color[color], outcome)
        _add(by_time_class.setdefault(game.time_class, _counts()), outcome)

        if outcome == "win":
            current += 1
            longest = max(longest, current)
            if previous == "loss":
                wins_after_loss += 1
            if opponent_rating is not None and (
                strongest is None or opponent_rating > strongest["rating"]
            ):
                strongest = {
                    "gameId": game.id,
                    "playedAt": _played_at(game),
                    "opponent": game.black_username if color == "white" else game.white_username,
                    "rating": opponent_rating,
                }
            if game.termination == "checkmate":
                moves = own_moves(game, color)
                if fastest_mate is None or moves < fastest_mate["moves"]:
                    fastest_mate = {"gameId": game.id, "playedAt": _played_at(game), "moves": moves}
        else:
            current = 0
        previous = outcome

        moves = (game.ply_count + 1) // 2
        if longest_game is None or moves > longest_game["moves"]:
            longest_game = {"gameId": game.id, "playedAt": _played_at(game), "moves": moves}

        family = opening_family(game.opening_name)
        if family:
            stats = families.setdefault(family, {"family": family, "games": 0, **_counts()})
            stats["games"] += 1
            _add(stats, outcome)

    return {
        "ratingHistory": rating_history,
        "results": {
            "total": total,
            "white": by_color["white"],
            "black": by_color["black"],
            "byTimeClass": [
                {"timeClass": time_class, **counts}
                for time_class, counts in sorted(by_time_class.items())
            ],
        },
        "streaks": {
            "longestWinStreak": longest,
            "currentWinStreak": current,
            "winsAfterLoss": wins_after_loss,
        },
        "records": {
            "highestRating": highest,
            "strongestOpponentBeaten": strongest,
            "fastestMate": fastest_mate,
            "longestGame": longest_game,
        },
        "openingFamilies": sorted(
            families.values(), key=lambda stats: (-stats["games"], stats["family"])
        ),
    }
