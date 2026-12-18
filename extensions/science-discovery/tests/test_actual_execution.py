"""Regression tests for truthful generation and session-scoped output previews."""

import sys
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

base = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(base))
from package.plugins.research import (
    codec,
    experiment,
    programs,
    output_files,
    structures,
)


class StrictSearch(unittest.TestCase):
    def plan(self, algorithm):
        state = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
        plan = experiment.create(
            state, "优化压缩算法，不要本地搜索", dict(algorithm=algorithm)
        )
        self.assertFalse(plan["local"])
        plan.update(
            rounds=2,
            model="test",
            probe=codec.probe(
                codec.corpus(Path(codec.__file__).read_bytes()), plan["base"]
            ),
        )
        return plan

    def test_bad_reply_never_inserts_local_candidates(self):
        for algo in ("puct", "openevolve"):
            for reply in (["zlib", 6, "raw"], ["wrong", 1, "raw"], None):
                with self.subTest(algo=algo, reply=reply):
                    nodes = []
                    with self.assertRaisesRegex(programs.ExperimentError, "未用预设"):
                        codec.search(
                            self.plan(algo),
                            codec.corpus(Path(codec.__file__).read_bytes()),
                            lambda _: reply,
                            nodes.append,
                            threading.Event(),
                        )
                    self.assertFalse([n for n in nodes if n["index"]])

    def test_model_cannot_be_omitted(self):
        with self.assertRaises(programs.ExperimentError):
            codec.search(
                self.plan("puct"),
                codec.corpus(Path(codec.__file__).read_bytes()),
                None,
                lambda _: None,
                threading.Event(),
            )

    def test_partial_run_must_not_look_complete(self):
        nodes = []
        with self.assertRaisesRegex(programs.ExperimentError, "重复"):
            codec.search(
                self.plan("puct"),
                codec.corpus(Path(codec.__file__).read_bytes()),
                lambda _: ["bz2", 5, "raw"],
                nodes.append,
                threading.Event(),
            )
        self.assertEqual([x["provider"] for x in nodes], ["baseline", "model"])


