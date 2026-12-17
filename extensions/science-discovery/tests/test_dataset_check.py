"""Approval and cancellation boundaries before dataset search."""
import copy
from contextlib import asynccontextmanager
from types import SimpleNamespace as NS
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch
from package.plugins.research import experiment, extension as ui, recovery


class DatasetCheck(IsolatedAsyncioTestCase):
    def setUp(self):
        self.extension = ui.Research()
        self.extension.repaint = AsyncMock()
        self.state = dict(mode="evolve", page="evolve", active=0, branches=[dict(name="Q", notes=[])])
        self.d = experiment.create(self.state, "study")
        self.d.update(kind="program", status="design", step=1, metric="mae", direction="minimize",
                      input="run.json", files=["base.py", "table.csv"], local=True,
                      dataset=dict(rows=400, targetColumn="y", split=dict(
                          rolloutShards=4, gateShards=8, testShards=2, shardRows=10)))
        self.saved = copy.deepcopy(self.state)
        self.version = 1

        async def get(ref):
            return NS(exists=True, version=self.version, value=copy.deepcopy(self.saved))

        async def put(ref, value, *, expected_version):
            if expected_version != self.version:
                return NS(is_set=False)
            self.version += 1
            self.saved = copy.deepcopy(value)
            return NS(is_set=True)

        self.ops = NS(state=NS(get=get, set=put))
        self.snap = NS(version=1)

    async def test_cancel_during_setup(self):
        @asynccontextmanager
        async def prepare(*args):
            d = self.saved["design"]
            self.assertEqual(d["status"],"checking")
            self.assertIn("准备计算环境",str(ui.checkpoint(d)))
            self.assertNotIn("ed_yes_",str(ui.checkpoint(d)))
            self.assertNotIn("ed_new",str(ui.composer_controls(self.saved)))
            self.assertFalse(await experiment.message(self.saved, "确认", [], self.ops))
            self.assertTrue(await experiment.message(self.saved, "取消验证", [], self.ops))
            yield None
        with patch.object(ui.runtime_client, "transport", prepare), patch.object(
            ui.runtime_client, "submit", AsyncMock()) as submit, patch.object(
            experiment.programs, "frozen", AsyncMock(return_value=[])):
            await self.extension.validate_dataset(self.ops,self.state,self.snap)
            submit.assert_not_awaited()
        self.assertEqual(self.saved["design"]["status"],"cancelled")

    async def test_late_result(self):
        @asynccontextmanager
        async def prepare(*args):
            yield None
        async def finish(*args):
            self.assertEqual(self.saved["design"]["probeStage"],"baseline")
            experiment.cancel(self.saved["design"])
            return dict(backend="bwrap",value=8)
        with patch.object(ui.runtime_client, "transport", prepare), patch.object(
            ui.runtime_client, "submit", finish), patch.object(
            experiment.programs, "frozen", AsyncMock(return_value=[])):
            await self.extension.validate_dataset(self.ops,self.state,self.snap)
        self.assertEqual(self.saved["design"]["status"],"cancelled")
        self.assertNotIn("probe", self.saved["design"])

    async def test_failed_attempt_invalidates_button(self):
        token = ui.checkpoint_token(self.d)
        with patch.object(experiment.programs,"frozen",AsyncMock(
                side_effect=experiment.programs.ExperimentError("文件已变化"))) as check:
            await self.extension.validate_dataset(self.ops,self.state,self.snap)
            await self.extension.validate_dataset(self.ops,self.state,self.snap)
            check.assert_awaited_once()
        d = self.saved["design"]
        self.assertNotEqual(token,ui.checkpoint_token(d))
        self.assertIn("重新验证",str(ui.checkpoint(d)))
        self.assertEqual(d["error"],"文件已变化")

    async def test_restart(self):
        self.d.update(status="checking",probeStage="baseline",worker="former")
        self.saved=copy.deepcopy(self.state)
        d=(await recovery.get(self.ops,ui.STATE)).value["design"]
        self.assertEqual(d["status"],"design")
        self.assertIn("中断",d["error"])
        self.assertNotIn("probeStage",d)
