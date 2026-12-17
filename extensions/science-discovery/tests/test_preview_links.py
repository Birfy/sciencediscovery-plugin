"""Recheck metadata against beta1 directory listings, including after upgrade."""
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import extension, output_files as files, recovery
from jiuwenswarm.server.runtime.session.workspace_files import SessionWorkspaceFiles


class PreviewLinks(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        for folder in ("work", "outputs"):
            (self.root / folder).mkdir()
            (self.root / folder / "check.csv").write_text(folder)
        self.ops = NS(
            session_context=NS(session_id="test-preview"),
            session=NS(
                root=AsyncMock(return_value=None),
                files=AsyncMock(side_effect=self.list_files),
                read_file=AsyncMock(),
            ),
        )

    def list_files(self, *, expanded_paths):
        return SessionWorkspaceFiles()._files(self.root, set(expanded_paths))

    async def test_ambiguous_names_and_bogus_hints(self):
        (self.root / "work/link.csv").symlink_to(self.root / "outputs/check.csv")
        hints = ["check.csv", "SKILL.md", "work/link.csv", "missing.txt",
                 "../work/check.csv", "work/check.csv", "样本：work/check.csv",
                 "outputs/check.csv"]
        saved = await files.remember(self.ops, {}, "msg", hints)
        self.assertEqual(saved, ["work/check.csv", "outputs/check.csv"])
        self.ops.session.read_file.assert_not_awaited()

    async def test_unreliable_listing(self):
        (self.root / "work/check.csv").unlink()
        hints = {"legacy": "check.csv"}
        self.assertEqual(await files.listed_entries(self.ops, hints),
                         {"legacy": "outputs/check.csv"})
        tree = self.list_files(expanded_paths=["work", "outputs"])
        self.ops.session.files.side_effect = None
        for flag in ("truncated", "readFailed"):
            self.ops.session.files.return_value = dict(tree, **{flag: True})
            self.assertFalse(await files.listed_entries(self.ops, hints))

        def switch(**kwargs):
            self.ops.session_context.session_id = "another"
            return tree

        self.ops.session.files.side_effect = switch
        self.assertFalse(await files.listed_entries(self.ops, hints))

    async def test_upgrade_contains_only_paths_and_rechecks_after_deletion(self):
        state = extension.unpack(NS(exists=False))
        state.update(outputs={"msg": {
            "old": "outputs/check.csv", "private": "/private/other.csv",
            "bad": "../file.csv", "cmd": "python work/a.py",
        }}, reader={"output": "private.txt"})
        saved = recovery.clean(state)
        self.assertEqual(saved["preview_paths"], {"msg": ["outputs/check.csv"]})
        self.assertNotIn("reader", saved)
        self.assertNotIn("outputs", saved)
        restored = extension.unpack(NS(exists=True, value=saved))
        entries = restored["outputs"]["msg"]
        self.assertNotIn("old", entries)
        self.assertEqual(await files.listed_entries(self.ops, entries), entries)
        (self.root / "outputs/check.csv").unlink()
        self.assertFalse(await files.listed_entries(self.ops, entries))

    async def test_project_normalizes_only_its_own_outputs(self):
        self.ops.session.root.return_value = str(self.root)
        results = await files.remember(self.ops, {}, "msg", [
            "/another/project/work/check.csv", str(self.root / "work/check.csv"),
            "work/check.csv",
        ])
        self.assertEqual(results, ["work/check.csv"])
