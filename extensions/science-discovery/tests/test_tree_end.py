"""Ending a study is a confirmed, revision-specific transition."""
import unittest
from copy import deepcopy
from package.plugins.research import ideas, extension as ui, agent_tools, conversation
from test_native92 import Local


class EndStudy(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.state = s = dict(mode="off", active=0, width=1, budget=100, depth=5,
                              branches=[dict(name="主问题", notes=[])])
        conversation.prepare(s, "研究树：比较求积误差", [])
        await ideas.execute(s, ideas.plan(s), "fixture", Local())
        self.run = conversation.current(s)["research"]
        self.finish = "it_finish_" + ui.study_token(s)

    async def test_cancel_then_end_keeps_results(self):
        s = self.state
        versions = deepcopy(s["versions"])
        nodes = deepcopy(self.run["nodes"])
        self.assertIn("结束研究", str(ui.chat_card(s)))
        self.assertTrue(ui.end_action(s, self.finish))
        nonce = s["end_prompt"]["nonce"]
        self.assertIn("确认结束", str(ui.chat_card(s)))
        self.assertTrue(ui.end_action(s, "it_keep_" + nonce))
        self.assertTrue(ideas.plan(s))
        self.assertTrue(ui.end_action(s, self.finish))
        self.assertFalse(ui.end_action(s, "it_end_" + nonce))
        self.assertTrue(ui.end_action(s, "it_end_" + s["end_prompt"]["nonce"]))
        self.assertFalse(ideas.plan(s))
        self.assertEqual(agent_tools.study(s)["status"], "ended")
        self.assertFalse(agent_tools.study(s)["canResume"])
        self.assertEqual(self.run["reason"], "Ended by user")
        self.assertEqual(s["versions"], versions)
        self.assertEqual(self.run["nodes"], nodes)
        self.assertNotIn("继续研究", str(ui.chat_card(s)))
        self.assertFalse(ui.end_action(s, self.finish))

    async def test_scope_and_progress_guard(self):
        s = self.state
        self.assertTrue(ui.end_action(s, self.finish))
        key = "it_end_" + s["end_prompt"]["nonce"]
        s["idea_live"] = dict(token="fresh", message="running")
        self.assertFalse(ui.end_action(s, key))
        self.assertIn("it_stop_fresh", str(ui.tree_launch(s)))
        self.assertIsNone(agent_tools.study(s)["modelTokens"])
        s.pop("idea_live")
        self.run.update(updatedAt="newer", usageKnown=False)
        self.assertFalse(ui.end_action(s, key))
        self.assertIsNone(agent_tools.study(s)["modelTokens"])
        self.assertTrue(ideas.plan(s))

    async def test_unanchored_footer_only_links_to_own_research(self):
        s = self.state
        own = self.run["version"]
        s["versions"].append(dict(id=own + 1, branch=s["active"], text="unrelated", sha="abc"))
        compact = str(ui.composer_controls(s))
        self.assertIn(f"cv_trace_{own}", compact)
        self.assertEqual(ui.assist.inputs(s, "review")["reviewed"]["id"], own)
        self.assertNotIn(f"cv_trace_{own + 1}", compact)
        self.assertNotIn("模型加权评分", compact)
        self.assertIn("模型加权评分", str(ui.chat_card(s)))
        self.assertIn("继续研究", compact)
        self.assertIn("结束研究", compact)
        self.assertTrue(ui.end_action(s, self.finish))
        self.assertIn("确认结束", str(ui.composer_controls(s)))

    async def test_local_tree_actions_stay_on_composer(self):
        from types import SimpleNamespace
        s = self.state
        s.update(chat_request="old", chat_mode="tree", chat_ix=s["active"],
                 chat_note="已添加为当前分支的证据 1，内容待核实。")
        restored = ui.unpack(SimpleNamespace(exists=True, value=s))
        self.assertIsNone(restored["chat_request"])
        self.assertIn("继续研究", str(ui.composer_controls(restored)))
        self.assertIn("结束研究", str(ui.composer_controls(restored)))
        self.assertNotIn("chat_note", restored)
        self.assertEqual(s["chat_request"], "old")
        data = dict(mode="tree", request_id="new", local_reply="已切换到研究节点 2。")
        self.assertIsNone(ui.message_anchor(data))
        self.assertEqual(ui.message_anchor(dict(data, local_reply=None)), "new")
        self.assertEqual(ui.message_anchor(dict(data, mode="literature")), "new")
