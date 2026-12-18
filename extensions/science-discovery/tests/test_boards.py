"""Desktop board rendering uses the host's public component tree."""
import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import extension as ui


class Boards(unittest.TestCase):
    def test_version_capacity_and_trace_labels(self):
        state = dict(mode="literature", page="versions", active=0,
                     branches=[dict(name="来源", notes=[])])
        limit = ui.lab.VERSION_LIMIT
        for i in range(limit + 1):
            ui.lab.save(state, str(i), "paper " + str(i), collect=False)
        self.assertEqual(len(state["versions"]), limit)
        self.assertTrue(ui.lab.restore(state, 2))
        self.assertEqual(state["versions"][0]["id"], 3)
        def values(node):
            yield node.props.get("value")
            for child in node.children or ():
                yield from values(child)

        board = list(values(ui.view(ui.PANEL, state)))
        self.assertIn(f"成果版本　已保存 {limit} / {limit}", board)
        self.assertIn("当时额外授权的 MCP 工具", board)
        self.assertIn("保存此版本时的分支证据", board)

    def test_history_diff_pages_and_context(self):
        from package.plugins.research import version_diff as vd
        raw = list(vd.changes("a\nb", "b\na"))
        self.assertEqual(raw, [("removed", 1, None, "a"), ("context", 2, 1, "b"),
                               ("added", None, 2, "a")])
        self.assertEqual(list(vd.changes("a", "a\n"))[-1], ("added", None, 2, ""))
        self.assertEqual(len(list(vd.changes("a\n"*3000, "a"))), 3002)
        longline = "长" * 50000
        parts = vd.pages(list(vd.changes("", longline)))
        self.assertEqual("".join(bit[3] for page in parts for bit in page), longline)
        self.assertTrue(all(len(page) <= 10 for page in parts))
        before = "\n".join(str(n) for n in range(35))
        after = before.replace("10", "十")
        self.assertEqual(len(vd.compact(list(vd.changes(before, after)))), 8)
        state = dict(mode="literature", page="versions", detail="diff", active=0,
                     branches=[dict(name="A", notes=[])])
        for turn, body in enumerate((before, after)):
            ui.lab.save(state, str(turn), body, collect=False)
        state.update(detail="diff", version=2)
        def panel():return str(ui.view(ui.PANEL, state))
        self.assertIn("v1 → v2", panel())
        self.assertIn("展开 28 行未修改内容", panel())
        self.assertTrue(ui.update(state, "diff_context", None))
        self.assertIn("1 / 4", panel())
        self.assertTrue(ui.update(state, "diff_next", None))
        self.assertIn("2 / 4", panel())
        self.assertTrue(ui.update(state, "diff_previous", None))
        self.assertEqual(state["diff_page"], 0)
        self.assertTrue(ui.update(state, "version", "1"))
        self.assertNotIn("diff_page", state)
        self.assertNotIn("diff_expanded", state)
        self.assertIn("同一分支还没有更早的版本", panel())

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
        for part in ("0.999999999754678", "保留基线", "持平", "复评", "测试分片", "ed_replay", "ed_trace"):
            self.assertIn(part, board)
