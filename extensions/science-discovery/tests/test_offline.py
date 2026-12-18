"""Offline release readiness, integrity and upgrade boundaries."""
import hashlib
import json
from pathlib import Path
import platform
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile, ZipInfo

from package.plugins.research import runtime_env as env, setup_sd


class Offline(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.state = self.root / "state"
        self.folder = self.root / "offline"
        self.folder.mkdir()
        self.layer = self.folder / "runtime-00.zip"
        self.enterContext(patch.object(env, "HERE", self.root))
        self.enterContext(patch.object(setup_sd, "STATE_DIR", self.state))
        self.enterContext(patch.object(env, "BUNDLE", ""))
        self.install()

    def install(self, name="bin/python", mode=0o100644):
        with ZipFile(self.layer, "w") as out:
            entry = ZipInfo(name)
            entry.external_attr = mode << 16
            out.writestr(entry, b"offline-test")
        digest = hashlib.sha256(self.layer.read_bytes()).hexdigest()
        raw = json.dumps(dict(system=platform.system(), machine=platform.machine(),
                              files=1, layers={self.layer.name: digest})).encode()
        (self.folder / "index.json").write_bytes(raw)
        env.BUNDLE = hashlib.sha256(raw).hexdigest()

    def test_offline_only_and_repair(self):
        def probe(path, *, dataset):
            self.assertTrue(dataset)
            self.assertEqual(path.name, "python")
            return path.is_file() and path.read_bytes() == b"offline-test"

        with patch.object(env, "works", side_effect=probe), patch.object(env, "run") as run:
            with self.assertRaises(setup_sd.CheckFailed):
                setup_sd.python_command()
            self.assertEqual(env.prepare(self.state), "bundled")
            exe = env.prepare_dataset(self.state)
            self.assertEqual(setup_sd.python_command(), str(exe))
            self.assertEqual(exe, env.interpreter(env.selected_dataset(self.state)))
            self.assertTrue(setup_sd.previous_runtime(str(exe)))
            self.assertFalse(setup_sd.previous_runtime(str(self.root / "bin/python")))
            exe.unlink()
            self.assertEqual(env.prepare_dataset(self.state), exe)
            self.assertEqual(exe.read_bytes(), b"offline-test")
            run.assert_not_called()

    def test_bad_hash_never_invokes_python_or_network(self):
        with patch.object(env, "run") as run:
            self.layer.write_bytes(b"bad")
            with self.assertRaisesRegex(RuntimeError, "^bundle$"):
                env.prepare(self.state)
            (self.folder / "index.json").unlink()
            with self.assertRaisesRegex(RuntimeError, "^bundle$"):
                env.prepare_dataset(self.state)
            run.assert_not_called()

    def test_failure_cannot_publish_or_replace_known_good(self):
        with patch.object(env, "works", return_value=True):
            env.prepare(self.state)
        exe = Path(setup_sd.python_command())
        other = exe.parent / "previous"
        other.touch()
        with patch.object(env, "works", return_value=False), patch.object(env, "failure", return_value=RuntimeError("bundle_probe")):
            with self.assertRaisesRegex(RuntimeError, "bundle_probe"):
                env.prepare(self.state)
        self.assertTrue(other.exists())

    def test_wrong_platform_and_arch(self):
        index = dict(system="Darwin", machine="x86_64")
        with patch.object(platform, "system", return_value="Linux"):
            with self.assertRaisesRegex(RuntimeError, "platform"):
                env.check_platform(index)
        with patch.object(platform, "system", return_value="Darwin"), patch.object(platform, "machine", return_value="arm64"):
            with patch.object(platform, "mac_ver", return_value=("13.6", "", "")):
                with self.assertRaisesRegex(RuntimeError, "macos"):
                    env.check_platform(index)
            with patch.object(platform, "mac_ver", return_value=("14.1", "", "")):
                with self.assertRaisesRegex(RuntimeError, "arch"):
                    env.check_platform(index)

    def test_never_extract_traversal_or_symlinks(self):
        for key, mode in [("../escape", 0o100644), ("/escape", 0o100644),
                          ("bin/python", 0o120777), ("a\\b", 0o100644)]:
            self.install(key, mode)
            with self.assertRaisesRegex(RuntimeError, "^bundle$"):
                env.prepare(self.state)
            self.assertFalse(env.bundled_directory(self.state).exists())
