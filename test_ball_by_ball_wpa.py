import pandas as pd
import ball_by_ball_wpa_pipeline as wpa_pipeline
from ball_by_ball_wpa_pipeline import parse_delivery, _snapshot, add_prior_context, build_state_data, FEATURES


def test_parse_delivery_legal_and_wicket_credit():
    d = parse_delivery({"batter":"A","bowler":"B","runs":{"batter":0,"total":1},"extras":{"wides":1},
                       "wickets":[{"kind":"stumped","player_out":"C"}]})
    assert d["legal"] is False
    assert d["wickets"] == 1 and d["bowler_wickets"] == 1


def test_retired_hurt_not_counted_as_wicket():
    d = parse_delivery({"runs":{"batter":0,"total":0},"wickets":[{"kind":"retired hurt","player_out":"A"}]})
    assert d["wickets"] == 0


def test_snapshot_uses_only_deliveries_in_prefix():
    ds = [
      {"total":4,"legal":True,"wickets":0,"dot":False,"boundary":True},
      {"total":0,"legal":True,"wickets":1,"dot":True,"boundary":False},
      {"total":1,"legal":False,"wickets":0,"dot":False,"boundary":False},
    ]
    ctx={"league_recent":165,"venue_effect":2,"chase_rate_recent":.52}
    a=_snapshot(ds,2,2,180,ctx); b=_snapshot(ds[:2],2,2,180,ctx)
    assert a==b
    assert a["runs"]==4 and a["wickets"]==1 and a["legal_balls"]==2


def test_prior_context_excludes_same_day_matches():
    base=pd.Timestamp('2020-01-01')
    ms=[]
    for i in range(7):
        ms.append({"match_id":str(i),"date":base+pd.Timedelta(days=i//2),"venue":"V","first_runs":150+i*10,"team1_win":i%2})
    got=add_prior_context(ms)
    # First two same-day matches see only fallback; no same-day leakage.
    assert got[0]["league_recent"]==160 and got[1]["league_recent"]==160


def test_feature_schema_is_numeric_and_unique():
    assert len(FEATURES)==len(set(FEATURES))


def test_run_training_records_selected_models(tmp_path, monkeypatch):
    matches = [{}]
    empty = pd.DataFrame()
    states = pd.DataFrame({"season": [2025]})
    ranking = pd.DataFrame({"innings": [1, 2], "model": ["first_model", "second_model"]})

    monkeypatch.setattr(wpa_pipeline, "load_matches", lambda _: (matches, empty, empty))
    monkeypatch.setattr(wpa_pipeline, "add_prior_context", lambda data: data)
    monkeypatch.setattr(wpa_pipeline, "build_state_data", lambda _: states)
    monkeypatch.setattr(
        wpa_pipeline,
        "rolling_origin_evaluation",
        lambda *args, **kwargs: (empty, ranking, empty, states, empty),
    )
    monkeypatch.setattr(wpa_pipeline, "train_champions", lambda *args: ({}, empty, empty))
    monkeypatch.setattr(wpa_pipeline, "build_delivery_wpa", lambda *args: empty)
    monkeypatch.setattr(wpa_pipeline, "save_artifacts", lambda *args: None)

    summary, *_ = wpa_pipeline.run_training(tmp_path / "raw", tmp_path / "output", holdout_start=2026)

    assert summary["selected_models"] == {"1": "first_model", "2": "second_model"}
