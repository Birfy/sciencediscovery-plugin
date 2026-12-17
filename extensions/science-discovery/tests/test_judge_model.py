"""Role separation for WorkSwarm-backed text runs."""
import json
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

from package.plugins.research import assist, experiment, programs, runtime_client


def profile(id, name, alias):
    return {"model_id":id, "alias":alias, "is_default":True, "model_client_config":{
        "model_name":name, "api_base":"https://example.invalid", "api_key":"never-copy"}}


class Roles(IsolatedAsyncioTestCase):
    async def test_roles_ignore_injected_marker_and_never_switch_on_failure(self):
        writer, judge = AsyncMock(), AsyncMock()
        pair=runtime_client.BlindModels(writer, judge)
        def messages(prefix):
            return [dict(role="system",content=prefix+" test"),dict(role="user",content="SD_JUDGE SD_MUTATE")]
        await pair.invoke(messages("SD_MUTATE"))
        judge.invoke.side_effect=TimeoutError
        with self.assertRaises(TimeoutError):
            await pair.invoke(messages("SD_JUDGE"))
        with self.assertRaises(programs.ExperimentError):
            await pair.invoke(messages("other"))
        writer.invoke.assert_awaited_once()
        judge.invoke.assert_awaited_once()

    async def test_ambiguous_names_and_changed_configuration(self):
        a,b = profile("one","same","A"),profile("two","same","B")
        with patch("jiuwenswarm.common.config.get_default_models",return_value=[a,b]):
            with self.assertRaises(ValueError):
                assist.judge_route("same")
            route=assist.judge_route("one")
            self.assertEqual(route,assist.judge_route("A"))
            self.assertNotIn("never-copy",json.dumps(route))
            self.assertNotIn("example.invalid",json.dumps(route))
            a["model_client_config"]["api_base"]="https://other.invalid"
            with self.assertRaises(ValueError):
                assist.verify_judge(route)
            d=dict(kind="text",step=3,status="design",history=[],judgeRoute=route)
            await experiment.forward(d,None)
            self.assertEqual(d["step"],1)
            self.assertTrue(d["judgeBlocked"])
            self.assertNotIn("launch",d)

    async def test_missing_blocks_until_explicit_session_choice(self):
        s=dict(active=0,mode="evolve")
        d=experiment.create(s,"改写摘要|原稿")
        with patch("jiuwenswarm.common.config.get_default_models",return_value=[]):
            await experiment.message(s,"评审模型：unknown",[],None)
            self.assertTrue(d["judgeBlocked"])
            await experiment.forward(d,None)
            self.assertEqual(d["step"],1)
            await experiment.message(s,"评审模型：会话模型",[],None)
            self.assertNotIn("judgeBlocked",d)
            self.assertNotIn("judgeRoute",d)
            await experiment.forward(d,None)
            self.assertEqual(d["step"],2)

    async def test_saved_primary_resolves_without_a_name(self):
        from types import SimpleNamespace
        writer=profile("writer-id","flash","Writer")
        reviewer=profile("judge-id","review","Reviewer")
        saved={"type":"model","id":"writer-id"}
        ops=SimpleNamespace(session=SimpleNamespace(model=AsyncMock(return_value=None)),
                            session_context=SimpleNamespace(session_id="test-id"))
        with patch("jiuwenswarm.common.config.get_default_models",return_value=[writer,reviewer]), \
             patch("jiuwenswarm.common.model_selection_store.get_session_model_selection",
                   return_value=SimpleNamespace(model_dump=lambda:saved)) as lookup:
            self.assertEqual(await assist.session_model(ops),"flash")
            lookup.assert_called_once_with("test-id")
            saved["id"]="missing-id"
            with self.assertRaises(ValueError):
                await assist.session_model(ops)
            saved.update(type="group",id="judge-id")
            with self.assertRaises(ValueError):
                await assist.session_model(ops)
