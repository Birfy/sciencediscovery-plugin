"""Regression for launch instructions leaking into the Idea Tree rubric."""
import unittest
from copy import deepcopy
from package.plugins.research import ideas, conversation


class Registration(unittest.TestCase):
    def setUp(self):
        self.state = dict(mode="off", active=0, width=1, budget=20, depth=3,
                          branches=[dict(name="主问题", notes=[])])

    def send(self, message):
        return conversation.prepare(self.state, message, [])

    def test_wait_stays_local(self):
        objective = "如何比较带限函数的导数误差？只研究无噪声的数值微分权重。不联网。"
        reply, kind = self.send("研究树：" + objective + "请只登记课题，回复已登记，等待我点击启动。不调用工具。")
        self.assertEqual(kind, "local")
        self.assertIn("已登记", reply)
        self.assertIsInstance(reply, conversation.Registration)
        self.assertFalse(ideas.can_lookup(self.state))
        self.assertNotIn("research", conversation.current(self.state))
        record = ideas.start(ideas.plan(self.state), "test")
        self.assertEqual(record["objective"], objective)
        self.assertEqual(record["nodes"][0]["hypothesis"], objective)
        self.assertFalse(any(x in record["materials"] for x in ("等待", "登记", "调用工具")))
        self.assertEqual(self.send("启动研究")[1], "once")

    def test_reuse_unchanged(self):
        self.send("/idea-tree 先验概率如何确定？\n仅登记课题。")
        b = conversation.current(self.state)
        b["research"] = ideas.start(ideas.plan(self.state), "test")
        before = deepcopy(self.state)
        msg, kind = self.send("新课题：先验概率如何确定？请只登记课题。")
        self.assertIn("原研究", msg)
        self.assertEqual(kind, "local")
        self.assertEqual(self.state, before)
        self.send("新课题：请只登记课题。\n比较均值。")
        self.assertEqual(len(self.state["branches"]), 2)
        self.assertEqual(self.state["branches"][0], before["branches"][0])
        self.assertEqual(ideas.plan(self.state)["objective"], "比较均值。")

    def test_quoted_and_scientific_content(self):
        for topic in ["只登记课题会改变评分吗？", "实验仅登记课题组的响应时间。",
                      "比较「请只登记课题，回复已登记」和其他指令。", "只登记课题，测量时间。"]:
            reply, kind = self.send("/idea-tree-team " + topic)
            self.assertIsNone(kind)
            self.assertNotIsInstance(reply, conversation.Registration)
            self.assertEqual(ideas.plan(self.state)["objective"], topic)

    def test_missing_and_long(self):
        for q in ["只登记课题。", "长"*2001 + "。请只登记课题。"]:
            reply, kind = self.send("研究树：" + q)
            self.assertEqual(kind, "local")
            self.assertIn("尚未登记", reply)
            self.assertIsNone(ideas.plan(self.state))

    def test_consent_not_taken_from_other_request(self):
        self.state["mode"] = "tree"
        self.assertEqual(self.send("实验目标。请只登记课题。")[1], "local")
        self.assertEqual(self.send("请只登记课题。")[1], None)
        self.assertEqual(ideas.plan(self.state)["objective"], "实验目标。")

    def test_title_not_identity(self):
        short = "甲"*60
        self.send("研究树：" + short + "乙")
        self.send("研究树：" + short + "。请只登记课题。")
        self.assertEqual(self.state["active"], 1)
        self.send("研究树：" + short + "\n只登记课题")
        self.assertEqual(ideas.plan(self.state)["objective"], short)
