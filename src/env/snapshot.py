


from pathlib import Path
import json
import argparse

PROJECT_ROOT = Path(__file__).resolve().parents[2]
TRACE_PATH = PROJECT_ROOT / "data" / "final" / "demo_trace.jsonl"


def load_snapshot(trace_path=TRACE_PATH, time_seconds=None):
    """Load the latest snapshot or one at a specific simulation time."""

    trace_path = Path(trace_path)

    if not trace_path.exists():
        raise FileNotFoundError(
            f"Demo trace not found: {trace_path}"
        )

    count = 0
    last_record = None
    selected_record = None

    with trace_path.open("r", encoding="utf-8") as file:
        for line in file:
            if not line.strip():
                continue

            record = json.loads(line)
            count += 1
            last_record = record

            if (
                time_seconds is not None
                and record.get("time_seconds") == time_seconds
            ):
                selected_record = record

    if last_record is None:
        raise ValueError("Demo trace is empty")

    if time_seconds is None:
        selected_record = last_record

    if selected_record is None:
        raise ValueError(
            f"No snapshot found at time_seconds={time_seconds}"
        )

    result = {"trace_records": count, "last_record": selected_record}
    if "vehicles" not in selected_record:
        if time_seconds is None:
            return result
        raise ValueError(
            "The selected trace record does not contain vehicle snapshots. "
            "Regenerate demo_trace.jsonl using scripts/run_trace.py."
        )

    return {
        "time_seconds": selected_record["time_seconds"],
        "vehicles": selected_record["vehicles"],
        **result,
    }


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--trace",
        type=Path,
        default=TRACE_PATH
    )

    parser.add_argument(
        "--time-seconds",
        type=float,
        default=None
    )

    args = parser.parse_args()

    snapshot = load_snapshot(
        trace_path=args.trace,
        time_seconds=args.time_seconds
    )

    print(
        json.dumps(
            snapshot,
            ensure_ascii=False,
            indent=2
        )
    )


if __name__ == "__main__":
    main()
