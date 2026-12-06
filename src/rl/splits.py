"""Generate the training / validation / held-out test demand used in Task 4.

Each split uses its own generator seed offsets, so the scheduled trips differ
from every other split (changing only the SUMO seed would leave the trips
identical). The published files in ``data/final/scenarios`` are not used for
training or model selection.

    python -m src.rl.splits          # writes data/splits/** and manifest.json
"""
import hashlib
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPLIT_DIR = ROOT / "data" / "splits"
GENERATOR = ROOT / "data" / "final" / "scenarios" / "generate_scenarios.py"
LEVELS = ("light", "medium", "heavy")

# generator seed offsets per split (added to 23423 / 23424 / 23425)
SPLITS = {
    "train": (100, 110, 120, 130),
    "val": (500,),
    "test": (900, 910),
}
SUMO_SEEDS = {"train": 7, "val": 11, "test": 13}


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _generator():
    spec = importlib.util.spec_from_file_location("generate_scenarios", GENERATOR)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def generate():
    gen = _generator()
    profiles = gen.load_profiles()
    manifest = []
    for split, offsets in SPLITS.items():
        for offset in offsets:
            out = SPLIT_DIR / split / f"offset_{offset}"
            out.mkdir(parents=True, exist_ok=True)
            for level in LEVELS:
                cfg = {**gen.SCENARIOS[level], "seed": gen.SCENARIOS[level]["seed"] + offset}
                info = gen.generate_scenario(level, cfg, profiles[level], out)
                path = out / f"{level}.rou.xml"
                manifest.append({
                    "split": split,
                    "scenario": level,
                    "seed_offset": offset,
                    "demand_seed": cfg["seed"],
                    "sumo_seed": SUMO_SEEDS[split],
                    "vehicles": info["vehicles"],
                    "last_depart": info["last_depart"],
                    "file": path.relative_to(ROOT).as_posix(),
                    "sha256": sha256(path),
                })
    (SPLIT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def load_manifest(split=None):
    rows = json.loads((SPLIT_DIR / "manifest.json").read_text(encoding="utf-8"))
    return [r for r in rows if split is None or r["split"] == split]


if __name__ == "__main__":
    rows = generate()
    for r in rows:
        print(f"{r['split']:5s} {r['scenario']:6s} demand_seed={r['demand_seed']} "
              f"vehicles={r['vehicles']} sha256={r['sha256'][:12]} {r['file']}")
