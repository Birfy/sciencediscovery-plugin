import asyncio, json, os, sys, threading, unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch
from types import SimpleNamespace as NS

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import codec, experiment as ex


class Compression(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.ops = NS(
            session=NS(
                read_file=AsyncMock(
                    return_value={"file": {"content": Path(codec.__file__).read_text()}}
                )
            )
        )
        self.s = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])

    async def send(self, q):
        return await ex.message(self.s, q, [], self.ops)

    def test_roundtrip(self):
        for algo in ("zlib", "bz2", "lzma"):
            for transform in ("raw", "delta", "even"):
                for data in (b"", b"\x00", os.urandom(135), bytes(range(256)) * 5):
                    c = (algo, 3, transform)
                    self.assertEqual(codec.decode(codec.encode(data, c), c), data)
        for c in [("bad", 1, "raw"), ("lzma", 9, "raw"), ("bz2", True, "delta")]:
            with self.assertRaises(ValueError):
                codec.encode(b"test", c)

    async def test_host(self):
        self.assertFalse(await self.send("优化一下压缩算法"))
        self.s["mode"] = "evolve"
        self.assertTrue(await self.send("优化一下压缩算法"))
        d = self.s["design"]
        self.assertEqual(d["step"], 1)
        await self.send("确认，继续")
        self.assertEqual(d["step"], 1)
        self.assertNotIn("probe", d)
        self.assertIn("样本", d["error"])
        await self.send("样本：codec.txt")
        await self.send("确认，继续")
        self.assertEqual(d["step"], 2)
        await self.send("确认检查点 1/4，继续。")
        self.assertEqual(d["step"], 2)
        await self.send("改成 3 次扩展，使用本地搜索")
        for reply in ("确认", "继续", "同意"):
            self.assertFalse(await self.send(reply))
            self.assertEqual(d["step"], 2)
        await self.send("确认，继续")
        self.assertEqual(d["step"], 3)
        for reply in ("确认", "继续", "同意", "确认，继续"):
            await self.send(reply)
            self.assertEqual(d["step"], 3)
            self.assertNotIn("launch", d)
        await self.send("确认并启动")
        self.assertEqual(d["status"], "running")
        updates = []

        async def notify(n):
            updates.append(n["index"])

        job = await ex.execute(
            d,
            codec.corpus(Path(codec.__file__).read_bytes()),
            notify,
            threading.Event(),
        )
        self.assertEqual(updates, [0, 1, 2, 3])
        self.assertEqual(job["calls"], 0)
        ex.save(self.s, d, job)
        self.assertIn("独立测试集", ex.describe(d))
        self.assertEqual(self.s["versions"][-1]["file"], "lossless.py")
        self.assertEqual(json.loads(json.dumps(self.s)), self.s)
        self.assertIn("def decompress", self.s["versions"][-1]["text"])

    async def test_auto(self):
        await self.send(
            "/evolve-design --algorithm openevolve --no-confirm 优化一下压缩算法"
        )
        d = self.s["design"]
        self.assertTrue(d["auto"])
        self.assertEqual(d["algorithm"], "openevolve")
        d.update(local=True, input="codec.txt")
        for _ in range(3):
            await ex.forward(d, self.ops)
        job = codec.search(
            d,
            codec.corpus(Path(codec.__file__).read_bytes()),
            None,
            lambda n: None,
            threading.Event(),
        )
        self.assertEqual(job["holdout"]["count"], 2)
        # Editing codec.py changes these shards. Check the actual winner
        # on unseen bytes, without assuming that every run beats its seed.
        samples = codec.corpus(Path(codec.__file__).read_bytes())
        winner = job["nodes"][job["winner"]]
        self.assertEqual(job["holdout"], codec.measure(winner["config"], samples[6:]))
        self.assertEqual(job["reference"], codec.measure(d["base"], samples[6:]))
        self.assertEqual(winner["size"], min(n["size"] for n in job["nodes"]))
        with self.assertRaises(ValueError):
            codec.search(
                d, codec.corpus(bytes(4096)), None, lambda n: None, threading.Event()
            )

    def test_local_search_can_improve_a_poor_baseline(self):
        blocks = codec.corpus((Path(__file__).parents[1] / "package" / "LICENSE").read_bytes())
        for algorithm in ("puct", "openevolve"):
            plan = ex.create(self.s, "无损压缩", dict(algorithm=algorithm))
            seed = ("zlib", 1, "delta")
            plan.update(base=seed, local=True, rounds=12, probe=codec.probe(blocks, seed))
            job = codec.search(plan, blocks, None, lambda n: None, threading.Event())
            self.assertLess(job["holdout"]["size"], job["reference"]["size"])
            self.assertEqual(len({tuple(n["config"]) for n in job["nodes"]}), 13)
            self.assertEqual(job["calls"], 0)
            for i, node in enumerate(job["nodes"][1:], 1):
                parent = job["nodes"][node["parent"]]
                previous = [dict(config=n["config"], gateBytes=n["size"]) for n in job["nodes"][:i]]
                expected = codec.local_variant(parent["config"], previous)
                self.assertEqual(tuple(node["config"]), expected)

    def test_parent_and_observed_sizes_affect_local_proposal(self):
        previous = [dict(config=(c, level, "raw"), gateBytes=size)
                    for c, level, size in (("zlib", 6, 50), ("bz2", 9, 75), ("lzma", 3, 65))]
        a, b, c = (row["config"] for row in previous)
        self.assertEqual(codec.local_variant(a, previous)[0], "zlib")
        self.assertEqual(codec.local_variant(b, previous)[0], "bz2")
        for mode in ("delta", "even"):
            previous.append(dict(config=("zlib", 9, mode), gateBytes=100))
        self.assertEqual(codec.local_variant(a, previous)[0], "lzma")
        previous[1]["gateBytes"] = 60
        self.assertEqual(codec.local_variant(a, previous)[0], "bz2")
        with self.assertRaises(ValueError):
            codec.local_variant(("zlib", 2, "raw"), previous)

    async def test_no_implicit_text(self):
        # This case exercises the missing-input branch, never a configured
        # desktop model. A valid program design has its own positive tests.
        pkg = ex.__package__
        with (patch(pkg + ".assist.session_model", AsyncMock(return_value="test")),
              patch(pkg + ".assist.configured_model", return_value={}),
              patch(pkg + ".runtime_client.model_answer",
                    AsyncMock(return_value={"content": '{"missing":"需要可测量的目标"}'})) as model):
            self.assertTrue(await self.send("/evolve-design 改进计算程序"))
            model.assert_awaited_once()
        self.assertEqual(self.s["design"]["missingGoal"], "改进计算程序")
        await self.send("确认")
        self.assertEqual(self.s["design"]["status"], "unsupported")

    async def test_upgrade(self):
        self.s["branches"][0]["run"] = dict(
            objective="优化一下压缩算法", items=[], method="open"
        )
        ex.migrate(self.s)
        self.assertEqual(self.s["mode"], "off")
        self.assertEqual(self.s["design"]["algorithm"], "openevolve")
        self.assertEqual(self.s["design"]["kind"], "codec")
        self.assertEqual(self.s["design"]["step"], 1)
