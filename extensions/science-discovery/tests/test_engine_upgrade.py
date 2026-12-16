"""Upgrade safety, diagnostics, and reauthorization on retry."""

import sys
import unittest
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch

base = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(base))
from package.plugins.research import (
    engines,
    experiment,
    programs,
    runtime_client as client,
)


class Upgrade(unittest.IsolatedAsyncioTestCase):
    def test_budget_after_verb(self):
        for phrase in ("只扩展 1 次", "扩展2次", "搜索 3 轮", "扩展 13 次"):
            with self.subTest(phrase=phrase):
                state = dict(active=0)
                plan = experiment.create(state, "优化无损字节压缩算法，PUCT，" + phrase)
                if "13" in phrase:
                    self.assertTrue(plan["invalid_budget"])
                else:
                    self.assertTrue(plan["explicit_rounds"])
                    self.assertEqual(plan["rounds"], int(next(c for c in phrase if c.isdigit())))

    async def test_explicit_budget(self):
        state = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
        plan = experiment.create(state, "优化无损字节压缩算法 6 次扩展")
        self.assertEqual(plan["rounds"], 6)
        await experiment.message(state, "任务：优化压缩算法 7 次扩展", [], None)
        self.assertEqual(state["design"]["rounds"], 7)
        await experiment.message(state, "任务：优化压缩算法 13 次扩展", [], None)
        await experiment.message(state, "确认", [], None)
        self.assertEqual(state["design"]["step"], 1)
        await experiment.message(state, "改成 6 次扩展", [], None)
        await experiment.message(state, "样本：notes.md", [], None)
        ops = NS(
            session=NS(
                read_file=AsyncMock(
                    return_value={"file": {"content": (base / "README.md").read_text()}}
                )
            )
        )
        await experiment.message(state, "确认", [], ops)
        self.assertEqual(state["design"]["step"], 2)
        self.assertEqual(state["design"]["rounds"], 6)

    async def test_retry(self):
        state = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
        old = experiment.create(state, "优化压缩算法", dict(algorithm="openevolve"))
        old.update(
            local=True,
            rounds=6,
            step=4,
            status="failed",
            error="failed",
            input="sample.txt",
            base=["zlib", 4, "raw"],
            auto=True,
            probe={"outdated": True},
            launch=True,
            job={},
            progress=[{}],
        )
        await experiment.message(state, "重试", [], None)
        plan = state["design"]
        self.assertNotEqual(old["id"], plan["id"])
        for key in ("objective", "algorithm", "rounds", "local", "input", "base"):
            self.assertEqual(plan[key], old[key])
        self.assertEqual(
            (plan["step"], plan["status"], plan["auto"], plan["progress"]),
            (1, "design", False, []),
        )
        for key in ("probe", "job", "error", "launch"):
            self.assertNotIn(key, plan)

    async def test_diagnosis(self):
        text = engines.diagnosis(
            ModuleNotFoundError("sensitive path", name="agentdescent.evolution")
        )
        self.assertIn("agentdescent.evolution", text)
        self.assertNotIn("sensitive", text)
        self.assertNotIn(
            "/home", engines.diagnosis(ModuleNotFoundError(name="/home/private"))
        )

    async def test_stale(self):
        old = AsyncMock(
            return_value=dict(tools=[dict(name=n) for n in ("evolve_run", "task_step")])
        )
        fresh = AsyncMock(
            return_value=dict(
                structuredContent=dict(
                    version=engines.VERSION, algorithm="puct", ready=True
                )
            )
        )

        @asynccontextmanager
        async def session(rpc):
            yield rpc

        with (
            patch.object(client.setup_sd, "local_gateway", lambda: session(old)),
            patch.object(client.setup_sd, "ready_server", AsyncMock(return_value=True)),
            patch.object(client, "current_session", lambda: session(fresh)),
        ):
            async with client.transport(
                "evolve_run", dict(plan=dict(algorithm="puct"))
            ) as channel:
                self.assertIs(channel, fresh)
        old.assert_awaited_once_with("mcp_app.list_tools", dict(server="sdresearch"))
        fresh.assert_awaited_once_with(
            "mcp_app.call_tool",
            dict(
                server="sdresearch",
                tool="engine_status",
                arguments={"algorithm": "puct"},
            ),
        )

    async def test_disabled(self):
        @asynccontextmanager
        async def gateway():
            yield AsyncMock()

        with (
            patch.object(client.setup_sd, "local_gateway", gateway),
            patch.object(
                client.setup_sd, "ready_server", AsyncMock(return_value=False)
            ),
            patch.object(client, "current_session") as fresh,
        ):
            with self.assertRaises(programs.ExperimentError):
                async with client.transport(
                    "evolve_run", dict(plan=dict(algorithm="puct"))
                ):
                    self.fail("disabled server")
            fresh.assert_not_called()
