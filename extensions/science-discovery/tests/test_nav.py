"""Gateway integration dependencies are required for these hook tests."""

import sys, unittest
from dataclasses import dataclass
from types import SimpleNamespace as Record
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.brand.extension import Brand


@dataclass
class Reply:
    decision: str = "forward"
    payload: dict | None = None
    error: str | None = None
    code: int = 0


class Navigation(unittest.IsolatedAsyncioTestCase):
    async def test_overlay(self):
        handler = Brand()
        data = {"rsi_enabled": "true", "rea_enabled": True, "other": 3}
        req = Record(
            method="config.get",
            channel_id="web",
            transport="websocket",
            request_id="1",
            connection_id="a",
        )
        frame = Record(
            payload=data, ok=True, method=None, request_id="1", connection_id="a"
        )

        async def original(evt):
            return Reply()

        async def downstream(evt):
            return Reply("replace", dict(data, other=7))

        async def response(send=original):
            return await handler.on_reply(Record(event_input=frame), None, send)

        async def read():
            await handler.on_config(Record(event_input=req), None, original)

        await read()
        frame.connection_id = "b"
        self.assertEqual(await response(), Reply())
        frame.connection_id = "a"
        self.assertEqual(
            (await response(downstream)).payload,
            dict(rea_enabled=False, rsi_enabled="false", other=7),
        )
        self.assertTrue(data["rea_enabled"])
        self.assertEqual(data["rsi_enabled"], "true")
        self.assertEqual(await response(), Reply())
        req.channel_id = "other"
        await read()
        self.assertEqual(await response(), Reply())
        req.channel_id = "web"
        req.method = "config.set"
        await read()
        self.assertEqual(await response(), Reply())


if __name__ == "__main__":
    unittest.main()
