import pandas as pd
import pytest

from first_innings_data_contract import complete_first_innings_mask


def test_full_120_ball_innings_is_eligible():
    df = pd.DataFrame({"scheduled_overs": [20], "legal_balls": [120], "final_wickets": [5]})
    assert complete_first_innings_mask(df).tolist() == [True]


def test_all_out_before_120_legal_balls_is_eligible():
    df = pd.DataFrame({"scheduled_overs": [20], "legal_balls": [97], "final_wickets": [10]})
    assert complete_first_innings_mask(df).tolist() == [True]


def test_121_legal_ball_anomaly_is_excluded():
    df = pd.DataFrame({"scheduled_overs": [20], "legal_balls": [121], "final_wickets": [8]})
    assert complete_first_innings_mask(df).tolist() == [False]


def test_shortened_innings_is_excluded():
    df = pd.DataFrame({"scheduled_overs": [20], "legal_balls": [108], "final_wickets": [4]})
    assert complete_first_innings_mask(df).tolist() == [False]


def test_non_t20_and_invalid_counts_are_excluded():
    df = pd.DataFrame({
        "scheduled_overs": [10, 20, 20, 20],
        "legal_balls": [60, -1, 120, 120],
        "final_wickets": [5, 10, 11, -1],
    })
    assert complete_first_innings_mask(df).tolist() == [False, False, False, False]


def test_missing_columns_raise_clear_error():
    with pytest.raises(ValueError, match="Missing eligibility columns"):
        complete_first_innings_mask(pd.DataFrame({"legal_balls": [120]}))
