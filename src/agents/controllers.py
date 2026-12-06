"""Common controller interface: ``act(observation, mask) -> phase``.

All four controllers compared in Task 4 expose the same call, so the
evaluation loop, the demo and Zeinab's XAI code can swap them freely:

* ``FixedTimeController``   - 60 s green / 3 s transition timetable (baseline)
* ``LongestQueueController`` - serve the longer legal queue (baseline)
* ``DQNController``          - frozen per-agent Q-networks (learned)
* ``SARSAController``        - frozen per-agent Q-tables (learned)

``MultiAgentPolicy`` holds one controller per junction. Learned policies keep
**separate parameters per agent** (no sharing): each junction has its own
geometry and demand, so each gets its own network / table.
"""
import json
from pathlib import Path

import numpy as np

from .features import (
    AGENTS, DQN_FEATURES, DQN_NORMALIZATION, dqn_features, legal_mask,
    policy_mask, sarsa_state,
)


def masked_argmax(values, mask, prefer=None):
    """Argmax over legal actions. Ties go to ``prefer`` (current phase) if legal,
    otherwise to the lowest index, so the choice is deterministic."""
    values = np.asarray(values, dtype=np.float64)
    masked = np.where(mask, values, -np.inf)
    best = masked.max()
    ties = np.flatnonzero(np.isclose(masked, best) & mask)
    if prefer is not None and prefer in ties:
        return int(prefer)
    return int(ties[0])


class Controller:
    name = "controller"

    def act(self, obs, mask=None):  # pragma: no cover - interface
        raise NotImplementedError

    def q_values(self, obs):
        """Action values when the controller has them (for logs / XAI)."""
        return None


class FixedTimeController(Controller):
    """Switch phase after ``green`` seconds of green. The environment inserts
    the 3 s transition, so the cycle is 60 s green + 3 s transition per phase
    (identical to ``scenarios/galaa/03-Multi-Agent-RL/demo.py``)."""
    name = "fixed_time"

    def __init__(self, green=60):
        self.green = green

    def act(self, obs, mask=None):
        mask = legal_mask(obs) if mask is None else mask
        phase = int(obs["phase"])
        other = 1 - phase
        if obs["green_seconds"] >= self.green and mask[other]:
            return other
        return phase


class LongestQueueController(Controller):
    """Serve the phase whose approaches have more halting vehicles
    (``queue_k`` is served by phase ``k``). Ties keep the current phase;
    illegal switches (minimum green) are never requested."""
    name = "longest_queue"

    def act(self, obs, mask=None):
        mask = legal_mask(obs) if mask is None else mask
        return masked_argmax([obs["queue_0"], obs["queue_1"]], mask,
                             prefer=int(obs["phase"]))


# --------------------------------------------------------------------- DQN

def build_q_network(n_inputs=len(DQN_FEATURES), hidden=64, n_actions=2):
    import torch.nn as nn
    return nn.Sequential(
        nn.Linear(n_inputs, hidden), nn.ReLU(),
        nn.Linear(hidden, hidden), nn.ReLU(),
        nn.Linear(hidden, n_actions),
    )


class DQNController(Controller):
    name = "dqn"

    def __init__(self, net, normalization=DQN_NORMALIZATION):
        self.net = net
        self.net.eval()
        self.normalization = normalization

    def q_values(self, obs):
        import torch
        with torch.no_grad():
            x = torch.as_tensor(dqn_features(obs, self.normalization)).unsqueeze(0)
            return self.net(x).squeeze(0).numpy()

    def act(self, obs, mask=None):
        mask = legal_mask(obs) if mask is None else mask
        return masked_argmax(self.q_values(obs), mask, prefer=int(obs["phase"]))


# ------------------------------------------------------------------- SARSA

class SARSAController(Controller):
    name = "sarsa"

    def __init__(self, table, queue_edges, green_edges):
        self.table = np.asarray(table)
        self.queue_edges = tuple(queue_edges)
        self.green_edges = tuple(green_edges)

    def state(self, obs):
        return sarsa_state(obs, self.queue_edges, self.green_edges)

    def q_values(self, obs):
        return self.table[self.state(obs)]

    def act(self, obs, mask=None):
        mask = legal_mask(obs) if mask is None else mask
        return masked_argmax(self.q_values(obs), mask, prefer=int(obs["phase"]))


# --------------------------------------------------------------- multi-agent

class MultiAgentPolicy:
    """One controller per junction; agents decide independently from their
    own local observation."""

    def __init__(self, name, controllers, checkpoint=None, max_green=None):
        self.name = name
        self.controllers = controllers
        self.checkpoint = checkpoint
        self.max_green = max_green  # None for baselines (environment mask only)

    def mask(self, obs):
        return policy_mask(obs, self.max_green) if self.max_green else legal_mask(obs)

    def act(self, observations):
        actions, masks = {}, {}
        for agent in AGENTS:
            mask = self.mask(observations[agent])
            masks[agent] = mask
            actions[agent] = int(self.controllers[agent].act(observations[agent], mask))
        return actions, masks

    def q_values(self, observations):
        return {a: self.controllers[a].q_values(observations[a]) for a in AGENTS}


def baseline_policy(name):
    if name == "fixed_time":
        return MultiAgentPolicy(name, {a: FixedTimeController() for a in AGENTS}, "rule")
    if name == "longest_queue":
        return MultiAgentPolicy(name, {a: LongestQueueController() for a in AGENTS}, "rule")
    if name == "longest_queue_max120":
        # Ablation only (not one of the four compared controllers): the
        # longest-queue rule under the same 120 s max-green mask as the
        # learned agents, to separate the effect of the rule from learning.
        return MultiAgentPolicy(name, {a: LongestQueueController() for a in AGENTS}, "rule", max_green=120)
    raise ValueError(name)


def load_policy(checkpoint):
    """Load a frozen DQN (directory with ``meta.json`` + ``*.pt``) or SARSA
    (directory with ``meta.json`` + ``q_tables.npz``) checkpoint."""
    path = Path(checkpoint)
    meta = json.loads((path / "meta.json").read_text(encoding="utf-8"))
    algo = meta["algorithm"]
    if algo == "dqn":
        import torch
        controllers = {}
        for agent in AGENTS:
            net = build_q_network(len(meta["feature_order"]), meta["hyperparameters"]["hidden"])
            state = torch.load(path / f"{agent}.pt", map_location="cpu", weights_only=True)
            net.load_state_dict(state)
            controllers[agent] = DQNController(net, meta["normalization"])
    elif algo == "sarsa":
        tables = np.load(path / "q_tables.npz")
        controllers = {
            agent: SARSAController(tables[agent], meta["queue_edges"], meta["green_edges"])
            for agent in AGENTS
        }
    else:
        raise ValueError(f"Unknown algorithm in {path}: {algo}")
    try:
        checkpoint = path.resolve().relative_to(Path(__file__).resolve().parents[2]).as_posix()
    except ValueError:
        checkpoint = path.as_posix()
    return MultiAgentPolicy(algo, controllers, checkpoint=checkpoint, max_green=meta.get("max_green_s"))


def make_policy(spec):
    """``fixed_time`` / ``longest_queue`` or a checkpoint directory."""
    if spec in ("fixed_time", "longest_queue", "longest_queue_max120"):
        return baseline_policy(spec)
    return load_policy(spec)
