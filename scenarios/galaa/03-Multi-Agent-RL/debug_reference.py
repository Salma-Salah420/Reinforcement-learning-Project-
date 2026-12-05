
from pathlib import Path
from decimal import Decimal
import xml.etree.ElementTree as ET

from demo import policy
from galaa_env import GalaaEnv

fixed_file = Path("..") / "02-Fixed-Signals" / "TripInfo.xml"
reference_file = Path("reference_debug.xml")

env = GalaaEnv(max_green=60)

try:
    obs = env.reset(
        seed=23423,
        sumo_args=["--tripinfo-output", str(reference_file)]
    )

    while not env.done:
        obs, _, terminated, truncated, info = env.step(
            policy(obs, env.time)
        )
finally:
    env.close()


def read_arrivals(path):
    trips = ET.parse(path).findall("tripinfo")
    return {
        t.attrib["id"]: Decimal(t.attrib["arrival"])
        for t in trips
    }


ref = read_arrivals(reference_file)
fixed = read_arrivals(fixed_file)

common = ref.keys() & fixed.keys()

different = [
    (vid, ref[vid], fixed[vid], ref[vid] - fixed[vid])
    for vid in common
    if ref[vid] != fixed[vid]
]

print("Reference vehicles:", len(ref))
print("Fixed vehicles:", len(fixed))
print("Different arrivals:", len(different))
print("Reference last arrival:", max(ref.values()))
print("Fixed last arrival:", max(fixed.values()))

print("\nFirst 20 differences:")
for item in sorted(different)[:20]:
    print(item)
