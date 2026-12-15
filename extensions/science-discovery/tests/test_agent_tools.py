import sys, json, unittest, tempfile
from pathlib import Path
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import (
    agent_tools as tools,
    extension,
    output_files,
    assist,
)
from openjiuwen.core.common.utils.schema_utils import SchemaUtils


class ToolCases(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.host = extension.Research()
        self.snap = NS(exists=False, version=0)

        async def save(ref, value, expected_version):
            self.assertEqual(self.snap.version, expected_version)
            self.snap.value = value
            self.snap.exists = True
            self.snap.version += 1

        self.ops = NS(
            session_context=NS(session_id="test", metadata={}),
            state=NS(set=save, get=AsyncMock(return_value=self.snap)),
            tool=NS(register=AsyncMock()),
        )
        self.turn = dict(user_query="创建一个本地实验", request_id="req")
        self.host.inflight[self.host.sid(self.ops)] = self.turn

    async def call(self, name, **kw):
        return await tools.invoke(self.host, self.ops, name, kw)

    async def test_public_literature(self):
        record = dict(
            rows=[
                dict(
                    url="https://doi.org/10.1038/nature14539",
                    identifier="10.1038/nature14539",
                )
            ],
            failed=["europepmc"],
            query="urban heat island",
            source="all",
        )
        with patch.object(
            tools.setup_sd, "search", AsyncMock(return_value=record)
        ) as search:
            result = await self.call("search_literature", query="urban heat island")
            search.assert_awaited_once_with("urban heat island", "all", 5)
            self.assertTrue(result["saved"])
            self.assertEqual(self.snap.value["branches"][0]["papers"], record)
            self.assertEqual(result["failed"], ["europepmc"])
            self.assertNotIn("paid_search", extension.ALLOWED)

    async def test_invalid_queries(self):
        with patch.object(tools.setup_sd, "search", AsyncMock()) as search:
            for args in (
                {"query": " "},
                {"query": "password=1234"},
                {"query": "heat", "source": "weird"},
                {"query": "heat", "limit": 11},
            ):
                self.assertIn("error", await self.call("search_literature", **args))
            search.assert_not_awaited()

    async def test_disabled_literature(self):
        from contextlib import asynccontextmanager

        sd = tools.setup_sd
        calls = []

        async def rpc(method, args):
            calls.append(method)
            if method == "mcp.list":
                return dict(
                    items=[
                        dict(
                            name=sd.SERVER, connection_state="connected", enabled=False
                        )
                    ]
                )
            if method == "mcp.show":
                return dict(
                    item=dict(sd.spec(), enabled=False, connection_state="connected")
                )
            raise AssertionError(method)

        @asynccontextmanager
        async def gateway():
            yield rpc

        with patch.object(sd, "local_gateway", gateway):
            out = await self.call("search_literature", query="urban heat island")
            self.assertIn("未连接", out["error"])
            self.assertEqual(calls, ["mcp.list", "mcp.show"])

    async def test_native_cards(self):
        await tools.register(self.ops)
        cards = [v.args[0].card for v in self.ops.tool.register.await_args_list]
        self.assertEqual(len(cards), 7)
        self.assertEqual({c.name for c in cards}, tools.NAMES)
        for c in cards:
            self.assertIn(c.name, extension.ALLOWED)
        card = next(c for c in cards if c.name == "create_evolve_run")
        parsed = SchemaUtils.format_with_schema(
            dict(statement="优化无损压缩算法", local=True),
            card.input_params,
            skip_none_value=False,
        )
        self.assertEqual((await self.call(card.name, **parsed))["status"], "design")

    async def test_inactive(self):
        self.assertIn(
            "error", json.loads(await tools.implementation("get_evolve_budget")())
        )

    async def test_scope_and_stop(self):
        a = await self.call("create_evolve_run", statement="无损压缩", local=True)
        self.assertTrue(a["requiresConfirmation"])
        self.assertIn("error", await self.call("stop_evolve_run", runId=a["runId"]))
        self.turn["user_query"] = "停止实验"
        self.assertEqual(
            (await self.call("stop_evolve_run", runId="someone-else"))["status"],
            "not_found",
        )
        self.assertEqual(
            (await self.call("stop_evolve_run", runId=a["runId"]))["status"],
            "cancelled",
        )
        self.assertEqual((await self.call("get_evolve_run"))["status"], "cancelled")

    async def test_explicit_user_budget(self):
        plan = await self.call(
            "create_evolve_run", statement="优化无损字节压缩算法 6 次扩展", expansions=5
        )
        self.assertEqual(plan["expansions"], 6)
        self.assertTrue(plan["requiresConfirmation"])

    async def test_budget(self):
        result = await self.call(
            "create_evolve_run", statement="改进文本", expansions=4
        )
        self.assertIn("error", result)
        self.assertFalse(self.snap.exists)

    async def test_direct(self):
        self.turn["user_query"] = "直接运行本地压缩示例"
        a = await self.call(
            "create_evolve_run", statement="无损压缩", local=True, expansions=2
        )
        self.assertEqual(a["status"], "queued")
        self.assertEqual((await self.call("get_evolve_run"))["runId"], a["runId"])
        self.assertIn(
            "error",
            await self.call("create_evolve_run", statement="无损压缩", local=True),
        )

    async def test_tree(self):
        with patch.object(assist, "session_model", AsyncMock(return_value="m")):
            t = await self.call(
                "create_idea_research", objective="城市气温变化", materials="样例"
            )
        self.assertEqual(t["status"], "awaiting_confirmation")
        self.assertEqual(
            (await self.call("get_idea_research"))["researchId"], t["researchId"]
        )
        self.assertEqual(
            (await self.call("get_idea_research", researchId="invalid"))["status"],
            "not_found",
        )

    async def test_attachment(self):
        with tempfile.TemporaryDirectory() as root:
            work = Path(root) / "work"
            work.mkdir()
            p = work / "water.pdb"
            p.write_text("test")
            ops = NS(
                session=NS(
                    root=AsyncMock(return_value=None),
                    cwd=AsyncMock(return_value=str(work)),
                )
            )
            state = {}
            for raw in (str(p), [str(p)], json.dumps([str(p)])):
                entries = output_files.paths(
                    NS(
                        tool_name="send_file_to_user",
                        arguments=json.dumps(dict(abs_file_path_list=raw)),
                    )
                )
                self.assertEqual(entries, [str(p)])
                await output_files.remember(None, state, "a", entries + ["water.pdb"])
                self.assertEqual(len(state["outputs"]["a"]), 1)
            self.assertEqual((await output_files.read(ops, str(p)))["content"], "test")
            self.assertIsNone(await output_files.read(ops, "../o.pdb"))
            outside = work.parent / "o.pdb"
            outside.write_text("no")
            self.assertIsNone(await output_files.read(ops, str(outside)))
            (work / "symlink.pdb").symlink_to(outside)
            self.assertIsNone(await output_files.read(ops, "symlink.pdb"))
