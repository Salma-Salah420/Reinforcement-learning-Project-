
import argparse
import json
import random
import shutil
import xml.etree.ElementTree as ET

from collections import Counter
from datetime import datetime
from pathlib import Path


OUT = Path(__file__).resolve().parent

SCENARIOS = {
    "light": {
        "seed": 23423,
        "vehicles": 266,
        "departure_min": 16.17,
        "departure_max": 1952.07,
        "types": {"car": 233, "bus": 18, "truck": 15},
    },
    "medium": {
        "seed": 23424,
        "vehicles": 444,
        "departure_min": 0.0,
        "departure_max": 1181.45,
        "types": {"car": 403, "bus": 27, "truck": 14},
    },
    "heavy": {
        "seed": 23425,
        "vehicles": 666,
        "departure_min": 0.0,
        "departure_max": 815.41,
        "types": {"car": 584, "bus": 47, "truck": 35},
    },
}


def load_profiles():
    profiles = {}

    for name, cfg in SCENARIOS.items():
        path = OUT / f"{name}.rou.xml"

        if not path.is_file():
            raise FileNotFoundError(path)

        root = ET.parse(path).getroot()
        routes = {r.get("id") for r in root.findall("route")}
        vehicles = root.findall("vehicle")

        if len(vehicles) != cfg["vehicles"]:
            raise ValueError(
                f"{name}: unexpected vehicle count"
            )

        route_counts = Counter(
            v.get("route") for v in vehicles
        )

        type_counts = Counter(
            v.get("type") for v in vehicles
        )

        if dict(type_counts) != cfg["types"]:
            raise ValueError(
                f"{name}: vehicle type counts do not match"
            )

        if any(
            route_id not in routes
            for route_id in route_counts
        ):
            raise ValueError(
                f"{name}: unknown route found"
            )

        profiles[name] = {
            "root": root,
            "route_counts": route_counts,
            "type_counts": type_counts,
        }

    return profiles


def generate_scenario(name, cfg, profile, output_dir):
    rng = random.Random(cfg["seed"])
    source = profile["root"]

    root = ET.Element(
        "routes",
        source.attrib.copy()
    )

    for child in source:
        if child.tag in ("vType", "route"):
            root.append(child)

    route_assignments = []

    for route_id, count in sorted(
        profile["route_counts"].items()
    ):
        route_assignments.extend(
            [route_id] * count
        )

    type_assignments = []

    for type_id, count in sorted(
        profile["type_counts"].items()
    ):
        type_assignments.extend(
            [type_id] * count
        )

    rng.shuffle(route_assignments)
    rng.shuffle(type_assignments)

    departures = [
        rng.uniform(
            cfg["departure_min"],
            cfg["departure_max"]
        )
        for _ in range(cfg["vehicles"])
    ]

    vehicles = []

    for i in range(cfg["vehicles"]):
        vehicles.append({
            "id": f"{name}_{i:04d}",
            "type": type_assignments[i],
            "route": route_assignments[i],
            "depart": f"{departures[i]:.2f}",
            "departLane": "best",
            "departSpeed": "max",
        })

    vehicles.sort(
        key=lambda v: float(v["depart"])
    )

    for attrs in vehicles:
        ET.SubElement(
            root,
            "vehicle",
            attrs
        )

    output = output_dir / f"{name}.rou.xml"

    ET.ElementTree(root).write(
        output,
        encoding="utf-8",
        xml_declaration=True,
    )

    return {
        "scenario": name,
        "seed": cfg["seed"],
        "vehicles": cfg["vehicles"],
        "last_depart": max(
            float(v["depart"])
            for v in vehicles
        ),
        "departure_window_seconds": [
            cfg["departure_min"],
            cfg["departure_max"],
        ],
        "types": dict(profile["type_counts"]),
        "route_counts": dict(profile["route_counts"]),
        "file": output.name,
    }


def main():
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--apply",
        action="store_true",
        help="Replace official scenario files after backup.",
    )

    parser.add_argument(
        "--seed-offset",
        type=int,
        default=0,
        help="Add an offset to all scenario seeds.",
    )

    args = parser.parse_args()

    # Load original profiles before generating anything.
    profiles = load_profiles()

    configs = {
        name: {
            **cfg,
            "seed": cfg["seed"] + args.seed_offset,
        }
        for name, cfg in SCENARIOS.items()
    }

    if args.apply:
        # Back up originals BEFORE replacing them.
        backup_dir = OUT / "backups"
        backup_dir.mkdir(exist_ok=True)

        timestamp = datetime.now().strftime(
            "%Y%m%d_%H%M%S"
        )

        for name in SCENARIOS:
            source = OUT / f"{name}.rou.xml"

            backup = backup_dir / (
                f"{name}_{timestamp}.rou.xml"
            )

            shutil.copy2(source, backup)

        print("Original scenario files backed up.")

        output_dir = OUT

    else:
        output_dir = OUT / "generated_preview"

    output_dir.mkdir(
        parents=True,
        exist_ok=True
    )

    manifest = []

    for name, cfg in configs.items():
        result = generate_scenario(
            name,
            cfg,
            profiles[name],
            output_dir,
        )

        manifest.append(result)

        print(
            f"{name.upper()} generated | "
            f"vehicles={result['vehicles']} | "
            f"seed={result['seed']}"
        )

    manifest_path = output_dir / "manifest.json"

    manifest_path.write_text(
        json.dumps(manifest, indent=2),
        encoding="utf-8",
    )

    print(f"Manifest saved: {manifest_path}")
    print(f"Output directory: {output_dir}")


if __name__ == "__main__":
    main()
