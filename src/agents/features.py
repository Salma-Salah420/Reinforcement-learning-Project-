"""Observation preprocessing shared by training, evaluation and replay.

Every learned controller sees one agent's local observation from ``GalaaEnv``:
``queue_0``, ``queue_1`` (halting vehicles on the approaches served by phase 0
and phase 1), ``phase`` (0 or 1), ``green_seconds`` and ``can_switch``.
"""
import numpy as np

AGENTS = ("bridge", "tahrir", "mesaha", "degaulle")
ACTIONS = (0, 1)  # action index == requested phase

# ---------------------------------------------------------------- legal mask

def legal_mask(obs):
    """Legal actions for one agent: [phase0_ok, phase1_ok].

    Holding the current phase is always legal. Switching is legal only when
    ``can_switch`` is true (green_seconds >= 9 s minimum green).
    """
    mask = np.zeros(2, dtype=bool)
    mask[int(obs["phase"])] = True
    if obs["can_switch"]:
        mask[:] = True
    return mask


# Learned controllers only: after MAX_GREEN_S seconds of green, holding is
# removed from the policy mask while vehicles wait on the other phase. Without
# it, greedy frozen policies learned to hold one phase indefinitely and the
# network gridlocked (observed on validation, see docs/task4-implementation.md).
# Baselines use the environment mask only.
MAX_GREEN_S = 120


def policy_mask(obs, max_green=MAX_GREEN_S):
    """Environment mask plus the max-green rule used by the learned agents."""
    mask = legal_mask(obs)
    phase = int(obs["phase"])
    other = 1 - phase
    if max_green and mask[other] and obs["green_seconds"] >= max_green and obs[f"queue_{other}"] > 0:
        mask[phase] = False
    return mask


# ---------------------------------------------------------------- DQN features

DQN_FEATURES = (
    "queue_0", "queue_1", "queue_diff", "phase", "green_seconds", "can_switch",
)
DQN_NORMALIZATION = {
    "queue_scale": 20.0,     # queues divided by 20 vehicles
    "green_scale": 60.0,     # green time divided by 60 s, clipped at 2
    "green_clip": 2.0,
}


def dqn_features(obs, norm=DQN_NORMALIZATION):
    q0 = obs["queue_0"] / norm["queue_scale"]
    q1 = obs["queue_1"] / norm["queue_scale"]
    g = min(obs["green_seconds"] / norm["green_scale"], norm["green_clip"])
    return np.array(
        [q0, q1, q1 - q0, float(obs["phase"]), g, float(bool(obs["can_switch"]))],
        dtype=np.float32,
    )


# ---------------------------------------------------------------- SARSA bins

# Queue bin edges (vehicles). np.digitize -> bin index 0..len(edges).
SARSA_QUEUE_EDGES = (1, 3, 6, 10, 16, 25)       # 7 bins: 0 | 1-2 | 3-5 | 6-9 | 10-15 | 16-24 | 25+
# Green-time bin edges (seconds): <9 (cannot switch) | 9-20 | 21-40 | 41-60 | >60
SARSA_GREEN_EDGES = (9, 21, 41, 61)


def sarsa_state(obs, queue_edges=SARSA_QUEUE_EDGES, green_edges=SARSA_GREEN_EDGES):
    """Discrete state tuple (q0_bin, q1_bin, phase, green_bin)."""
    return (
        int(np.digitize(obs["queue_0"], queue_edges)),
        int(np.digitize(obs["queue_1"], queue_edges)),
        int(obs["phase"]),
        int(np.digitize(obs["green_seconds"], green_edges)),
    )


def sarsa_table_shape(queue_edges=SARSA_QUEUE_EDGES, green_edges=SARSA_GREEN_EDGES):
    return (len(queue_edges) + 1, len(queue_edges) + 1, 2, len(green_edges) + 1, 2)
