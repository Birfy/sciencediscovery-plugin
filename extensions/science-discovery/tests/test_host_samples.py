"""Exercise both forms of WorkSwarm's read_file response with real signed assets."""

from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import experiment, programs, extension, output_files
from jiuwenswarm.server.runtime.session.workspace_files import SessionWorkspaceFiles


class WorkspaceSamples(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "work").mkdir()
        self.filename = "work/sample_zh_wiki.txt"
        self.ops = SimpleNamespace(
            session_context=SimpleNamespace(session_id="test-sample-930"),
            session=SimpleNamespace(read_file=AsyncMock()),
        )

    def bind(self, data, name=None):
        name = name or self.filename
        (self.root / name).write_bytes(data)
        reply = SessionWorkspaceFiles._read_file(
            self.root, name, session_id=self.ops.session_context.session_id
        )
        self.ops.session.read_file.return_value = reply
        return reply["file"]

    async def read(self):
        return b"".join(await experiment.samples(self.ops, {"input": self.filename}))

    async def test_inline_and_snapshot_preserve_exact_bytes(self):
        for size in (1024, 16384, 16385, 28231, 500000):
            with self.subTest(size=size):
                data = b"\xef\xbb\xbf" + "样本".encode() + b"x" * (size - 9)
                file = self.bind(data)
                self.assertEqual("content" in file, size <= 16384)
                self.assertEqual("downloadUrl" in file, size > 16384)
                self.assertEqual(await self.read(), data)

    async def test_validated_snapshot_is_immutable_and_session_bound(self):
        data = "测试".encode() * 5000
        self.bind(data)
        (self.root / self.filename).write_bytes(b"y" * len(data))
        self.assertEqual(await self.read(), data)
        self.ops.session_context.session_id = "different-session"
        with self.assertRaises(programs.ExperimentError):
            await self.read()

    async def test_untrusted_or_truncated_response_cannot_override_contents(self):
        file = self.bind(b"x" * 28231)
        for override in (
            dict(downloadUrl="https://invalid.example/file"),
            dict(size=28230),
            dict(path="other.txt"),
            dict(truncated=True),
        ):
            self.ops.session.read_file.return_value = dict(
                status="ready", file={**file, **override}
            )
            with self.assertRaises(programs.ExperimentError):
                await self.read()

    async def test_limits_and_denial(self):
        for size in (1023, 500001):
            self.bind(b"x" * size)
            with self.assertRaises(programs.ExperimentError):
                await self.read()
        self.ops.session.read_file.return_value = dict(status="forbidden", file=None)
        with self.assertRaisesRegex(programs.ExperimentError, "权限"):
            await self.read()

    async def test_custom_evaluator_and_json_sample(self):
        data = Path(__file__).read_bytes() * 6
        self.bind(data, "evaluate.py")
        self.assertEqual(
            await programs.read_file(self.ops, "evaluate.py", 64000), data.decode()
        )
        state = dict(mode="evolve", active=0, branches=[dict(name="q", notes=[])])
        design = experiment.create(state, "优化无损压缩")
        await experiment.message(state, "样本：work/data.json", [], self.ops)
        self.assertEqual(design["input"], "work/data.json")
        self.assertEqual(design["kind"], "codec")

    def bind_task(self):
        self.ops.session.root = AsyncMock(return_value=None)
        self.ops.session.files = AsyncMock(
            side_effect=lambda *, expanded_paths: SessionWorkspaceFiles()._files(
                self.root, set(expanded_paths)
            )
        )

        async def read_file(*, path):
            try:
                return SessionWorkspaceFiles._read_file(
                    self.root, path, session_id=self.ops.session_context.session_id
                )
            except FileNotFoundError:
                return dict(status="missing", file=None)

        self.ops.session.read_file.side_effect = read_file

    async def test_old_reply_button_to_signed_reader(self):
        data = "样本".encode() * 4705 + b"\n"
        self.bind(data)
        self.bind_task()
        ops = self.ops
        ops.session_context.metadata = {}
        sid = ops.session_context.session_id
        snapshot = SimpleNamespace(
            exists=True,
            version=1,
            value={
                **extension.unpack(SimpleNamespace(exists=False)),
                "mode": "evolve",
                "outputs": {"msg": {"legacy": "样本：sample_zh_wiki.txt"}},
            },
        )
        ops.state = SimpleNamespace(
            get=AsyncMock(return_value=snapshot), set=AsyncMock()
        )
        ops.ui = SimpleNamespace(render=AsyncMock())
        click = SimpleNamespace(
            event_input=SimpleNamespace(
                target=extension.RenderTarget(
                    sid, extension.AFTER, extension.PKG, "msg"
                ),
                payload={"action_id": "out_legacy"},
            )
        )
        host = extension.Research()
        await host.handle(
            click, ops, AsyncMock(return_value=SimpleNamespace(accepted=True))
        )
        snapshot.value = ops.state.set.await_args.args[1]
        self.assertEqual(snapshot.value["reader"], {"output": self.filename})
        self.assertEqual(snapshot.value["mode"], "evolve")
        event = SimpleNamespace(
            event_type="ui.render", event_input=ops.ui.render.await_args.args[0]
        )
        with patch.object(
            extension.diagram,
            "reader",
            AsyncMock(return_value=("reader.html", "resid")),
        ) as reader:
            await host.render(
                event, ops, AsyncMock(return_value=SimpleNamespace(status="delivered"))
            )
            file = reader.await_args.args[1]
            self.assertEqual(file["path"], self.filename)
            self.assertEqual(file["content"].encode(), data)

    async def test_preview_and_analysis_commands(self):
        data = "中文内容".encode() * 2400
        self.bind(data)
        self.ops.session.root = AsyncMock(return_value=str(self.root))
        state = {}
        await extension.Research().file_command(
            state, "分析文件：" + self.filename, self.ops
        )
        ctx = state["file_context"]
        self.assertEqual(ctx["chars"], len(data.decode()))
        self.assertEqual(
            ctx.get("excerpt"), data.decode()[:2500]
        )
        self.ops.session_context.session_id = "other"
        self.assertIsNone(await output_files.read(self.ops, self.filename))

    def test_program_invocation_is_not_a_preview(self):
        message = "`python3 work/check.py` 写入 `outputs/test results.csv`，详见 `work/check.py`"
        self.assertEqual(
            output_files.references(message), ["outputs/test results.csv", "work/check.py"]
        )
        self.assertEqual(
            output_files.display_entries({"cmd": "python3 work/check.py", "path": "work/check.py"}),
            {"path": "work/check.py"},
        )
        self.assertEqual(output_files.references("`cat study.csv`"), ["cat study.csv"])

    async def test_export_distinguishes_branches_from_nodes(self):
        from package.plugins.research import diagram

        state = dict(active=0, branches=[dict(name="Q", research=dict(nodes=[{}, {}, {}]))])
        with patch.object(diagram, "publish_html", new_callable=AsyncMock) as publish:
            await diagram.export_page(self.ops, state, "test")
            self.assertIn("1 个分支　·　3 个研究树节点", publish.await_args.args[1])

    async def test_normalize_command_references(self):
        self.bind_task()
        self.bind(b"sample")
        refs = output_files.references(f"`样本：{self.filename}` 或 `{self.filename}`")
        self.assertEqual(
            await output_files.remember(self.ops, {}, "msg", refs), [self.filename]
        )
        self.assertEqual(
            output_files.display_entries(
                {"old": "样本：" + self.filename, "new": self.filename}
            ),
            {"old": self.filename},
        )

    async def test_bare_reference_ambiguity_and_traversal(self):
        self.bind_task()
        name = "sample_zh_wiki.txt"
        self.bind(b"x" * 28231)
        self.bind(b"x" * 28231, name)
        self.assertEqual(
            (await output_files.read(self.ops, name))["content"], "x" * 28231
        )
        self.bind(b"y" * 28231, name)
        item, reason = await output_files.resolve(self.ops, name)
        self.assertIsNone(item)
        self.assertIn("同名", reason)
        self.ops.session.read_file.reset_mock()
        self.assertIsNone(await output_files.read(self.ops, "样本：../secret.txt"))
        self.ops.session.read_file.assert_not_called()