class Projectless(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cwd = self.root / "work"
        self.cwd.mkdir()
        (self.root / "outputs").mkdir()
        self.file = self.root / "outputs" / "1UBQ.pdb"
        self.file.write_text("HEADER test\nEND\n")
        self.ops = SimpleNamespace(
            session_context=SimpleNamespace(session_id="test"),
            session=SimpleNamespace(
                root=AsyncMock(return_value=None),
                cwd=AsyncMock(return_value=str(self.cwd)),
            ),
        )
        registry = patch(
            "jiuwenswarm.common.projectless_workspace.get_registered_projectless_task_root",
            return_value=self.root,
        )
        self.lookup = registry.start()
        self.addCleanup(registry.stop)

    def idle(self):
        self.ops.session.cwd.return_value = None
        (self.root / ".session_id").write_text("test")
        self.ops.session.files = AsyncMock(return_value=dict(status="ready", treeData=[
            dict(kind="file", path="outputs/1UBQ.pdb")
        ]))
        self.ops.session.read_file = AsyncMock(return_value=dict(status="unsupported"))

    async def test_idle_preview(self):
        self.idle()
        for path in ("outputs/1UBQ.pdb", "1UBQ.pdb", str(self.file)):
            self.assertEqual((await output_files.read(self.ops, path))["content"], self.file.read_text())
        self.ops.session.read_file.assert_awaited_with(path="outputs/1UBQ.pdb")

    async def test_idle_preview_checks_host(self):
        self.idle()
        for status in ("missing", "forbidden", "unavailable", "error"):
            self.ops.session.read_file.return_value = dict(status=status)
            self.assertIsNone(await output_files.read(self.ops, "1UBQ.pdb"))
        self.ops.session.read_file.reset_mock()
        self.ops.session.files.return_value["treeData"].append(dict(kind="file", path="work/1UBQ.pdb"))
        self.assertIsNone(await output_files.read(self.ops, "1UBQ.pdb"))
        self.ops.session.files.return_value["treeData"].clear()
        self.assertIsNone(await output_files.read(self.ops, "outputs/1UBQ.pdb"))
        self.ops.session.read_file.assert_not_awaited()

    async def test_idle_preview_requires_same_binding(self):
        self.idle()
        marker = self.root / ".session_id"
        marker.write_text("other")
        self.assertIsNone(await output_files.read(self.ops, "1UBQ.pdb"))
        marker.write_text("test")
        def change(**kwargs):
            self.ops.session_context.session_id = "other"
            return dict(status="unsupported")
        self.ops.session.read_file.side_effect = change
        self.assertIsNone(await output_files.read(self.ops, "outputs/1UBQ.pdb"))
        self.ops.session.read_file.assert_awaited_once()

    async def test_first_click_csv_waits_for_cwd(self):
        self.ops.session.cwd.side_effect = [None, str(self.cwd)]
        self.ops.session.read_file = AsyncMock(
            return_value=dict(status="ready", file=dict(content="x,y", size=3))
        )
        result = await output_files.read(self.ops, str(self.file.with_suffix(".csv")))
        self.assertEqual(result["content"], "x,y")
        self.ops.session.read_file.assert_awaited_once_with(path="outputs/1UBQ.csv")

    async def test_first_click_structure_waits_for_registry(self):
        self.ops.session.cwd.return_value = str(self.root)
        self.lookup.side_effect = [None, self.root]
        result = await output_files.read(self.ops, str(self.file))
        self.assertEqual(result["content"], self.file.read_text())

    async def test_changed_session_while_waiting(self):
        def switch():
            self.ops.session_context.session_id = "other"
            return str(self.cwd)
        self.ops.session.cwd.side_effect = switch
        self.assertIsNone(await output_files.read(self.ops, str(self.file)))

    async def test_wrong_cwd_disallows_absolute_output(self):
        self.ops.session.cwd.return_value = str(self.root.parent)
        self.ops.session.read_file = AsyncMock()
        self.assertIsNone(await output_files.read(self.ops, str(self.file.with_suffix(".csv"))))
        self.ops.session.read_file.assert_not_awaited()

    async def test_old_output_link(self):
        for ref in (str(self.file), "outputs/1UBQ.pdb", "1UBQ.pdb"):
            result = await output_files.read(self.ops, ref)
            self.assertEqual(result["content"], self.file.read_text())
        self.lookup.assert_called_with("test")

    async def test_wrong_session_and_traversal(self):
        self.lookup.return_value = self.root / "other"
        self.assertIsNone(await output_files.read(self.ops, str(self.file)))
        self.lookup.return_value = self.root
        self.assertIsNone(await output_files.read(self.ops, "../outputs/1UBQ.pdb"))
        other = self.root / "private.pdb"
        other.write_text("private")
        self.assertIsNone(await output_files.read(self.ops, str(other)))
        self.assertIsNone(await output_files.read(self.ops, "private.pdb"))

    async def test_links(self):
        (self.root / "outputs" / "link.pdb").symlink_to(self.file)
        self.assertIsNone(await output_files.read(self.ops, "outputs/link.pdb"))

    async def test_ambiguous(self):
        (self.cwd / "1UBQ.pdb").write_text("another")
        self.assertIsNone(await output_files.read(self.ops, "1UBQ.pdb"))
        self.assertEqual(
            (await output_files.read(self.ops, "outputs/1UBQ.pdb"))["content"],
            self.file.read_text(),
        )

    async def test_host_tree(self):
        self.ops.session.read_file = AsyncMock(return_value={"status": "unsupported"})
        self.ops.session.files = AsyncMock(
            return_value=dict(treeData=[dict(kind="file", path="outputs/1UBQ.pdb")])
        )
        result = await structures.read(self.ops, dict(file="outputs/1UBQ.pdb"))
        self.assertEqual(result["content"], self.file.read_text())

    async def test_unexpanded_structure_requires_matching_host_listing(self):
        self.ops.session.read_file = AsyncMock(return_value={"status": "unsupported"})
        self.ops.session.files = AsyncMock(return_value={"treeData": []})
        state = dict(file="outputs/1UBQ.pdb", expanded=[])
        self.assertIsNone(await structures.read(self.ops, state))
        self.ops.session.files.assert_awaited_once_with(expanded_paths=["outputs"])
        self.ops.session.files.return_value = {
            "treeData": [{"kind": "directory", "children": [
                {"kind": "file", "path": state["file"]}]}]}
        result = await structures.read(self.ops, state)
        self.assertEqual(result["content"], self.file.read_text())
        self.ops.session.read_file.return_value = {"status": "denied"}
        self.assertIsNone(await structures.read(self.ops, state))
