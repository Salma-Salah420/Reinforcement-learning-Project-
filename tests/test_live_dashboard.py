"""Verify dashboard results and decision paths against the published artifacts."""
import csv
import unittest

from src.live.insights import reports
from src.xai.data import OUT


class DashboardTests(unittest.TestCase):
    def test_original_results_are_unchanged(self):
        with (OUT / "evaluation.csv").open(encoding="utf-8", newline="") as stream:
            self.assertEqual(reports()["evaluation"], list(csv.DictReader(stream)))

    def test_tree_paths_match_saved_decisions(self):
        data = reports()
        for example in data["examples"]:
            node = data["trees"][example["policy"]][example["agent"]]
            rules = []
            while "feature" in node:
                feature, cut = node["feature"], node["threshold"]
                left = example["observation"][feature] <= cut
                rules.append(f"{feature} {'<=' if left else '>'} {cut:g}")
                node = node["left" if left else "right"]
            self.assertEqual(rules, example["tree_rule"])
            self.assertEqual(node["phase"], example["tree_phase"])
