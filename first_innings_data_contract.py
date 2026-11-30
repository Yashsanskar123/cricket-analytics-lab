"""Data eligibility contract for complete T20 first innings used by Notebook 03 v4."""

import pandas as pd

REQUIRED_COLUMNS = {"scheduled_overs", "legal_balls", "final_wickets"}


def complete_first_innings_mask(matches: pd.DataFrame) -> pd.Series:
    """Return rows eligible for the 20-over first-innings score model.

    A valid innings must be scheduled for 20 overs, contain 0..120 legal balls,
    and either reach 120 legal balls or end all out (10 wickets). The upper
    bound is deliberate: parser anomalies with 121+ legal balls are excluded.
    """
    missing = REQUIRED_COLUMNS.difference(matches.columns)
    if missing:
        raise ValueError(f"Missing eligibility columns: {sorted(missing)}")

    scheduled = pd.to_numeric(matches["scheduled_overs"], errors="coerce")
    legal = pd.to_numeric(matches["legal_balls"], errors="coerce")
    wickets = pd.to_numeric(matches["final_wickets"], errors="coerce")

    return (
        scheduled.eq(20)
        & legal.between(0, 120, inclusive="both")
        & wickets.between(0, 10, inclusive="both")
        & (legal.eq(120) | wickets.eq(10))
    ).fillna(False)
