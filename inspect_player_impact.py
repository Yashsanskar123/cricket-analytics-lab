import json
from pathlib import Path

path = Path("dashboard/public/data/player_impact_v2.json")

with path.open("r", encoding="utf-8") as f:
    data = json.load(f)

print("\n========== FILE INFO ==========")
print("File:", path)
print("Size MB:", round(path.stat().st_size / (1024 * 1024), 2))

print("\n========== TOP-LEVEL KEYS ==========")
print(list(data.keys()))

for key, value in data.items():
    print(f"\n========== {key} ==========")

    if isinstance(value, list):
        print("Type: list")
        print("Records:", len(value))
        if value:
            print("Fields:", list(value[0].keys()) if isinstance(value[0], dict) else type(value[0]).__name__)
            print("Sample:")
            print(json.dumps(value[:2], indent=2, ensure_ascii=False, default=str)[:5000])

    elif isinstance(value, dict):
        print("Type: dict")
        print("Keys:", list(value.keys()))
        print("Sample:")
        print(json.dumps(value, indent=2, ensure_ascii=False, default=str)[:5000])

    else:
        print("Value:", str(value)[:1000])

