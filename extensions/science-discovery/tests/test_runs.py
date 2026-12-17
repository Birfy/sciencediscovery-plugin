import unittest, sys, json
from unittest.mock import AsyncMock, patch
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import assist, lab, diagram


class Runs(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.s = dict(
            active=0,
            mode="evolve",
            page="evolve",
            branches=[dict(name="专题", notes=["一条证据"])],
        )
        self.run_data = self.s["branches"][0]["run"] = dict(
            terms=["城市", "建设", "借鉴"], holdout=["保密词"], method="puct", items=[]
        )
        lab.candidates(self.run_data, ["城市"], None)

    async def test_loop(self):
        for method in ("open", "puct"):
            self.setUp()
            self.run_data["method"] = method
            mock = AsyncMock(
                side_effect=[
                    SimpleNamespace(content=s)
                    for s in ["城市建设", "城市建设可借鉴", "城市建设"]
                ]
            )
            with patch.object(
                assist, "configured_model", return_value=SimpleNamespace(invoke=mock)
            ):
                await assist.execute(self.s, "batch", "model")
                self.assertEqual(mock.call_count, 3)
                for call in mock.call_args_list:
                    self.assertFalse(call.kwargs)
                    self.assertNotIn("保密词", str(call))
                    self.assertNotIn("一条证据", str(call))
                self.assertEqual(len(self.run_data["items"]), 3)
                self.assertIn("100.0%", diagram.score_svg(self.run_data))
                lab.finish(self.run_data)
                await assist.execute(self.s, "batch", "model")
                self.assertEqual(mock.call_count, 3)

    async def test_review(self):
        self.s["page"] = self.s["mode"] = "tree"
        sig = assist.signature(self.s, "review")
        mock = AsyncMock(return_value=SimpleNamespace(content="请核查原文"))
        with (
            patch.object(
                assist, "configured_model", return_value=SimpleNamespace(invoke=mock)
            ),
            patch.object(
                assist,
                "roles",
                AsyncMock(return_value={k: "公开角色提示" for k in assist.ROLES}),
            ),
        ):
            await assist.execute(self.s, "review", "model")
            self.assertEqual(mock.call_count, 2)
            self.assertIn("一条证据", str(mock.call_args))
            self.assertNotIn("保密词", str(mock.call_args))
            self.assertEqual(len(self.s["versions"][0]["reviewers"]), 2)
            self.assertNotIn("公开角色提示", json.dumps(self.s, ensure_ascii=False))
            self.s["branches"][0]["notes"].append("更新")
            self.assertNotEqual(sig, assist.signature(self.s, "review"))

    async def test_off(self):
        self.s["mode"] = "off"
        with patch.object(assist, "configured_model") as factory:
            await assist.execute(self.s, "batch", "model")
            await assist.execute(self.s, "review", "model")
            factory.assert_not_called()

    def test_compare(self):
        self.s["mode"] = "tree"
        lab.save(self.s, "a", "原始记录")
        lab.fork(self.s, "分支")
        lab.save(self.s, "b", "新结论")
        a, b = self.s["versions"]
        self.assertIn("没有", lab.diff([a, b], b))
        self.assertIn("+新结论", lab.diff([a, b], b, 1))
        self.assertEqual(a["text"], "原始记录")


if __name__ == "__main__":
    unittest.main()
