"""Read and display a saved demo snapshot without running training."""
from pathlib import Path
import json
import argparse

PROJECT_ROOT = Path(__file__).resolve().parents[2]
TRACE_PATH = PROJECT_ROOT / "data" / "final" / "demo_trace.jsonl"

def load_snapshot(trace_path=TRACE_PATH):
    if not trace_path.exists():
        raise FileNotFoundError(f"Demo trace not found: {trace_path}")

    count = 0
    last_record = None

    with trace_path.open("r", encoding="utf-8") as file:
        for line in file:
            if line.strip():
                last_record = json.loads(line)
                count += 1

    if last_record is None:
        raise ValueError("Demo trace is empty")

    return {
        "trace_records": count,
        "last_record": last_record,
    }

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--trace", type=Path, default=TRACE_PATH)
    args = parser.parse_args()

    snapshot = load_snapshot(args.trace)
    print(json.dumps(snapshot, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
