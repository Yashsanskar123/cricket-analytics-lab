
from pathlib import Path
import json

from ball_by_ball_wpa_pipeline import run_training

PROJECT_ROOT = Path(__file__).resolve().parent

RAW_DATA_DIR = PROJECT_ROOT / "data" / "raw"
OUTPUT_DIR = (
    PROJECT_ROOT
    / "dashboard"
    / "public"
    / "data"
    / "wpa"
)

print("Starting corrected WPA training...")
print("Raw data:", RAW_DATA_DIR)
print("Output:", OUTPUT_DIR)

summary, cv_metrics, ranking, holdout_metrics, wpa = run_training(
    raw_dir=RAW_DATA_DIR,
    output_dir=OUTPUT_DIR,
    holdout_start=2026
)

print("\nTRAINING COMPLETED")
print(json.dumps(summary, indent=2, default=str))

print("\nMODEL RANKING")
print(ranking.to_string(index=False))

print("\nHOLDOUT METRICS")
print(holdout_metrics.to_string(index=False))

print("\nWPA rows generated:", len(wpa))
