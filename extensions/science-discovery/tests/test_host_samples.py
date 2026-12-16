"""Exercise both forms of WorkSwarm's read_file response with real signed assets."""

from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import experiment, programs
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
