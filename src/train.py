"""Train the two learned traffic-signal policies of Task 4.

    python -m src.train --algo sarsa --episodes 80 --run-name main
    python -m src.train --algo dqn   --episodes 80 --run-name main
    python -m src.train --algo dqn --episodes 2 --val-every 1 --levels light --run-name smoke

Both algorithms are *independent learners*: each of the four junctions
(bridge, tahrir, mesaha, degaulle) has its own Q-table / Q-network and its own
experience, and acts only on its own local observation. Every 3 s each agent
requests phase 0 or 1; the action mask allows only the current phase until the
9 s minimum green has elapsed. Local reward = -(queue_0 + queue_1).

Episode ends
* natural termination (all trips finished): target = r (no bootstrap)
* 3,600 s cutoff (time limit, truncated): the cutoff is not part of the state,
  so the target still bootstraps from the next state, r + gamma * Q(s', .)

Checkpoints are saved every ``--val-every`` episodes, evaluated greedily
(epsilon = 0, no updates) on the validation demand, and the checkpoint with
the highest mean completion rate (ties: lower mean waiting time) is copied to
``models/<algo>/<run-name>/best``.
"""
import argparse
import csv
import json
import random
import re
import shutil
import time
from pathlib import Path

import numpy as np

from src.env.traffic_env import GalaaEnv, HORIZON, INTERVAL, MIN_GREEN
from src.agents.controllers import (
    DQNController, MultiAgentPolicy, SARSAController, build_q_network, masked_argmax,
)
from src.agents.features import (
    AGENTS, DQN_FEATURES, DQN_NORMALIZATION, SARSA_GREEN_EDGES, SARSA_QUEUE_EDGES,
    dqn_features, legal_mask, policy_mask, sarsa_state, sarsa_table_shape,
)
from src.rl.episode import run_episode
from src.rl.splits import LEVELS, ROOT, load_manifest

PHASE_MAPPING = ("action k requests phase k; phase k gives green to the approaches "
                 "counted in queue_k (k in {0, 1}); the environment inserts the 3 s "
                 "transition and rejects switches before 9 s of green")


def epsilon_at(episode, episodes, start, end, decay_fraction):
    span = max(1, int(episodes * decay_fraction))
    frac = min(1.0, episode / span)
    return start + frac * (end - start)


def eps_greedy(values, mask, eps, rng, current_phase):
    legal = np.flatnonzero(mask)
    if rng.random() < eps:
        return int(rng.choice(legal))
    return masked_argmax(values, mask, prefer=current_phase)


# ======================================================================= SARSA

