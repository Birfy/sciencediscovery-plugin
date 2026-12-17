"""SD custom_script budget and checkpoint invariants."""
from contextlib import asynccontextmanager
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import experiment, extension, programs, runtime_client as rt


class ProgramBudget(unittest.IsolatedAsyncioTestCase):
    def test_expanded_plan_requires_current_confirmation(self):
        plan = dict(kind="program", algorithm="puct", step=3, local=False,
                    id="trial", status="design", rounds=3, model="session",
                    metric="loss", direction="minimize")
        standard = extension.checkpoint_token(plan)
        self.assertIn("16,000", programs.describe(plan))
        self.assertIn("提高预算", str(extension.checkpoint(plan)))
        plan.update(extended=True)
        increased = extension.checkpoint_token(plan)
        self.assertNotEqual(standard, increased)
        self.assertIn("96,000", programs.describe(plan))
        self.assertIn("恢复标准预算", str(extension.checkpoint(plan)))
        self.assertNotEqual(increased, extension.checkpoint_token(dict(plan, rounds=6)))
        plan.update(algorithm="openevolve")
        self.assertNotEqual(increased, extension.checkpoint_token(plan))
        self.assertIn("128,000", programs.describe(plan))
        self.assertIn("900 秒", programs.describe(plan))
        self.assertFalse(experiment.design_edit("为什么要提高预算", "program"))
        self.assertTrue(experiment.design_edit("恢复标准预算", "program"))
        for other in (dict(plan, local=True), dict(plan, kind="codec"), dict(plan, kind="text")):
            self.assertNotIn("limits", programs.model_options(other))
            self.assertEqual(programs.budget(other)["modelTimeoutSeconds"], 120)

    async def simulate(self, usage, steps):
        @asynccontextmanager
        async def channel(*args):
            yield object()

        events = [dict(status="running", requests={str(n): ["private"]}) for n in range(steps)]
        events.append(dict(status="done", result={}))
        plan = dict(kind="program", algorithm="openevolve", rounds=steps, extended=True)
        answer = AsyncMock(return_value=dict(content="candidate", tokens=usage))
        self.answer = answer
        with patch.object(rt, "transport", channel), patch.object(
            rt, "submit", AsyncMock(return_value=dict(job="one"))
        ), patch.object(rt, "call", AsyncMock(side_effect=events)), patch.object(
            rt, "model_answer", answer
        ):
            return await rt.run_job("evolve_run", dict(plan=plan), object(),
                                    AsyncMock(), threading.Event())

    async def test_reported_usage_is_not_reserved_ceiling(self):
        out = await self.simulate(16_500, 7)
        self.assertEqual(out["modelTokens"], 115_500)
        self.assertEqual(out["budget"]["maxTokensPerCall"], 128_000)
        self.assertEqual(self.answer.await_args.args[-1], 900)
        out = await self.simulate(None, 3)
        self.assertIsNone(out["modelTokens"])

    async def test_never_launch_fifth_full_request_without_budget(self):
        for usage in (None, 127_000):
            with self.assertRaisesRegex(programs.ExperimentError, "剩余预算"):
                await self.simulate(usage, 5)
            self.assertEqual(self.answer.await_count, 4)

    async def test_stream_requires_finish_keeps_usage_and_skips_reasoning(self):
        from types import SimpleNamespace

        async def chunks(messages):
            yield SimpleNamespace(reasoning_content="private", finish_reason="null")
            yield SimpleNamespace(content="def f():")
            yield SimpleNamespace(content=" pass", finish_reason="stop")
            yield SimpleNamespace(usage_metadata={"total_tokens": 620}, finish_reason="null")

        model = SimpleNamespace(stream=chunks)
        self.assertEqual(await rt.model_answer(model, [], 900, streaming=True),
                         {"content": "def f(): pass", "tokens": 620})

    async def test_stream_never_evaluates_partial_output_or_retries(self):
        from types import SimpleNamespace

        for reason in ("length", "null", "content_filter", "tool_calls"):
            closed = []

            async def chunks(messages):
                try:
                    yield SimpleNamespace(content="partial", finish_reason=reason)
                finally:
                    closed.append(True)

            model = SimpleNamespace(stream=chunks, invoke=AsyncMock())
            with self.assertRaises(programs.ExperimentError) as err:
                await rt.model_answer(model, [], 900, streaming=True)
            self.assertNotIn("partial", str(err.exception))
            self.assertEqual(closed, [True])
            model.invoke.assert_not_called()
