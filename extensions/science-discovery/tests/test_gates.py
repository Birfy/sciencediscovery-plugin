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


class GateFork(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        from types import SimpleNamespace
        from package.plugins.research import experiment, lab

        self.s = s = dict(mode="evolve", active=0, branches=[dict(name="Q", notes=[])])
        folder = Path(__file__).parents[1] / "examples/test_gate"
        self.files = {f.name: f.read_text() for f in folder.glob("*") if f.is_file()}

        async def read_file(*, path):
            return dict(status="ready", file={"content": self.files[path]})
        self.ops = SimpleNamespace(session=SimpleNamespace(read_file=read_file))
        meta, data = await programs.load(self.ops, "default.json")
        d = experiment.create(s, "suite")
        d.update(kind="program", step=4, model="project", **meta)
        job = dict(id="a"*32, winner=1, objective=d["objective"], testGate=d["testGate"],
                   scorecard=programs.card(d, data[1])["hash"], model="project", method="puct",
                   test=None, gateCheck=[0.5, 1], calls=0, provider="project", metric="tests",
                   direction="maximize", nodes=[
                       dict(index=i, score=r, text=code, sha=lab.digest(code),
                            cases=dict(ids="set", gate=dict(rate=r, passed=i+1, count=2)))
                       for i, (code,r) in enumerate([(data[0],0.5), (data[-1],1)])],
                   files=dict(zip([d["input"], *d["files"]], d["hashes"])))
        experiment.save(s, d, job)

    async def test_source_retained_and_checked(self):
        from package.plugins.research import design, experiment, gates

        d = await design.from_history(self.ops, self.s, "a"*32, 1)
        self.assertFalse(d["local"] or d.get("model") or d.get("probe"))
        d.update(status="failed")
        await experiment.message(self.s, "重试", [], self.ops)
        new = self.s["design"]
        self.assertNotEqual(d["id"], new["id"])
        self.assertEqual(new["step"], 1)
        code, bundle = await programs.frozen(self.ops, new)
        self.assertEqual(code, self.files["euclid.py"])
        with tempfile.TemporaryDirectory() as tmp:
            gates.stage(Path(tmp)/"a", new, code, bundle)
            with self.assertRaises(programs.ExperimentError):
                gates.stage(Path(tmp)/"b", new, code+" ", bundle)
        self.files["cases.py"] += " "
        with self.assertRaises(programs.ExperimentError):
            await programs.frozen(self.ops, new)

    async def test_export_requires_suite_action(self):
        from package.plugins.research import evidence
        v = self.s["versions"][0]
        action = evidence.project_action(v)
        self.assertTrue(action.startswith("export_project_suite_"))
        with self.assertRaises(programs.ExperimentError):
            await evidence.project_reproduction(self.ops, v, action.replace("suite_", ""))
        sources, meta = await evidence.project_reproduction(self.ops, v, action)
        self.assertIsNone(meta["test"])
        self.assertEqual(meta["gateCheck"], [0.5, 1])
        self.assertEqual(sources["solver.py"],self.files["solver.py"])
        self.assertEqual(sources[meta["candidateFile"]], v["text"])
        programs.parse_manifest(sources["replay.json"])
        self.files["run_tests.py"] += " "
        with self.assertRaises(programs.ExperimentError):
            await evidence.project_reproduction(self.ops, v, action)
