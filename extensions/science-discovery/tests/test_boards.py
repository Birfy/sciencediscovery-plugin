"""Desktop board rendering uses the host's public component tree."""
import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import extension as ui


class Boards(unittest.TestCase):
    def test_compare_independent_measurements(self):
        plan = dict(kind="program", status="done", direction="minimize", metric="mae")
        for a, b, delta, label in [
            (5, 4, "-20.00%", "改善"),
            (3, 3, "0", "持平"),
            (0.043542734192582, 2.828227110909798e-7, "-99.99935%", "改善"),
            (1, 1e-14, "降幅 >99.99999%", "改善"),
            (1, 0, "-100.00%", "改善"),
            (0, 3, "+3", "退步"),
            (-3, -4, "-1", "改善"),
        ]:
            with self.subTest(a=a, b=b):
                measured = ui.comparison(plan, dict(test=[a, b]))
                self.assertEqual(measured[3:5], (delta, label))
        plan["direction"] = "maximize"
        self.assertEqual(ui.comparison(plan, dict(test=[2, 1]))[4], "退步")
        self.assertIsNone(ui.comparison(plan, {}))
        plan["status"] = "failed"
        self.assertIsNone(ui.comparison(plan, dict(test=[2, 1])))

    def test_codec_uses_holdout_not_search_size(self):
        job = dict(reference=dict(size=1000), holdout=dict(size=1050),
                   nodes=[dict(size=120), dict(size=100)])
        result = ui.comparison(dict(status="done", kind="codec"), job)
        self.assertEqual(result[2:5], (("1,000", "1,050"), "+5.00%", "退步"))
        self.assertIsNone(ui.comparison(dict(status="done", kind="text"), job))

    def test_live_tree_only_labels_existing_snapshot(self):
        branch = dict(name="问题", notes=[], showResearch=True)
        s = dict(mode="tree", page="tree", active=0, branches=[branch],
                 idea_live=dict(message="第 2 轮 · 研究设计"))
        self.assertNotIn("已保存的研究树", str(ui.view(ui.PANEL, s, "tree.svg")))
        branch["research"] = {"round": 1}
        board = str(ui.view(ui.PANEL, s, "tree.svg"))
        for part in ("第 1 轮", "第 2 轮", "已保存的研究树", "tree.svg"):
            self.assertIn(part, board)
        self.assertNotIn("已保存的研究树", str(ui.view(ui.PANEL, s)))

    def test_board_handles_retained_baseline(self):
        d = dict(step=4, status="done", objective="regression", algorithm="puct",
                 kind="program", metric="mae", direction="minimize", rounds=2,
                 job=dict(winner=0, test=[2, 2], calls=2,
                          nodes=[dict(index=0, score=0.999999999754678, label="baseline.py")]))
        s = dict(mode="evolve", page="evolve", active=0,
                 branches=[dict(notes=[])], design=d)
        board = str(ui.view(ui.PANEL, s))
        for part in ("0.999999999754678", "保留基线", "持平", "复评", "独立测试", "ed_replay", "ed_trace"):
            self.assertIn(part, board)
