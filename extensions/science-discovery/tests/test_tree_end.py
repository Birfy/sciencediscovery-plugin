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

    async def test_focus_links_only_verified_node_experiment(self):
        s, tree = self.state, self.run
        s["branches"][0]["focus"] = 0
        node = tree["nodes"][0]
        report = tree["version"]
        version = report + 1
        run = dict(version=version, run="job", summary="stored summary")
        node["experiments"] = [run]
        job = dict(id="job", method="puct", link=dict(tree=tree["id"], node=node["id"]),
                   test=[0.25, 0.125], metric="mae", direction="minimize")
        v = dict(id=version, branch=0, judgment=job)
        s["versions"].append(v)
        compact = str(ui.composer_controls(s))
        self.assertIn(f"节点实验 v{version}", compact)
        self.assertNotIn(f"cv_trace_{report}", compact)
        self.assertIn(f"cv_trace_{version}", compact)
        self.assertEqual(ui.assist.inputs(s, "review")["reviewed"]["id"], report)
        line = str(ui.node_measurement(s, tree, node, run))
        for part in ("MAE 越低越好", "0.125", "0.25", f"cv_trace_{version}", "查看溯源"):
            self.assertIn(part, line)
        self.assertNotIn("stored summary", line)
        for obj, field in ((v, "branch"), (job, "id"), (job["link"], "tree"), (job["link"], "node")):
            prior = obj[field]
            obj[field] = "other"
            self.assertNotIn(f"cv_trace_{version}", str(ui.composer_controls(s)))
            self.assertIn("stored summary", str(ui.node_measurement(s, tree, node, run)))
            obj[field] = prior
        job["test"] = []
        self.assertIn("stored summary", str(ui.node_measurement(s, tree, node, run)))
        s["versions"].pop()
        self.assertIn(f"研究树报告 v{report}", str(ui.composer_controls(s)))
        self.assertNotIn("查看溯源", str(ui.node_measurement(s, tree, node, run)))

    async def test_trace_follows_only_the_current_node_experiment(self):
        s, tree = self.state, self.run
        branch = conversation.current(s)
        branch["focus"] = 0
        versions = s["versions"]
        for index in (0, 0, 1):
            node = tree["nodes"][index]
            vid = versions[-1]["id"] + 1
            run = "experiment-" + str(vid)
            node.setdefault("experiments", []).append(dict(version=vid, run=run))
            versions.append(dict(id=vid, branch=s["active"], judgment=dict(
                id=run, link=dict(tree=tree["id"], node=node["id"]))))
        first, second = vid - 1, vid
        records = deepcopy(versions)
        self.assertTrue(ui.update(s, f"cv_trace_{first}", None))
        s.update(trace_values=first, against=first - 1, source_index=1)
        self.assertTrue(ui.update(s, "research_node", "1"))
        self.assertEqual((branch["focus"], s["page"], s["version"]), (1, "versions", second))
        self.assertFalse(set(s) & {"against", "source_index", "trace_values"})
        self.assertTrue(ui.update(s, "research_node", "0"))
        self.assertEqual(s["version"], first)
        for v, detail in ((first - 1, "trace"), (first, "diff"), (first, "read"), (tree["version"], "trace")):
            s.update(version=v, detail=detail)
            for pick in ("1", "0"):
                self.assertTrue(ui.update(s, "research_node", pick))
                self.assertEqual((s["version"], s["detail"]), (v, detail))
        self.assertEqual(versions, records)
        s.update(version=first, detail="trace")
        versions[-1]["judgment"]["link"]["tree"] = "foreign"
        self.assertTrue(ui.update(s, "research_node", "1"))
        self.assertEqual(s["page"], "tree")
        self.assertTrue(branch["showResearch"])
        self.assertNotIn(f"节点实验 v{second}", str(ui.composer_controls(s)))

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

    async def test_resume_command_does_not_recreate_branch(self):
        from types import SimpleNamespace
        s = self.state
        s.update(chat_request="old", chat_mode="tree", chat_ix=s["active"], chat_label="已恢复研究")
        restored = ui.unpack(SimpleNamespace(exists=True, value=s))
        self.assertIn("继续研究", str(ui.composer_controls(restored)))
        token = ui.study_token(restored)
        before = deepcopy(restored["branches"])
        for query in ("继续研究", "继续下一轮", "重试研究", "连续运行", "检索并启动"):
            _, kind = conversation.prepare(restored, query, [])
            self.assertIn("看板",ui.tree_command_reply(restored,kind))
            self.assertEqual(ui.study_token(restored), token)
        self.assertEqual(before,restored["branches"])
        self.assertIsNone(ui.tree_command_reply(restored, None))
        self.assertIsNone(ui.tree_command_reply(dict(restored,mode="off"), "once"))
        self.assertIn("第 2 轮", ui.tree_command_reply(restored, "once"))
