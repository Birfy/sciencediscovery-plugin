import json
from pathlib import Path
import tempfile
import unittest

from package.plugins.research import programs
from package.plugins.research.sciencediscovery_evolve.test_gate_domain import (
    TestGateError, _read_junit,
)


class GateTests(unittest.TestCase):
    def setUp(self):
        self.m = json.loads((Path(__file__).parents[1] / "examples/test_gate/run.json").read_text())

    def test_locked(self):
        for change in (
            dict(frozenGlobs=[]), dict(testCmd=["a.py"]), dict(testCmd=["--debug"]),
            dict(entrypointPath="../solver.py"), dict(entrypointPath="RUN_TESTS.py"),
            dict(frozenGlobs=["run_tests.py", "*.py"]), dict(caseSplit={"seed": True}),
            dict(caseSplit={"gateGroups": -1}), dict(metric="mae"), dict(direction="minimize"),
            dict(testCmd=["run_tests.py", "-m"]), dict(setupCmd=["pip"]),
        ):
            with self.subTest(change=change), self.assertRaises(programs.ExperimentError):
                programs.parse_manifest(json.dumps({**self.m, **change}))
        m, files, rounds, workers = programs.parse_manifest(json.dumps(self.m))
        self.assertEqual((rounds, workers, m["metric"]), (3, 1, "tests"))
        self.assertEqual(files[:3], ["solver.py", "run_tests.py", "cases.py"])

    def test_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)/"r.xml"
            ok = '<testcase name="a"/>'
            fail = '<testcase name="b"><failure/></testcase>'
            for cases in (ok + ok, "<testcase/>", '<testcase name="x"><skipped/></testcase>',
                          "", "x" * 2100000, "<!DOCTYPE a>" + ok):
                p.write_text("<testsuite>" + cases + "</testsuite>")
                with self.assertRaises(TestGateError):
                    _read_junit(p)
            p.write_text("<testsuite>" + ok + fail + "</testsuite>")
            self.assertEqual(_read_junit(p), {"::a": True, "::b": False})
            link = p.with_name("link")
            link.symlink_to(p)
            with self.assertRaises(TestGateError):
                _read_junit(link)
