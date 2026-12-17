"""Run from an unpacked release with python -I and no global AgentDescent."""

import asyncio, json
import sys
import tempfile
import threading
from pathlib import Path
from types import SimpleNamespace
import zipfile


class BlockExternal:
    @staticmethod
    def find_spec(fullname, path=None, target=None):
        if fullname.split(".")[0] == "agentdescent":
            raise ModuleNotFoundError(name=fullname)


class Model:
    def __init__(self):
        self.counter = 0

    async def invoke(self, msgs):
        self.counter += 1
        return SimpleNamespace(content=json.dumps(["bz2", self.counter, "raw"]))


async def check():
    from research import runtime_server as server, experiment, codec

    for algo in ("puct", "openevolve"):
        assert (await server.engine_status(algo))["ready"]
        for local in (True, False):
            state = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
            plan = experiment.create(state, "无损字节压缩", dict(algorithm=algo))
            plan.update(
                local=local,
                rounds=6,
                model="fixture",
                probe=codec.probe(
                    codec.corpus(Path(codec.__file__).read_bytes()), plan["base"]
                ),
            )
            progress = []

            async def emit(node):
                progress.append(node["index"])

            job = await experiment.execute(
                plan,
                codec.corpus(Path(codec.__file__).read_bytes()),
                emit,
                threading.Event(),
                model=Model(),
            )
            assert job["method"] == algo and job["winner"] in progress
            assert len(progress) == 7 and len(job["nodes"]) == 7, progress
            assert job["fallback"] == 0 and job["calls"] == (0 if local else 6)
            assert job["holdout"]["size"] > 0
            print(
                algo, "local" if local else "fixture", progress, job["holdout"]["size"]
            )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as work:
        with zipfile.ZipFile(sys.argv[1]) as archive:
            archive.extractall(work)
        sys.path.insert(0, str(Path(work) / "plugins"))
        sys.meta_path.insert(0, BlockExternal())
        asyncio.run(check())
