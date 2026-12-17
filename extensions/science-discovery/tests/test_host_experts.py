"""Preserve local expert identities and resolve them again when reviewing."""
import unittest
from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

from package.plugins.research import setup_sd, assist, lab


class Experts(unittest.IsolatedAsyncioTestCase):
    async def test_prefer_host_even_if_draft_and_never_match_display_label(self):
        templates = [
            dict(id="sd-report-writer", installed=True),
            dict(id="report-writer", installed=False),
            dict(id="sd-result-evaluator", installed=True),
            dict(id="project", displayName="code-engineer", installed=True),
        ]
        rpc = AsyncMock(side_effect=[dict(templates=templates), dict(id="sd-code-engineer"), {}])
        results = dict(experts=[], inactive=[], skipped=[], failed=[])
        with TemporaryDirectory() as d:
            for role in ("report-writer", "result-evaluator", "code-engineer"):
                (Path(d) / ("sd-" + role)).mkdir()
            await setup_sd.import_experts(rpc, Path(d), results)
        self.assertEqual(results["reusedExperts"], {
            "sd-report-writer": "report-writer",
            "sd-result-evaluator": "sd-result-evaluator",
        })
        self.assertEqual(results["expertDrafts"], ["report-writer"])
        self.assertEqual(results["experts"], ["sd-code-engineer"])
        self.assertEqual(rpc.await_count, 3)

    def setUp(self):
        self.catalog = [
            dict(id="sd-evidence-extractor", installed=True),
            dict(id="evidence-extractor", installed=True),
            dict(id="sd-result-evaluator", installed=True),
        ]
        self.details = dict(source="local", installed=True, persona="review", connection_state="connected")

        @asynccontextmanager
        async def gateway():
            async def rpc(method, args):
                if method == "agent_templates.list":
                    return dict(templates=self.catalog)
                self.assertEqual(method, "agent_templates.show")
                return dict(template={"id": args["id"], **self.details})
            yield rpc

        self.enterContext(patch.object(setup_sd, "local_gateway", gateway))

    async def test_review_uses_actual_template_identity_and_prompt_hash(self):
        self.details["persona"] = "x" * 4120
        state = dict(active=0, mode="review", branches=[dict(name="topic", notes=[])])
        with patch.object(assist, "configured_model"), patch.object(
            assist, "invoke", AsyncMock(return_value="OK")
        ) as invoke:
            await assist.execute(state, "review", "model")
        record = state["versions"][0]["reviewers"]
        self.assertEqual([x["template"] for x in record], ["evidence-extractor", "sd-result-evaluator"])
        self.assertEqual(record[0]["role_sha"], lab.digest("x" * 4120))
        self.assertTrue(invoke.await_args_list[0].args[1].endswith("x" * 4120))

    async def test_block_draft_or_changed_persona_without_falling_back(self):
        self.catalog[1]["installed"] = False
        with self.assertRaises(ValueError):
            await assist.roles()
        self.catalog[1]["installed"] = True
        for key, value in [("installed", False), ("id", "unrelated"), ("connection_state", "disabled"),
                           ("persona", "  "), ("source", "unknown")]:
            with patch.dict(self.details, {key: value}), self.assertRaises(ValueError):
                await assist.roles()

    async def test_confirmation_binds_session_model_templates_and_content(self):
        state = dict(active=0, mode="review", branches=[dict(name="topic", notes=[])])
        with patch.object(assist, "session_model", AsyncMock(return_value="local")) as model, \
                patch.object(assist, "configured_model") as client:
            self.assertIsNone(await assist.prepare_review(None, state))
            job = state.pop("pending")
            self.assertEqual(list(job["reviewers"]), ["evidence-extractor", "sd-result-evaluator"])
            self.assertEqual(job["reviewers"]["evidence-extractor"], lab.digest("review"))
            model.return_value = "other"
            self.assertIn("模型", await assist.confirm_review(None, state, job))
            model.return_value = "local"
            self.details["persona"] = "changed"
            self.assertIn("说明", await assist.confirm_review(None, state, job))
            self.details["persona"] = "review"
            self.catalog.pop(1)
            self.assertIn("专家", await assist.confirm_review(None, state, job))
            self.details["persona"] = "x" * 24001
            self.assertIn("24,000", await assist.prepare_review(None, state))
            self.assertNotIn("pending", state)
            client.assert_not_called()

    async def test_reject_partial_review(self):
        from types import SimpleNamespace
        model = SimpleNamespace(invoke=AsyncMock(return_value=SimpleNamespace(
            content="partial", finish_reason="length"
        )))
        with self.assertRaises(ValueError):
            await assist.invoke(model, "review", {})

    def test_native_preview_keeps_exponents(self):
        from package.plugins.research.extension import review_text
        self.assertEqual(review_text("**结果**：`x**2 + y**2`"), "结果：x**2 + y**2")
        self.assertEqual(review_text("**说明**：内容", 3), "说明：…")
