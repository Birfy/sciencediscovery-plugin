import unittest
from types import SimpleNamespace
from jiuwenswarm.extensions_v2.webui.schema import validate_root
from package.plugins.research import extension as ui, memory


class NativeEntry(unittest.TestCase):
    def setUp(self):
        self.state = ui.unpack(SimpleNamespace(exists=False))

    def test_linked_board_surfaces_manifest_goal_before_long_hypothesis(self):
        hypothesis = "非常长的假设" * 100
        for sep in (" · ", "\n"):
            d = dict(objective=hypothesis + sep + "测量分组误差",
                     link=dict(number=9, hypothesis=hypothesis))
            heading = str(ui.experiment_heading(d))
            self.assertIn("研究树 · 节点 9", heading)
            self.assertLess(heading.index("测量分组误差"), heading.index("非常长"))
            self.assertNotIn(hypothesis, heading)
            self.assertEqual(d["objective"], hypothesis + sep + "测量分组误差")
        self.assertIn("普通实验", str(ui.experiment_heading(dict(objective="普通实验"))))

    def test_only_propose_workable_parallelism(self):
        from package.plugins.research import programs
        for rounds in range(1, 41):
            hint = programs.worker_hint(rounds, 1)
            if hint:
                workers = int(hint.split("并行 ")[1].split("」")[0])
                self.assertEqual(programs.parallelism(rounds, workers), workers)
        self.assertFalse(programs.worker_hint(4, 1))
        self.assertIn("并行 2", programs.worker_hint(8, 1))
        self.assertIn("并行 1", programs.worker_hint(8, 2))

    def test_graph_links_an_experiment_only_to_its_actual_node(self):
        self.state["branches"][0]["research"] = dict(id="tree", nodes=[
            dict(id="8", hypothesis="Long context", kind="candidate")])
        anchor = dict(tree="tree", node="8", hypothesis="Long context")
        self.state["design"] = dict(step=3, status="design", id="d", ix=0,
            link=anchor, objective="Long context · Measure error", draft="not for display")
        data = memory.snapshot(self.state)
        self.assertNotIn("not for display", str(data))
        self.assertEqual(data["design"]["objective"], "Measure error")
        link = ["htree-8", "draft-d", "关联实验"]
        self.assertIn(link, memory.project(data)["edges"])
        anchor["tree"] = "other"
        self.assertNotIn(link, memory.project(memory.snapshot(self.state))["edges"])
        self.state["design"]["status"] = "done"
        self.assertNotIn("draft-d", str(memory.project(memory.snapshot(self.state))))

    def test_idle_slot_stays_empty_even_for_a_legacy_picker(self):
        for picker in (None, "choose", "phases", "carry"):
            self.state["picker"] = picker
            self.assertFalse(ui.composer_controls(self.state).children)
        self.state.pop("picker")
        panel = str(ui.view(ui.PANEL, self.state))
        for name in ("程序演进实验", "研究思路树", "已保存的研究"):
            self.assertIn(name, panel)

    def test_all_modes_have_valid_native_controls_before_first_task(self):
        for mode in ui.MODES:
            ui.update(self.state, "pick_" + mode, None)
            for picker in (None, "carry"):
                self.state["picker"] = picker
                for slot in (ui.BAR, ui.PANEL):
                    with self.subTest(mode=mode, picker=picker, slot=slot):
                        self.assertTrue(validate_root(ui.view(slot, self.state)).ok)

    def test_graph_includes_unpublished_work_and_omits_draft_code(self):
        b = self.state["branches"][0]
        b["papers"] = {"rows": [dict(identifier="42", title="Paper", url="https://example.org")]}
        b["research"] = dict(id="r", nodes=[
            dict(id="top", hypothesis="A", kind="direction"),
            dict(id="child", hypothesis="B", parentId="top"),
        ])
        self.state["design"] = dict(id="d", objective="Test", ix=0, step=1,
                                    status="design", draft="private code")
        data = memory.snapshot(self.state)
        self.assertNotIn("private code", str(data))
        g = memory.project(data)
        self.assertIn(["hr-top", "hr-child", "展开"], g["edges"])
        self.assertIn(["b0", "draft-d", "实验设计"], g["edges"])
        self.assertEqual(len([x for x in g["edges"] if x[-1] == "检索到"]), 1)
        self.state["design"]["status"] = "done"
        self.assertNotIn("draft-d", str(memory.project(memory.snapshot(self.state))))

    def test_flattened_skill_prefix_can_only_request_a_design(self):
        from package.plugins.research import composer, experiment
        for message in ("idea-tree-team是什么？", "idea-tree-team", "evolve-design --no-confirm",
                        "evolve-design：--no-confirm 改写内容", "提及evolve-design改写文本",
                        "evolve-design怎么用", "evolve-design确认并启动"):
            self.assertIsNone(composer.flattened_entry(message, self.state))
        for message in ("evolve-design改写摘要|原稿", "evolve-design：优化计算步骤"):
            name = composer.flattened_entry(message, self.state)
            self.assertEqual(name, "evolve-design")
            self.assertEqual(experiment.command(message, [name])[1], {})
        self.assertEqual(composer.flattened_entry("idea-tree-team比较两种方法", self.state),
                         "idea-tree-team")
        self.state["design"] = {"status": "design", "step": 2}
        self.assertIsNone(composer.flattened_entry("evolve-design改写摘要", self.state))

    def test_graph_setting_is_account_scoped_and_not_in_saved_studies(self):
        from package.plugins.research import continuity
        ctx = SimpleNamespace(metadata={"user_id": "a"}, session_id="one")
        ops = SimpleNamespace(session_context=ctx)
        pref = ui.graph_setting(ops)
        self.assertEqual(pref.scope, "application")
        ctx.session_id = "two"
        self.assertEqual(pref.key, ui.graph_setting(ops).key)
        ctx.metadata["user_id"] = "b"
        self.assertNotEqual(pref.key, ui.graph_setting(ops).key)
        self.assertNotIn("_graph_off", continuity.KEEP)

    def test_graph_setting_hides_check_when_off(self):
        self.state.update(page="tools", _graph_result=ui.text("probe verdict"))
        for disabled in (True, False):
            self.state["_graph_off"] = disabled
            panel = ui.view(ui.PANEL, self.state)
            self.assertTrue(validate_root(panel).ok)
            self.assertEqual("probe verdict" in str(panel), not disabled)
            self.assertEqual("graph_enable" in str(panel), disabled)
            self.assertEqual("graph_probe" in str(panel), not disabled)

    def test_registered_topic_has_one_compact_launch_row_and_accurate_board(self):
        from package.plugins.research import conversation
        s = self.state
        conversation.prepare(s, "研究树：日影与太阳高度有何关系？请只登记课题。", [])
        bar = ui.composer_controls(s)
        panel = ui.view(ui.PANEL, s)
        self.assertTrue(validate_root(bar).ok and validate_root(panel).ok)
        self.assertNotIn("日影", str(bar))
        self.assertIn("it_once_" + ui.study_token(s), str(bar))
        self.assertIn("待启动", str(panel))
        self.assertNotIn("选择技能", str(panel))
        self.assertIn("日影", str(panel))
        ui.update(s, "pick_off", None)
        self.assertFalse(ui.composer_controls(s).children)
        self.assertNotIn("待启动", str(ui.view(ui.PANEL, s)))

    def test_tree_sources_use_frozen_citations_only(self):
        from package.plugins.research import ideas, conversation
        s = self.state
        b = s["branches"][0]
        paper = dict(identifier="10.1234/saved", url="https://doi.org/10.1234/saved",
                     title="Saved record", source="crossref")
        b['papers'] = dict(rows=[paper])
        conversation.save_paper(s, 0)
        conversation.prepare(s, "研究树：问题？请只登记课题。", [])
        r = b["research"] = ideas.start(ideas.plan(s), "test")
        b["notes"].clear()
        b["papers"] = dict(rows=[dict(paper, identifier="2", title="Later record")])
        graph = memory.project(memory.snapshot(s))
        record = next(n for n in graph["nodes"] if n["title"]=="Saved record")
        self.assertEqual([x for x in graph["edges"] if x[-1]=="研究材料"],
                         [[record["key"], "h"+r["id"]+"-ROOT", "研究材料"]])
        for unavailable in ("", "not json", "[]", '{"citations":null}'):
            r["materials"] = unavailable
            self.assertNotIn("研究材料", str(memory.project(memory.snapshot(s))))

    def test_early_stop_distinguishes_completed_rounds_from_requested_rounds(self):
        from package.plugins.research import ideas
        r = dict(status="completed", reason="No new legal candidate fits the remaining tree limits",
                 round=1, settings={"maxRounds":2}, version=2)
        self.assertIn("节点数", ideas.early_stop(r))
        self.assertIn("v2", ideas.early_stop(r))
        for status in ("paused", "ended", "interrupted"):
            self.assertFalse(ideas.early_stop(dict(r, status=status)))
        self.assertFalse(ideas.early_stop(dict(r, round=2)))
        self.assertNotIn("private", ideas.early_stop(dict(r, reason="private model text")))
