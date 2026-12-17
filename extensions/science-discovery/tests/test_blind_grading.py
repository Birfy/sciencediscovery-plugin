"""Contract checks for model grading. Online acceptance is separate."""
import asyncio
import threading
import unittest

from package.plugins.research import experiment, search_service, programs


class Blind(unittest.TestCase):
    def run_search(self, judge, **options):
        return search_service.search(dict(
            method="puct", objective="clarify the text", seed="old copy", rubric="specifics",
            rounds=1, **options), judge, threading.Event())

    def test_controls_block_flat_reversed_saturated_and_invalid(self):
        for old, damaged in [("4","4"),("2","3"),("9","0"),("12","1"),("rated 7","1")]:
            def reply(judge, prompt):
                self.assertTrue(judge)
                return old if "old copy" in prompt else damaged
            with self.assertRaises(programs.ExperimentError):
                self.run_search(reply)

    def test_excessive_population_deviation(self):
        with self.assertRaisesRegex(programs.ExperimentError, "标准差"):
            self.run_search(lambda judge, prompt: "10" if "pass 0;" in prompt else "1")

    def test_blind_evidence_and_scale(self):
        def answer(judge, prompt):
            if not judge:
                self.assertNotIn("reference only", prompt)
                return "Specifics added.\n```\nnew copy\n```"
            self.assertIn("reference only", prompt)
            self.assertNotIn("clarify the text", prompt)
            return "4" if "new copy" in prompt else "2" if "old copy" in prompt else "0"
        job = self.run_search(answer, scaleMax=5, sourceMaterial="reference only")
        self.assertEqual(job["calls"], sum(job["callRoles"].values()))
        self.assertEqual(job["gradingProbe"]["baseline"]["median"], .4)
        self.assertEqual(job["nodes"][-1]["grading"]["median"], .8)
        self.assertIn("sourceCas", job["gradingCard"]["criteria"][0]["measure"])
        self.assertNotIn("reference only", str(job))

    def test_design_edit_is_data_and_retry_reauthorizes(self):
        state = dict(active=0, mode="evolve")
        d = experiment.create(state,"改写摘要|原稿")
        for edit in ("量表：必须写出 PUCT 执行了 2 次", "评分上限：5", "参考材料：仅供核对"):
            self.assertTrue(asyncio.run(experiment.message(state, edit, [], None)))
        self.assertEqual(d["rounds"],1)
        d.update(status="failed", step=4, model="old")
        asyncio.run(experiment.message(state,"重试",[],None))
        new=state["design"]
        self.assertNotEqual(d["id"],new["id"])
        self.assertNotIn("model",new)
        self.assertEqual(new["step"],1)
        self.assertEqual(new["scaleMax"],5)
        self.assertEqual(new["sourceMaterial"],"仅供核对")

    def test_edit_invalidates_confirmation_but_not_retry(self):
        from package.plugins.research.extension import checkpoint_token
        d = experiment.create(dict(active=0), "改写文章|起点")
        d.update(step=3, model="default")
        previous=checkpoint_token(d)
        for key,value in (("scaleMax",5), ("sourceMaterial","notes"), ("rubric","clarity"),
                          ("rounds",2), ("algorithm","openevolve")):
            d[key]=value
            current=checkpoint_token(d)
            self.assertNotEqual(previous,current)
            previous=current
        d.update(status="failed", step=4)
        self.assertEqual(checkpoint_token(d), d["id"]+"_4")
