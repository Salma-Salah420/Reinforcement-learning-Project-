"""Training-return curves and held-out performance plots for Task 4.

    python -m src.rl.plots      # reads models/*/main/training_log.csv and reports/task4/runs.csv
"""
import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports" / "task4"

# Fixed categorical order (validated palette: blue, orange, aqua, yellow).
COLORS = {"fixed_time": "#257de0", "longest_queue": "#f47230", "dqn": "#00b894", "sarsa": "#f2a600"}
LABELS = {"fixed_time": "Fixed-time 60/3", "longest_queue": "Longest queue", "dqn": "DQN", "sarsa": "SARSA"}
LEVEL_COLORS = {"light": "#257de0", "medium": "#f47230", "heavy": "#00b894"}
TEXT, GRID = "#333333", "#e5e5e5"


def _style(ax):
    ax.spines[["top", "right"]].set_visible(False)
    ax.spines[["left", "bottom"]].set_color("#999999")
    ax.tick_params(colors=TEXT, labelsize=9)
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)


def return_curves(run="main"):
    fig, axes = plt.subplots(1, 2, figsize=(12, 4.2), sharey=False)
    for ax, algo in zip(axes, ["dqn", "sarsa"]):
        path = ROOT / "models" / algo / run / "training_log.csv"
        if not path.exists():
            ax.set_title(f"{algo.upper()}: no training log")
            continue
        log = pd.read_csv(path)
        for level, color in LEVEL_COLORS.items():
            sub = log[log.scenario == level]
            if sub.empty:
                continue
            ax.plot(sub.episode, sub.return_total, "o", ms=4, color=color, alpha=0.45)
            smooth = sub.return_total.rolling(5, min_periods=1).mean()
            ax.plot(sub.episode, smooth, "-", lw=2, color=color, label=f"{level} (5-episode mean)")
        ax.set_yscale("symlog", linthresh=1000)
        ax.set_title(f"{algo.upper()} training return (sum of 4 agents, per episode)", color=TEXT, fontsize=11)
        ax.set_xlabel("Episode", color=TEXT)
        ax.set_ylabel("Return = -sum of queues (symlog)", color=TEXT)
        _style(ax)
        ax.legend(frameon=False, fontsize=8)
    fig.tight_layout()
    fig.savefig(OUT / "training_returns.png", dpi=150)
    plt.close(fig)

    # validation curves (checkpoint selection)
    fig, ax = plt.subplots(figsize=(7, 4))
    for algo in ["dqn", "sarsa"]:
        path = ROOT / "models" / algo / run / "validation.csv"
        if not path.exists():
            continue
        v = pd.read_csv(path).groupby("episode").mean_waiting_time_s.mean()
        ax.plot(v.index, v.values, "-o", lw=2, ms=6, color=COLORS[algo], label=LABELS[algo])
    ax.set_title("Validation mean waiting time per checkpoint (mean of light/medium/heavy)", color=TEXT,
                 fontsize=10)
    ax.set_xlabel("Training episode", color=TEXT)
    ax.set_ylabel("Mean waiting time (s)", color=TEXT)
    _style(ax)
    ax.legend(frameon=False)
    fig.tight_layout()
    fig.savefig(OUT / "validation_curve.png", dpi=150)
    plt.close(fig)


def heldout_plot(results_file=None):
    results_file = Path(results_file) if results_file is not None else OUT / "runs.csv"
    runs = pd.read_csv(results_file)
    order = [c for c in COLORS if c in set(runs.controller)]
    levels = [l for l in ["light", "medium", "heavy"] if l in set(runs.scenario)]
    fig, axes = plt.subplots(2, len(levels), figsize=(4.2 * len(levels), 7.2), squeeze=False)
    for j, level in enumerate(levels):
        sub = runs[runs.scenario == level]
        for i, (metric, title, fmt) in enumerate([
            ("mean_waiting_time_s", "Mean waiting time per scheduled vehicle (s)", "{:.0f}"),
            ("completion_rate", "Completion rate (arrived / scheduled at cutoff)", "{:.2f}"),
        ]):
            ax = axes[i, j]
            means = [sub[sub.controller == c][metric].mean() for c in order]
            x = np.arange(len(order))
            ax.bar(x, means, width=0.6, color=[COLORS[c] for c in order], edgecolor="white", linewidth=2)
            for c_i, c in enumerate(order):  # individual runs as dots
                vals = sub[sub.controller == c][metric].values
                ax.plot(np.full(len(vals), c_i), vals, "o", ms=5, color="#333333", alpha=0.6)
            for xi, m in zip(x, means):
                ax.annotate(fmt.format(m), (xi, m), textcoords="offset points", xytext=(0, 4),
                            ha="center", fontsize=9, color=TEXT)
            ax.set_xticks(x, [LABELS[c] for c in order], rotation=20, fontsize=8)
            if metric == "completion_rate":
                ax.set_ylim(0, 1.12)
            ax.set_title(f"{level}: {title}", fontsize=9, color=TEXT)
            _style(ax)
    fig.suptitle("Held-out test demand (2 unseen route files per level; dots = individual runs)",
                 color=TEXT, fontsize=11)
    fig.tight_layout()
    fig.savefig(results_file.parent / "heldout_performance.png", dpi=150)
    plt.close(fig)


def main(argv=None):
    p = argparse.ArgumentParser()
    p.add_argument("--run", default="main")
    p.add_argument("--runs", type=Path, help="plot this evaluation CSV alongside its results")
    args = p.parse_args(argv)
    if args.runs is not None:
        heldout_plot(args.runs)
        return
    OUT.mkdir(parents=True, exist_ok=True)
    return_curves(args.run)
    if (OUT / "runs.csv").exists():
        heldout_plot()
    print("wrote", ", ".join(p.name for p in OUT.glob("*.png")))


if __name__ == "__main__":
    main()
