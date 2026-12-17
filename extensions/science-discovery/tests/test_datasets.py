"""Contract checks for the CSV adapter, complementary to desktop runs."""
import json
import tempfile
import unittest
from pathlib import Path
from package.plugins.research import datasets, programs, evidence

SPLIT = dict(rolloutShards=4, gateShards=8, testShards=2, seed=42, shardRows=10)
MANIFEST = dict(mode="dataset_metric", objective="Predict a continuous target",
                baseline="base.py", datasetPath="data.csv", metric="mae",
                targetColumn="y", split=SPLIT)


class Datasets(unittest.TestCase):
    def test_original_split(self):
        for seed, prefix in [(42, [209,281,325,41,330]), (0, [147,142,40,111,288]),
                             (2**31, [45,354,225,358,241]), (2**32-1, [378,16,205,189,115])]:
            data = datasets.plan(398, dict(SPLIT, seed=seed))
            self.assertEqual(data["trainRows"][:5], prefix)
            all_rows = data["trainRows"] + [r for s in data["shards"] for r in s["rows"]]
            self.assertEqual(sorted(all_rows), list(range(398)))
            self.assertEqual(len(data["trainRows"]), 258)
        with self.assertRaises(programs.ExperimentError):
            datasets.plan(140, SPLIT)

    def test_validate(self):
        for changes in [dict(split=dict(SPLIT, seed=True)), dict(evaluator="eval.py"),
                        dict(split=dict(SPLIT, gateShards=4)), dict(direction="maximize"),
                        dict(datasetPath="../private.csv"), dict(metric="bad")]:
            with self.assertRaises(programs.ExperimentError):
                programs.parse_manifest(json.dumps(dict(MANIFEST, **changes)))
        for metric, direction in datasets.METRICS.items():
            m, names, _, _ = programs.parse_manifest(json.dumps(dict(MANIFEST, metric=metric)))
            self.assertEqual(m["direction"], direction)
            self.assertEqual(names, ["base.py", "data.csv"])

    def test_stage(self):
        info = dict(datasets.settings(dict(MANIFEST)), rows=150)
        for text in ("y,y\n1,2", "x,y\n1,NaN", "x,y\n1,inf", "x,y\n1,2,3"):
            with self.assertRaises(programs.ExperimentError):
                datasets.table(text, info)
        data = "x,y\n" + "".join(f"{i},{i*2}\n" for i in range(150))
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            datasets.stage(root, dict(dataset=info, metric="mae"), data)
            self.assertEqual((root/"mae/train.csv").read_text().splitlines()[0], "x,y")
            for i in range(14):
                part = root/"mae"/str(i)
                header, *rows = (part/"test.csv").read_text().splitlines()
                self.assertEqual(header, "x")
                self.assertEqual([int(x)*2 for x in rows], json.loads((part/"truth.json").read_text()))
            self.assertEqual(list(datasets.indices(SPLIT, "test")), [12,13])
