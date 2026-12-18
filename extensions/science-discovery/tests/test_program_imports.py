import json
import unittest
from unittest.mock import patch

from package.plugins.research import evidence, lab, programs
from package.plugins.research.sciencediscovery_evolve import script_domain as domain


class ProgramImports(unittest.TestCase):
    def setUp(self):
        self.plan = dict(metric="mae", direction="minimize", bounds=[0, 10], allowedImports=["math"])

    def test_manifest(self):
        fields = dict(objective="test", baseline="base.py", evaluator="score.py")
        for bad in (None, 1, "math", [1], ["a.b"], ["math", "math"], ["if"], ["a"] * 41):
            with self.subTest(bad=bad), self.assertRaises(programs.ExperimentError):
                programs.parse_manifest(json.dumps(dict(fields, allowedImports=bad)))
        for good in ([], ["math"], ["math", "collections"]):
            parsed = programs.parse_manifest(json.dumps(dict(fields, allowedImports=good)))
            self.assertEqual(parsed[0]["allowedImports"], good)
        self.assertNotIn("allowedImports", programs.import_rules(fields))

    def test_static_scope(self):
        for code in ("import math as m", "from math import pi", "# import os", "x='import sys'"):
            programs.check_imports(self.plan, code)
        for code in ("import math, itertools as it", "def f():\n from os.path import sep",
                     "from .math import pi", "f=__import__", "i.import_module('os')", "import "):
            with self.subTest(code=code), self.assertRaises(programs.ExperimentError):
                programs.check_imports(self.plan, code)
        programs.check_imports({}, "import itertools")
        with self.assertRaises(programs.ExperimentError):
            programs.check_imports(dict(allowedImports=[]), "import math")

    def test_reject_before_launch(self):
        with patch.object(domain, "_run_evaluator", side_effect=AssertionError):
            with self.assertRaisesRegex(programs.ExperimentError, "基线试跑失败.*itertools"):
                programs.probe(self.plan, ["import itertools", "score"])
            with self.assertRaisesRegex(programs.ExperimentError, "itertools"):
                programs.measure(self.plan, "import itertools", "score", [8, 9])

    def test_replay_and_identity(self):
        sources = {"baseline.py": "import math", "candidate.py": "from math import pi", "evaluate.py": "score"}
        score = programs.card(self.plan, "score")["hash"]
        job = dict(self.plan, nodes=[dict(index=0, sha=lab.digest("import math"))], scorecard=score)
        evidence._script_replay(sources, job, [0, 10], "test")
        self.assertEqual(json.loads(sources['replay.json'])['allowedImports'], ['math'])
        self.assertNotEqual(programs.card(dict(self.plan, allowedImports=[]), "score")["hash"], score)
        self.plan.pop("allowedImports")
        self.assertNotEqual(programs.card(self.plan, "score")["hash"], score)

    def test_rejected_label_does_not_use_engine_index(self):
        from package.plugins.research import experiment
        sha = lab.digest("import itertools")
        failure = dict(sha=sha, reason="未授权导入 itertools")
        job = dict(files={"first.py": sha}, allowedImports=["math"], importRejections=[failure])
        self.assertEqual(list(experiment.import_notes(job)), ["first.py · 未授权导入 itertools"])
        self.assertEqual(experiment.import_summary(job)["importRejections"], [failure])
        job["files"] = {}
        self.assertIn(sha[:8], next(experiment.import_notes(job)))
        self.assertEqual(experiment.import_summary({}), {})
