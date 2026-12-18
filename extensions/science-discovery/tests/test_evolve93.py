import asyncio, json, os, sys, threading, unittest
from pathlib import Path
from unittest.mock import AsyncMock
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
        self.assertLess(job["holdout"]["size"], job["reference"]["size"])
        with self.assertRaises(ValueError):
            codec.search(
                d, codec.corpus(bytes(4096)), None, lambda n: None, threading.Event()
            )

    async def test_no_implicit_text(self):
        self.assertTrue(await self.send("/evolve-design 改进计算程序"))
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
