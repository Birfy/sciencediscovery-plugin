from copy import deepcopy
import unittest

from package.plugins.research import design, experiment, extension as ui, lab, programs


class ContinueWinner(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.state = s = dict(mode="evolve", active=0, branches=[dict(name="Q", notes=[])])
        obj = dict(contract="f()", baseline="def f(): return 1", metric="loss",
                   evaluator="# SCIENCE_AGENT_SHARDS SCIENCE_AGENT_RESULT candidate loss",
                   bounds=[0, 10], direction="minimize")
        d = experiment.create(s, "f()")
        d.update(kind="program", input="会话实验草案", draft=obj, metric=obj["metric"],
                 direction=obj["direction"], bounds=obj["bounds"], step=4, model="test",
                 extended=True, rounds=5, files=["baseline.py", "evaluate.py"],
                 hashes=[design.digest(obj), lab.digest(obj["baseline"]), lab.digest(obj["evaluator"])])
        code = "def f(): return 0"
        job = dict(id="old", winner=1, scorecard="card", model="test", method="puct",
                   test=[1, 0], calls=2, provider="model", metric="loss", direction="minimize",
                   nodes=[dict(index=0, text=obj["baseline"], sha=d["hashes"][1]),
                          dict(index=1, text=code, sha=lab.digest(code), score=1)],
                   files=dict(zip([d["input"], *d["files"]], d["hashes"])))
        experiment.save(s, d, job)

    async def test_only_code_and_evaluator_carry_forward(self):
        s = self.state
        prior = deepcopy(s)
        self.assertIn("沿用优选", str(ui.composer_controls(s)))
        d = await design.from_winner(None, s)
        self.assertNotEqual(d["id"], prior["design"]["id"])
        self.assertFalse(d["local"] or d["auto"] or d.get("extended"))
        self.assertNotIn("model", d)
        self.assertEqual((d["step"], d["rounds"], d["status"]), (1, 1, "design"))
        self.assertEqual(design.frozen(d), [prior["versions"][0]["text"],
                                           prior["design"]["draft"]["evaluator"]])
        self.assertEqual(d["baselineSource"]["sha"], prior["versions"][0]["sha"])
        self.assertEqual(prior["versions"], s["versions"])
        self.assertEqual(prior["experiments"], s["experiments"])
        self.assertNotIn("ed_fork_", str(ui.composer_controls(s)))

    async def test_guards(self):
        for path in (("versions", 0, "sha"), ("design", "job", "nodes", 1, "text"),
                     ("design", "draft", "evaluator"), ("design", "ix"), ("mode",)):
            s = deepcopy(self.state)
            target = s
            for key in path[:-1]:
                target = target[key]
            target[path[-1]] = "modified"
            before = deepcopy(s)
            with self.assertRaises(programs.ExperimentError):
                await design.from_winner(None, s)
            self.assertEqual(before, s)

    async def test_program_controls_echo_only_current_settings(self):
        s = self.state
        d = await design.from_winner(None, s)
        for text, expected in (("改用 OpenEvolve", "OpenEvolve"), ("改为 2 次扩展", "2 次扩展"),
                               ("提高预算", "提高预算"), ("改用 PUCT", "PUCT")):
            self.assertTrue(await experiment.message(s, text, [], None))
            self.assertIn(expected, experiment.draft_reply(d))
            self.assertIn("尚未启动搜索", experiment.draft_reply(d))
        self.assertNotIn("OpenEvolve", experiment.draft_reply(d))
        self.assertFalse(await experiment.message(s, "为什么用 PUCT？", [], None))
        self.assertEqual(d["step"], 1)
