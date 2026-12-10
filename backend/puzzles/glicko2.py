"""Glicko-2 rating update for one game (here: one puzzle) per rating period.

Follows Mark Glickman, "Example of the Glicko-2 system" (2013), steps 1-8, including the
Illinois algorithm for the new volatility. Parameter choices are in docs/decisions.md.
"""

import math
from dataclasses import dataclass

SCALE = 173.7178
TAU = 0.5
MIN_DEVIATION = 50.0
EPSILON = 0.000001


@dataclass(frozen=True)
class Rating:
    rating: float
    deviation: float
    volatility: float


def _g(phi: float) -> float:
    return 1 / math.sqrt(1 + 3 * phi**2 / math.pi**2)


def _expected(mu: float, mu_j: float, phi_j: float) -> float:
    return 1 / (1 + math.exp(-_g(phi_j) * (mu - mu_j)))


def _new_volatility(phi: float, sigma: float, delta: float, v: float, tau: float) -> float:
    a = math.log(sigma**2)

    def f(x: float) -> float:
        ex = math.exp(x)
        return ex * (delta**2 - phi**2 - v - ex) / (2 * (phi**2 + v + ex) ** 2) - (x - a) / tau**2

    big_a = a
    if delta**2 > phi**2 + v:
        big_b = math.log(delta**2 - phi**2 - v)
    else:
        k = 1
        while f(a - k * tau) < 0:
            k += 1
        big_b = a - k * tau
    f_a, f_b = f(big_a), f(big_b)
    while abs(big_b - big_a) > EPSILON:
        big_c = big_a + (big_a - big_b) * f_a / (f_b - f_a)
        f_c = f(big_c)
        if f_c * f_b <= 0:
            big_a, f_a = big_b, f_b
        else:
            f_a /= 2
        big_b, f_b = big_c, f_c
    return math.exp(big_a / 2)


def update_many(
    player: Rating,
    results: list[tuple[float, float, float]],
    tau: float = TAU,
    min_deviation: float = MIN_DEVIATION,
) -> Rating:
    """New rating after one rating period; results are (opponent rating, deviation, score)."""
    mu = (player.rating - 1500) / SCALE
    phi = player.deviation / SCALE
    games = [((r - 1500) / SCALE, rd / SCALE, score) for r, rd, score in results]

    v = 1 / sum(
        _g(phi_j) ** 2 * _expected(mu, mu_j, phi_j) * (1 - _expected(mu, mu_j, phi_j))
        for mu_j, phi_j, _ in games
    )
    improvement = sum(
        _g(phi_j) * (score - _expected(mu, mu_j, phi_j)) for mu_j, phi_j, score in games
    )
    delta = v * improvement

    sigma = _new_volatility(phi, player.volatility, delta, v, tau)
    phi_star = math.sqrt(phi**2 + sigma**2)
    phi_new = 1 / math.sqrt(1 / phi_star**2 + 1 / v)
    mu_new = mu + phi_new**2 * improvement

    return Rating(
        rating=SCALE * mu_new + 1500,
        deviation=max(min_deviation, SCALE * phi_new),
        volatility=sigma,
    )


def update(
    player: Rating, opponent_rating: float, opponent_deviation: float, score: float
) -> Rating:
    """New rating after one puzzle: score 1 = solved (win), 0 = failed (loss)."""
    return update_many(player, [(opponent_rating, opponent_deviation, score)])
