"""Public environment wrapper for the Galaa SUMO scenario."""
from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SCENARIO_DIR = PROJECT_ROOT / "scenarios" / "galaa" / "03-Multi-Agent-RL"

if str(SCENARIO_DIR) not in sys.path:
    sys.path.insert(0, str(SCENARIO_DIR))

from galaa_env import GalaaEnv, JUNCTIONS, INTERVAL, MIN_GREEN, HORIZON

__all__ = [
    "GalaaEnv",
    "JUNCTIONS",
    "INTERVAL",
    "MIN_GREEN",
    "HORIZON",
]
