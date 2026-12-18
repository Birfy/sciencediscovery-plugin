"""Reader reconnection must never restore a stale study or start an experiment."""
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from jiuwenswarm.extensions_v2.webui.schema import validate_root
from package.plugins.research import extension as ui


class GraphRecovery(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.plugin = ui.Research()
        self.plugin.GRAPH_DELAYS = (0, 0, 0)
        self.target = ui.RenderTarget("session", ui.PANEL, ui.PKG, "reader")
        self.state = ui.unpack(SimpleNamespace(exists=False))
        self.state.update(reader="@memory")
        self.state["branches"].append(dict(name="second"))
        self.ops = SimpleNamespace(
            session_context=SimpleNamespace(session_id="session", metadata={"user_id":"viewer"}),
            ui=SimpleNamespace(render=AsyncMock()),
        )
        self.get = self.enterContext(patch.object(
            ui.recovery, "get", AsyncMock(return_value=SimpleNamespace(exists=True, value=self.state))
        ))
        self.report = self.enterContext(patch.object(ui.setup_sd,"report",return_value={}))

    def failed(self):
        return self.plugin.graph_unavailable(self.state,RuntimeError("sensitive diagnostic"))

    async def test_bounded(self):
        notices=[]
        async def render(request):
            self.assertEqual(request.target,self.target)
            notice = self.failed()
            self.assertTrue(validate_root(notice).ok)
            self.assertNotIn("sensitive diagnostic",str(notice))
            notices.append(str(notice))
        self.ops.ui.render.side_effect=render
        await self.plugin.open_reader(self.ops,self.target)
        self.assertEqual(len(notices),4)
        self.assertIn("自动重试",notices[0])
        self.assertNotIn("自动重试",notices[-1])
        self.assertIsNone(self.plugin.graph_requests.get())

    async def test_success_cancels_remaining_attempts(self):
        async def render(request):
            if self.ops.ui.render.await_count==1:
                self.failed()
        self.ops.ui.render.side_effect=render
        await self.plugin.open_reader(self.ops,self.target)
        self.assertEqual(self.ops.ui.render.await_count,2)

    async def test_switch_before_retry(self):
        for new in (dict(reader="@project"),dict(reader={"output":"result.txt"}),dict(active=1)):
            self.state.update(reader="@memory",active=0)
            async def render(request):
                self.failed()
                self.state.update(new)
            self.ops.ui.render.side_effect=render
            self.ops.ui.render.reset_mock()
            await self.plugin.open_reader(self.ops,self.target)
            self.ops.ui.render.assert_awaited_once()

    async def test_no_timer_from_a_detached_render(self):
        self.assertNotIn("自动重试",str(self.failed()))

    async def test_disabled_service_no_automatic_requests(self):
        self.report.return_value={"sdresearch":"disabled"}
        async def render(request):
            self.assertIn("未启用",str(self.failed()))
        self.ops.ui.render.side_effect=render
        await self.plugin.open_reader(self.ops,self.target)
        self.ops.ui.render.assert_awaited_once()
    async def test_retry_button_only_refreshes_current_reader(self):
        for target in (ui.RenderTarget("another",ui.PANEL,ui.PKG,"reader"),
                       ui.RenderTarget("session",ui.PANEL,ui.PKG,"notebook"),self.target):
            event=SimpleNamespace(event_input=SimpleNamespace(
                target=target, payload={"action_id":"graph_retry"}))
            await self.plugin.handle(event,self.ops,AsyncMock(return_value=SimpleNamespace(accepted=True)))
        self.ops.ui.render.assert_awaited_once_with(ui.UiRenderInput(self.target))
