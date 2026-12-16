"""Player and team markets on synthetic histories."""

from __future__ import annotations

import random
from datetime import UTC, datetime, timedelta

import numpy as np

from gimme_predict.data import Game
from gimme_predict.markets import football_players
from gimme_predict.models import PoissonGLM
from gimme_predict.players import PlayerGame, Rolling, walk_football


def _game(i: int, home: int, away: int, days: int, sport: str = "american_football") -> Game:
    return Game(
        id=i,
        competition="x",
        sport=sport,
        season_id=1,
        season_label="2025",
        kickoff=datetime(2025, 9, 7, tzinfo=UTC) + timedelta(days=days),
        home_id=home,
        away_id=away,
        home_name=f"T{home}",
        away_name=f"T{away}",
        home_abbr=None,
        away_abbr=None,
        status="final",
        home_score=24,
        away_score=20,
        neutral=False,
        week=None,
        market={"spread_home_line": -3.0, "total_over_line": 45.0},
    )


def test_poisson_glm_and_over_probabilities():
    rng = random.Random(3)
    x = np.array([[rng.uniform(-1, 1)] for _ in range(400)])
    mu = np.exp(1.2 + 0.8 * x[:, 0])
    y = np.array([sum(rng.random() < m / 20 for _ in range(20)) for m in mu], dtype=float)
    glm = PoissonGLM(alpha=0.01).fit(x, y)
    assert abs(glm.intercept_ - 1.2) < 0.15 and abs(glm.coef_[0] - 0.8) < 0.25
    p = glm.prob_over(4.0, 3.5)
    assert 0.4 < p < 0.8
    assert glm.prob_over(4.0, 0.5) > glm.prob_over(4.0, 6.5)


def _football_history(weeks: int = 20) -> tuple[list[PlayerGame], dict[int, Game]]:
    rng = random.Random(4)
    rows: list[PlayerGame] = []
    games: dict[int, Game] = {}
    gid = 0
    # 4 teams, each with a QB (id t*10+1), RB (t*10+2), WR (t*10+3)
    for week in range(weeks):
        pairs = [(1, 2), (3, 4)] if week % 2 == 0 else [(1, 3), (2, 4)]
        for home, away in pairs:
            gid += 1
            g = _game(gid, home, away, week * 7)
            games[gid] = g
            for team, opp, is_home in ((home, away, True), (away, home, False)):
                qb, rb, wr = team * 10 + 1, team * 10 + 2, team * 10 + 3
                pass_yds = max(0, round(rng.gauss(230 + 15 * team, 50)))
                rush_yds = max(0, round(rng.gauss(70 + 10 * team, 25)))
                rec_yds = max(0, round(rng.gauss(80 + 10 * team, 30)))
                for pid, pos, stats in (
                    (
                        qb,
                        "QB",
                        {
                            "passingAttempts": 33,
                            "passingYards": pass_yds,
                            "passingTouchdowns": 2 if pass_yds > 240 else 1,
                            "categories": ["passing"],
                        },
                    ),
                    (
                        rb,
                        "RB",
                        {
                            "rushingAttempts": 16,
                            "rushingYards": rush_yds,
                            "rushingTouchdowns": 1 if rush_yds > 80 else 0,
                            "targets": 3,
                            "receivingYards": 15,
                            "categories": ["rushing", "receiving"],
                        },
                    ),
                    (
                        wr,
                        "WR",
                        {
                            "targets": 9,
                            "receptions": 6,
                            "receivingYards": rec_yds,
                            "receivingTouchdowns": 1 if rec_yds > 95 else 0,
                            "categories": ["receiving"],
                        },
                    ),
                ):
                    rows.append(
                        PlayerGame(
                            game_id=gid,
                            kickoff=g.kickoff,
                            season_id=1,
                            team_id=team,
                            opp_id=opp,
                            home=is_home,
                            player_id=pid,
                            name=f"P{pid}",
                            position=pos,
                            stats=stats,
                        )
                    )
    return rows, games


def test_football_props_walk_and_predict():
    rows, games = _football_history()
    history, players, teams, allowed = walk_football(rows, games)
    assert len(history) == len(rows)
    # the first row of every player has no history; later rows do
    assert history[0].player.games == 0
    late = [h for h in history if h.pg.player_id == 41][-1]
    assert late.player.games == Rolling().n
    assert late.team.mean("attempts") == 33
    assert late.opp_allowed.games > 0
    model = football_players.train(history)
    assert model is not None and "passing" in model.yards and model.td is not None
    upcoming = _game(999, 4, 1, 200)
    upcoming.status = "scheduled"
    preds = football_players.predict_player(
        model,
        game=upcoming,
        home=True,
        player_id=41,
        team_id=4,
        name="P41",
        position="QB",
        player=players[41],
        team=teams[4],
        allowed=allowed[1],
    )
    passing = next(p for p in preds if p.market == "passing_yards")
    assert passing.mean is not None and 200 < passing.mean < 340
    assert (
        passing.p25 is not None
        and passing.p75 is not None
        and passing.p25 < passing.mean < passing.p75
    )
    assert not any(p.market == "anytime_td" for p in preds)  # a QB with no touches
    rb_preds = football_players.predict_player(
        model,
        game=upcoming,
        home=True,
        player_id=42,
        team_id=4,
        name="P42",
        position="RB",
        player=players[42],
        team=teams[4],
        allowed=allowed[1],
    )
    td = next(p for p in rb_preds if p.market == "anytime_td")
    assert td.probability is not None and 0 < td.probability < 1
    rush = next(p for p in rb_preds if p.market == "rushing_yards")
    assert rush.mean is not None and 60 < rush.mean < 150


def test_yards_markets_quote_priced_lines():
    """A projection is not an event; the ladder of lines is what a parlay can use."""
    rows, games = _football_history()
    history, players, teams, allowed = walk_football(rows, games)
    model = football_players.train(history)
    assert model is not None
    upcoming = _game(999, 4, 1, 200)
    upcoming.status = "scheduled"
    preds = football_players.predict_player(
        model,
        game=upcoming,
        home=True,
        player_id=42,
        team_id=4,
        name="P42",
        position="RB",
        player=players[42],
        team=teams[4],
        allowed=allowed[1],
    )
    rush = next(p for p in preds if p.market == "rushing_yards")
    lines = [float(sel.split()[-1]) for sel in rush.lines]
    assert lines == sorted(football_players.LINES["rushing"])
    probs = [rush.lines[f"over {line}"] for line in lines]
    assert all(0.0 < pr < 1.0 for pr in probs)
    # a higher bar is never likelier to be cleared
    assert probs == sorted(probs, reverse=True)
    # the ladder sits under this back's projection, so its lowest bar is the
    # likely one -- which is the point, since the parlay wants calls above 60%
    assert rush.mean is not None and rush.mean > max(lines)
    assert rush.lines[f"over {min(lines)}"] > 0.5
    # and it discriminates rather than pinning everything at one value
    assert probs[0] - probs[-1] > 0.05


def test_anytime_td_quotes_no_lines():
    """It is already an event, so there is no ladder to price."""
    rows, games = _football_history()
    history, players, teams, allowed = walk_football(rows, games)
    model = football_players.train(history)
    assert model is not None
    upcoming = _game(999, 4, 1, 200)
    upcoming.status = "scheduled"
    preds = football_players.predict_player(
        model,
        game=upcoming,
        home=True,
        player_id=42,
        team_id=4,
        name="P42",
        position="RB",
        player=players[42],
        team=teams[4],
        allowed=allowed[1],
    )
    td = next(p for p in preds if p.market == "anytime_td")
    assert td.lines == {}
