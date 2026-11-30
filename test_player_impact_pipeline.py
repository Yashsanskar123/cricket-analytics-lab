from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from player_impact_pipeline import get_innings, parse_delivery, phase_for_legal_ball


def test_legacy_innings_layout():
    data = {"innings": [{"1st innings": {"team": "A"}}, {"2nd innings": {"team": "B"}}]}
    assert [x["team"] for x in get_innings(data)] == ["A", "B"]


def test_current_innings_layout_skips_super_over():
    data = {"innings": [
        {"team": "A"}, {"team": "B"}, {"team": "A", "super_over": True}
    ]}
    assert len(get_innings(data)) == 2


def test_delivery_registry_and_extras():
    d = parse_delivery({
        "batter": "Batter Name", "bowler": "Bowler Name",
        "runs": {"batter": 4, "total": 4}, "extras": {},
        "wickets": [{"kind": "caught", "player_out": "Batter Name"}]
    }, {"Batter Name": "bat-1", "Bowler Name": "bowl-1"})
    assert d["batter"] == "bat-1"
    assert d["bowler"] == "bowl-1"
    assert d["bowler_wickets"] == 1
    assert d["legal"] is True


def test_retired_hurt_not_counted_as_wicket():
    d = parse_delivery({
        "batter": "A", "bowler": "B", "runs": {"batter": 0, "total": 0},
        "wickets": [{"kind": "retired hurt", "player_out": "A"}]
    }, {})
    assert d["dismissals"] == []
    assert d["bowler_wickets"] == 0


def test_phase_boundaries():
    assert phase_for_legal_ball(0) == "powerplay"
    assert phase_for_legal_ball(35) == "powerplay"
    assert phase_for_legal_ball(36) == "middle"
    assert phase_for_legal_ball(89) == "middle"
    assert phase_for_legal_ball(90) == "death"


def test_overs_after_twenty_remain_in_death_phase():
    # Longer innings and unusual over counts must not create an unknown phase key.
    assert phase_for_legal_ball(120) == "death"
