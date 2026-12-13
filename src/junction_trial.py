"""Isolate one simulation speed-cap hypothesis under the native fixed-time plan."""
import csv
import json
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from src.rl.splits import ROOT, load_manifest, sha256
from src.rl.diagnostics import SCENARIO_DIR, measurements, measurement_args
from src.rl.episode import trip_metrics
from galaa_env import binary


def cap_j351(net):
    for lane in net.findall("edge/lane"):
        if lane.get("id").startswith(("ring_bridge_pocket_",":j351_")):
            lane.set("speed", str(min(4.5, float(lane.get("speed")))))


def main():
    out = ROOT / "logs/review/junction"
    out.mkdir(parents=True, exist_ok=False)
    original = SCENARIO_DIR / "Circle.net.xml"
    candidate = out/"limited.net.xml"
    net = ET.parse(original)
    cap_j351(net)
    net.write(candidate, encoding="utf8", xml_declaration=True)
    results, trace = [], []
    for row in load_manifest("test"):
        path = ROOT/row["file"]
        if sha256(path) != row["sha256"]:
            raise ValueError(path)
        for network in (original,candidate):
            with tempfile.TemporaryDirectory() as f:
                base = Path(f)
                trips = base/"trips.xml"
                extra = []
                if row["demand_seed"]==24335:
                    extra = ["--fcd-output", str(base/"trace.xml"), "--device.fcd.explicit",
                             "heavy_0038,heavy_0635", "--device.fcd.probability","0"]
                subprocess.run([binary(False),"-c",str(SCENARIO_DIR/"Circle.sumocfg"),
                                "--net-file",str(network),"--route-files",str(path),"--seed",str(row["sumo_seed"]),
                                "--tripinfo-output",str(trips),"--tripinfo-output.write-unfinished","true",
                                *measurement_args(base), *extra],check=True)
                metrics = trip_metrics(path,trips,3600)
                metrics.update(measurements(base,path,trips,3600))
                results.append(dict(network=network.name,network_sha256=sha256(network),seed=row["demand_seed"],
                                    sumo_seed=row["sumo_seed"],route_sha256=row["sha256"],**metrics))
                if extra:
                    for t in ET.parse(base/"trace.xml").findall("timestep"):
                        if 195 <= float(t.get("time")) <= 201:
                            for v in t.findall("vehicle"):
                                trace.append(dict(network=network.name, time=t.get("time"),
                                                  **{k:v.get(k) for k in ("id","lane","pos","speed","x","y")}))
                print(network.name,row["demand_seed"],metrics["arrived"],metrics["collisions"],flush=True)
    for rows,name in [(results,"runs"),(trace,"trace")]:
        with (out/f"{name}.csv").open("w",newline="") as f:
            w=csv.DictWriter(f,fieldnames=rows[0].keys())
            w.writeheader()
            w.writerows(rows)


if __name__ == "__main__":
    main()