class SARSALearner:
    algorithm = "sarsa"

    def __init__(self, args, rng):
        self.args, self.rng = args, rng
        shape = sarsa_table_shape(SARSA_QUEUE_EDGES, SARSA_GREEN_EDGES)
        self.q = {a: np.zeros(shape, dtype=np.float64) for a in AGENTS}
        self.visits = {a: np.zeros(shape, dtype=np.int64) for a in AGENTS}

    def hyperparameters(self):
        a = self.args
        return {"alpha": a.alpha, "gamma": a.gamma, "epsilon_start": a.eps_start,
                "epsilon_end": a.eps_end, "epsilon_decay_fraction": a.eps_decay}

    def select(self, obs, eps):
        acts = {}
        for a in AGENTS:
            s = sarsa_state(obs[a])
            acts[a] = eps_greedy(self.q[a][s], policy_mask(obs[a], self.args.max_green), eps, self.rng, int(obs[a]["phase"]))
        return acts

    def run_training_episode(self, env, eps):
        """On-policy SARSA: the bootstrap uses a' actually chosen by the
        epsilon-greedy behaviour policy in s'."""
        obs = env.obs0
        acts = self.select(obs, eps)
        returns = dict.fromkeys(AGENTS, 0.0)
        while True:
            next_obs, rewards, terminated, truncated, info = env.step(acts)
            next_acts = self.select(next_obs, eps)
            for a in AGENTS:
                s, s2 = sarsa_state(obs[a]), sarsa_state(next_obs[a])
                r = rewards[a] / self.args.reward_scale
                target = r if terminated else r + self.args.gamma * self.q[a][s2 + (next_acts[a],)]
                idx = s + (acts[a],)
                self.q[a][idx] += self.args.alpha * (target - self.q[a][idx])
                self.visits[a][idx] += 1
                returns[a] += rewards[a]
            obs, acts = next_obs, next_acts
            if terminated or truncated:
                return returns, info, terminated

    def frozen_policy(self, checkpoint=None):
        ctrl = {a: SARSAController(self.q[a].copy(), SARSA_QUEUE_EDGES, SARSA_GREEN_EDGES) for a in AGENTS}
        return MultiAgentPolicy("sarsa", ctrl, checkpoint, max_green=self.args.max_green)

    def save(self, path, meta):
        path.mkdir(parents=True, exist_ok=True)
        np.savez(path / "q_tables.npz", **self.q)
        np.savez(path / "visit_counts.npz", **self.visits)
        meta = {**meta,
                "state_encoding": "(queue_0 bin, queue_1 bin, phase, green_seconds bin); "
                                  "bin = numpy.digitize(value, edges)",
                "queue_edges": list(SARSA_QUEUE_EDGES),
                "green_edges": list(SARSA_GREEN_EDGES),
                "table_shape": list(self.q[AGENTS[0]].shape),
                "table_axes": ["queue_0_bin", "queue_1_bin", "phase", "green_bin", "action"]}
        (path / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")


# ========================================================================= DQN

class ReplayBuffer:
    """Fixed-size FIFO experience replay (O(1) random access)."""

    def __init__(self, capacity):
        self.capacity, self.data, self.pos = capacity, [], 0

    def append(self, item):
        if len(self.data) < self.capacity:
            self.data.append(item)
        else:
            self.data[self.pos] = item
        self.pos = (self.pos + 1) % self.capacity

    def __len__(self):
        return len(self.data)

    def __getitem__(self, i):
        return self.data[i]


class DQNLearner:
    algorithm = "dqn"

    def __init__(self, args, rng):
        import torch
        self.torch = torch
        torch.manual_seed(args.seed)
        torch.set_num_threads(1)
        self.args, self.rng = args, rng
        self.online = {a: build_q_network(len(DQN_FEATURES), args.hidden) for a in AGENTS}
        self.target = {a: build_q_network(len(DQN_FEATURES), args.hidden) for a in AGENTS}
        for a in AGENTS:
            self.target[a].load_state_dict(self.online[a].state_dict())
        self.opt = {a: torch.optim.Adam(self.online[a].parameters(), lr=args.lr) for a in AGENTS}
        self.buffer = {a: ReplayBuffer(args.buffer) for a in AGENTS}
        self.np_rng = np.random.default_rng(args.seed)
        self.env_steps = 0
        self.grad_steps = 0
        self.losses = []

    def hyperparameters(self):
        a = self.args
        return {"gamma": a.gamma, "lr": a.lr, "batch_size": a.batch, "buffer_size": a.buffer,
                "target_update_every_grad_steps": a.target_every, "train_every_env_steps": a.train_every,
                "warmup_transitions": a.warmup, "hidden": a.hidden, "loss": "smooth_l1 (Huber)",
                "optimizer": "Adam", "epsilon_start": a.eps_start, "epsilon_end": a.eps_end,
                "epsilon_decay_fraction": a.eps_decay, "reward_scale": a.reward_scale}

    def q(self, agent, obs):
        with self.torch.no_grad():
            return self.online[agent](self.torch.as_tensor(dqn_features(obs)).unsqueeze(0)).squeeze(0).numpy()

    def update(self, agent):
        torch = self.torch
        buf = self.buffer[agent]
        batch = [buf[i] for i in self.np_rng.integers(0, len(buf), self.args.batch)]
        s, a, r, s2, m2, done = map(np.array, zip(*batch))
        s, s2 = torch.as_tensor(s), torch.as_tensor(s2)
        a = torch.as_tensor(a, dtype=torch.int64)
        r = torch.as_tensor(r, dtype=torch.float32)
        m2 = torch.as_tensor(m2, dtype=torch.bool)
        done = torch.as_tensor(done, dtype=torch.float32)
        q = self.online[agent](s).gather(1, a.unsqueeze(1)).squeeze(1)
        with torch.no_grad():
            q2 = self.target[agent](s2).masked_fill(~m2, -1e9).max(1).values  # next-state mask
            target = r + self.args.gamma * (1.0 - done) * q2
        loss = torch.nn.functional.smooth_l1_loss(q, target)
        self.opt[agent].zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(self.online[agent].parameters(), 10.0)
        self.opt[agent].step()
        return loss.item()

    def run_training_episode(self, env, eps):
        obs = env.obs0
        returns = dict.fromkeys(AGENTS, 0.0)
        while True:
            acts = {a: eps_greedy(self.q(a, obs[a]), policy_mask(obs[a], self.args.max_green), eps, self.rng, int(obs[a]["phase"]))
                    for a in AGENTS}
            next_obs, rewards, terminated, truncated, info = env.step(acts)
            self.env_steps += 1
            for a in AGENTS:
                # done flag only on natural termination; truncation bootstraps
                self.buffer[a].append((dqn_features(obs[a]), acts[a], rewards[a] / self.args.reward_scale,
                                       dqn_features(next_obs[a]), policy_mask(next_obs[a], self.args.max_green), float(terminated)))
                returns[a] += rewards[a]
            if self.env_steps % self.args.train_every == 0 and len(self.buffer[AGENTS[0]]) >= self.args.warmup:
                for a in AGENTS:
                    self.losses.append(self.update(a))
                self.grad_steps += 1
                if self.grad_steps % self.args.target_every == 0:
                    for a in AGENTS:
                        self.target[a].load_state_dict(self.online[a].state_dict())
            obs = next_obs
            if terminated or truncated:
                return returns, info, terminated

    def frozen_policy(self, checkpoint=None):
        import copy
        ctrl = {a: DQNController(copy.deepcopy(self.online[a]), DQN_NORMALIZATION) for a in AGENTS}
        return MultiAgentPolicy("dqn", ctrl, checkpoint, max_green=self.args.max_green)

    def save(self, path, meta):
        path.mkdir(parents=True, exist_ok=True)
        for a in AGENTS:
            self.torch.save(self.online[a].state_dict(), path / f"{a}.pt")
        meta = {**meta, "feature_order": list(DQN_FEATURES), "normalization": DQN_NORMALIZATION,
                "network": f"MLP {len(DQN_FEATURES)}-{self.args.hidden}-{self.args.hidden}-2, ReLU",
                "grad_steps": self.grad_steps, "env_steps": self.env_steps}
        (path / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")


# ===================================================================== driver

class _Env:
    """GalaaEnv + the first observation, started on a given route file."""

    def __init__(self):
        self.env = GalaaEnv()
        self.obs0 = None

    def start(self, route_file, seed):
        self.obs0 = self.env.reset(seed=seed, sumo_args=["--route-files", str((ROOT / route_file).resolve())])

    def step(self, actions):
        return self.env.step(actions)

    def close(self):
        self.env.close()


def validate(learner, checkpoint, val_rows):
    policy = learner.frozen_policy(checkpoint)
    results = []
    for row in val_rows:
        m = run_episode(policy, ROOT / row["file"], row["sumo_seed"], scenario=row["scenario"], split="val")
        results.append({"scenario": row["scenario"], "file": row["file"], **m})
    mean_wait = float(np.mean([r["mean_waiting_time_s"] for r in results]))
    completion = float(np.mean([r["completion_rate"] for r in results]))
    return mean_wait, completion, results


def balanced_schedule(rows, episodes, seed):
    """Each full block visits every training file once, independent of exploration."""
    if not rows:
        raise ValueError("Empty training set")
    rng = random.Random(seed)
    plan = []
    while len(plan) < episodes:
        plan.extend(rng.sample(rows, len(rows)))
    return plan[:episodes]


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--algo", choices=["sarsa", "dqn"], required=True)
    p.add_argument("--episodes", type=int, default=80)
    p.add_argument("--val-every", type=int, default=10)
    p.add_argument("--levels", nargs="+", default=list(LEVELS), choices=LEVELS)
    p.add_argument("--schedule-seed", type=int, default=None,
                   help="Freeze a separate, balanced training order shared across algorithms")
    p.add_argument("--seed", type=int, default=0, help="training seed (exploration, file order, init)")
    p.add_argument("--run-name", default="main", help="new directory name under models/<algo>")
    p.add_argument("--gamma", type=float, default=0.99)
    p.add_argument("--max-green", type=int, default=120, help="learned-policy max green (s); 0 disables")
    p.add_argument("--eps-start", type=float, default=1.0)
    p.add_argument("--eps-end", type=float, default=0.05)
    p.add_argument("--eps-decay", type=float, default=0.6, help="fraction of episodes for linear decay")
    p.add_argument("--reward-scale", type=float, default=10.0, help="rewards divided by this for learning")
    # SARSA
    p.add_argument("--alpha", type=float, default=0.1)
    # DQN
    p.add_argument("--lr", type=float, default=1e-3)
    p.add_argument("--batch", type=int, default=64)
    p.add_argument("--buffer", type=int, default=50_000)
    p.add_argument("--warmup", type=int, default=1_000)
    p.add_argument("--train-every", type=int, default=2)
    p.add_argument("--target-every", type=int, default=250)
    p.add_argument("--hidden", type=int, default=64)
    args = p.parse_args(argv)

    if not re.fullmatch(r"[A-Za-z0-9_-][A-Za-z0-9_.-]*", args.run_name) or args.run_name.endswith("."):
        p.error("--run-name must be a single directory name (letters, numbers, '.', '_' or '-').")
    out = ROOT / "models" / args.algo / args.run_name
    try:
        out.mkdir(parents=True, exist_ok=False)
    except FileExistsError:
        p.error(f"Training run already exists: {out}. Choose a new --run-name.")

    rng = random.Random(args.seed)
    np.random.seed(args.seed)
    train_rows = [r for r in load_manifest("train") if r["scenario"] in args.levels]
    val_rows = [r for r in load_manifest("val") if r["scenario"] in args.levels]
    learner = SARSALearner(args, rng) if args.algo == "sarsa" else DQNLearner(args, rng)

    plan = (balanced_schedule(train_rows, args.episodes, args.schedule_seed)
            if args.schedule_seed is not None else None)
    base_meta = {
        "schedule_seed": args.schedule_seed,
        "episode_plan": [r["file"] for r in plan] if plan else None,
        "algorithm": args.algo,
        "agents": list(AGENTS),
        "parameter_sharing": False,
        "phase_mapping": PHASE_MAPPING,
        "decision_interval_s": INTERVAL, "minimum_green_s": MIN_GREEN, "horizon_s": HORIZON,
        "reward": "-(queue_0 + queue_1) per agent, divided by reward_scale for learning",
        "terminal_handling": "natural termination: target=r; 3600 s truncation: bootstrap from s'",
        "hyperparameters": learner.hyperparameters(),
        "max_green_s": args.max_green or None,
        "policy_mask": "environment mask (switch only after 9 s green) plus, for learned agents, "
                       "hold removed after max_green_s of green while the other phase has a queue",
        "training_seed": args.seed,
        "train_files": [{k: r[k] for k in ("file", "sha256", "demand_seed", "sumo_seed")} for r in train_rows],
        "validation_files": [{k: r[k] for k in ("file", "sha256", "demand_seed", "sumo_seed")} for r in val_rows],
        "command": "python -m src.train " + " ".join(argv) if argv else None,
    }
    (out / "config.json").write_text(json.dumps({"args": vars(args), **base_meta}, indent=2), encoding="utf-8")

    log_f = open(out / "training_log.csv", "w", newline="", encoding="utf-8")
    log = csv.writer(log_f)
    log.writerow(["episode", "scenario", "file", "epsilon", "return_total", *[f"return_{a}" for a in AGENTS],
                  "end_time_s", "remaining", "terminated", "wallclock_s"])
    val_f = open(out / "validation.csv", "w", newline="", encoding="utf-8")
    vlog = csv.writer(val_f)
    vlog.writerow(["episode", "checkpoint", "scenario", "mean_waiting_time_s", "completion_rate", "arrived",
                   "scheduled", "episode_return"])

    env = _Env()
    best = None
    started = time.time()
    try:
        for ep in range(1, args.episodes + 1):
            row = plan[ep - 1] if plan else rng.choice(train_rows)
            eps = epsilon_at(ep - 1, args.episodes, args.eps_start, args.eps_end, args.eps_decay)
            t0 = time.time()
            env.start(row["file"], row["sumo_seed"])
            returns, info, terminated = learner.run_training_episode(env, eps)
            total = sum(returns.values())
            log.writerow([ep, row["scenario"], row["file"], round(eps, 4), total, *[returns[a] for a in AGENTS],
                          info["time"], info["remaining"], terminated, round(time.time() - t0, 1)])
            log_f.flush()
            print(f"[{args.algo}] ep {ep:3d}/{args.episodes} {row['scenario']:6s} eps={eps:.3f} "
                  f"return={total:9.0f} end={info['time']}s remaining={info['remaining']} "
                  f"({time.time() - t0:.0f}s)", flush=True)

            if ep % args.val_every == 0 or ep == args.episodes:
                ckpt = out / f"ep_{ep:03d}"
                learner.save(ckpt, {**base_meta, "episode": ep})
                mean_wait, completion, results = validate(learner, ckpt.relative_to(ROOT).as_posix(), val_rows)
                for r in results:
                    vlog.writerow([ep, ckpt.name, r["scenario"], r["mean_waiting_time_s"], r["completion_rate"],
                                   r["arrived"], r["scheduled"], r["episode_return"]])
                val_f.flush()
                print(f"[{args.algo}] validation ep {ep}: mean wait {mean_wait:.1f}s, "
                      f"completion {completion:.3f}", flush=True)
                key = (-round(completion, 6), mean_wait)
                if best is None or key < best[0]:
                    best = (key, ep, ckpt, mean_wait, completion)
    finally:
        env.close()
        log_f.close()
        val_f.close()

    _, ep, ckpt, mean_wait, completion = best
    best_dir = out / "best"
    shutil.copytree(ckpt, best_dir)
    meta = json.loads((best_dir / "meta.json").read_text(encoding="utf-8"))
    meta.update({"selected_episode": ep, "selection_rule": "highest mean validation completion rate "
                 "(ties: lower mean waiting time)", "validation_mean_waiting_time_s": mean_wait,
                 "validation_completion_rate": completion, "selected_from": ckpt.relative_to(ROOT).as_posix()})
    (best_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"[{args.algo}] selected episode {ep} -> {best_dir.relative_to(ROOT).as_posix()} "
          f"(validation mean wait {mean_wait:.1f}s, completion {completion:.3f}); "
          f"total {time.time() - started:.0f}s")


if __name__ == "__main__":
    import sys
    main(sys.argv[1:])
