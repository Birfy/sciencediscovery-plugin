import unittest
from types import SimpleNamespace
from jiuwenswarm.extensions_v2.webui.schema import validate_root
from package.plugins.research import extension as ui, memory


class NativeEntry(unittest.TestCase):
    def setUp(self):
        self.state = ui.unpack(SimpleNamespace(exists=False))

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
