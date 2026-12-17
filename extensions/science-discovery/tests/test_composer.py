import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import lab, composer


def msg(content, **kw):
    envelope = dict(
        type="user input",
        origin_kind="external_user_authored",
        source="web",
        content=content,
    )
    return "你收到一条消息：\n" + json.dumps({**envelope, **kw}, ensure_ascii=False)


class ComposerTest(unittest.TestCase):
    def setUp(self):
        self.s = dict(active=0, mode="off", branches=[dict(name="主问题", notes=[])])

    def send(self, q, **kw):
        return composer.apply(self.s, msg(q, **kw))

    def test_chip(self):
        self.assertIsNone(self.send("sd-idea-tree-team讨论绿地"))
        self.send(
            "sd-idea-tree-team\u200b请展开研究树：绿地",
            skills_to_use=["sd-idea-tree-team"],
        )
        self.assertEqual(self.s["mode"], "tree")
        self.assertEqual(self.s["branches"][0]["name"], "绿地")

    def test_untrusted(self):
        for kw in [
            dict(origin_kind="internal"),
            dict(type="tool"),
            dict(source="agent"),
        ]:
            self.assertIsNone(self.send("研究树：树冠", **kw))
        for q in [
            "这里引用研究树：树冠",
            msg("研究树：树冠"),
            "新建分支：树冠",
            "切换分支 2",
        ]:
            self.assertIsNone(self.send(q))
        self.assertEqual(self.s["mode"], "off")

    def test_branch_notes(self):
        self.send("研究树：气候")
        lab.save(self.s, "first", "- 子问题 · 绿地\n- 子问题 · 温度")
        self.send("切换分支 2：请核实")
        self.send("记证据：测试资料")
        self.send("记证据：测试资料")
        facts = json.loads(composer.facts(self.s))
        self.assertEqual(facts["notes"], ["测试资料"])
        self.assertEqual(facts["path"], ["气候", "绿地"])
        self.send("节点 3")
        self.assertNotIn("测试资料", composer.facts(self.s))
        self.send("返回上一级")
        self.assertEqual(self.s["active"], 0)

    def test_local_edits_and_followup(self):
        self.assertIsNone(self.send("新建分支：未开启"))
        self.send("研究树：降温")
        for q in ("新建分支：绿地", "记证据：记录一", "记证据：记录一", "返回上一级",
                  "切换分支 2", "回到主问题", "节点 99"):
            self.assertIsInstance(self.send(q), composer.LocalEdit)
        self.assertEqual(self.s["branches"][1]["notes"], ["记录一"])
        self.assertNotIsInstance(self.send("切换分支 2：分析证据"), composer.LocalEdit)
        self.assertIsNone(self.send("添加证据：外部资料", origin_kind="internal"))

    def test_control(self):
        self.send("研究树：降温")
        action = self.send("新建分支：绿地")
        self.assertIsInstance(action, composer.Notice)
        lab.save(
            self.s,
            "turn",
            "- 子问题 · 无关",
            collect=not isinstance(action, composer.Notice),
        )
        self.assertEqual(len(self.s["branches"]), 2)
        self.s["branches"][1]["pruned"] = True
        self.send("新建分支：忽略")
        self.send("节点 99")
        self.assertEqual(len(self.s["branches"]), 2)
        self.assertEqual(self.s["active"], 1)

    def test_report_keeps_mcp_panel(self):
        self.s["page"] = "tools"
        self.send("sd-report-writer复核数据", skills_to_use=["sd-report-writer"])
        self.assertEqual(self.s["page"], "tools")
        self.assertEqual(self.s["mode"], "report")

    def test_tools(self):
        self.send("/sd tree 气温")
        for t in ["普通会话", "/sd off", "允许 mcp_test", "解除限制"]:
            self.assertIsNone(self.send(t))
        self.assertEqual(self.s["mode"], "tree")
        self.assertNotIn("mcp", self.s)

    def test_evolve(self):
        self.send("Evolve：绿地，温度 | 核查绿地")
        run = self.s["branches"][0]["run"]
        run["holdout"] = ["独立验证词"]
        self.send("Evolve：其他 | 第二次")
        self.assertEqual(run["terms"], ["绿地", "温度"])
        self.assertEqual(json.loads(composer.facts(self.s))["parent"], "核查绿地")
        self.assertNotIn("独立验证词", composer.facts(self.s))


if __name__ == "__main__":
    unittest.main()
