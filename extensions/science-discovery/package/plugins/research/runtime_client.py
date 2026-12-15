"""Call WorkSwarm-managed MCP tools. Provider credentials never enter MCP."""

import asyncio, base64, json, os, secrets, time
from contextlib import asynccontextmanager
from . import setup_sd, programs, assist, engines


async def call(rpc, tool, **args):
    r = await rpc(
        "mcp_app.call_tool", dict(server="sdresearch", tool=tool, arguments=args)
    )
    data = r.get("structuredContent")
    if r.get("isError") or not isinstance(data, dict):
        raise programs.ExperimentError(
            "科研 MCP 调用失败 · " + tool + "。请检查扩展版本、连接和运行依赖。"
        )
    if data.get("error"):
        raise programs.ExperimentError(data["error"])
    return data


async def require_service(rpc):
    if not await setup_sd.ready_server(rpc, "sdresearch"):
        raise programs.ExperimentError("请在 WorkSwarm 的 MCP 管理中连接 sdresearch。")


@asynccontextmanager
async def current_session():
    """Only used after verifying WorkSwarm has enabled our exact script."""
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client
    import sys

    params = StdioServerParameters(
        command=sys.executable,
        args=["-I", str(setup_sd.PACKAGE / "runtime_server.py")],
        env={},
    )
    failure = None
    with open(os.devnull, "w") as err:
        async with stdio_client(params, errlog=err) as (reader, writer):
            async with ClientSession(reader, writer) as client:
                await client.initialize()

                async def rpc(method, args):
                    if method != "mcp_app.call_tool" or args["server"] != "sdresearch":
                        raise ValueError("Unexpected MCP endpoint")
                    result = await client.call_tool(args["tool"], args["arguments"])
                    return dict(
                        isError=result.isError,
                        structuredContent=result.structuredContent,
                    )

                try:
                    yield rpc
                except Exception as exc:
                    # Preserve the specific experiment error across anyio task groups.
                    failure = exc
    if failure is not None:
        raise failure


async def compatible(rpc, algorithm):
    info = await call(rpc, "engine_status", algorithm=algorithm)
    return (
        info.get("version") == engines.VERSION
        and info.get("ready") is True
        and info.get("algorithm") == algorithm
    )


@asynccontextmanager
async def transport(kind, payload):
    async with setup_sd.local_gateway() as rpc:
        await require_service(rpc)
        if kind != "evolve_run":
            yield rpc
            return
        algorithm = payload["plan"]["algorithm"]
        tools = (await rpc("mcp_app.list_tools", dict(server="sdresearch")))["tools"]
        names = {tool["name"] for tool in tools}
        if "engine_status" in names and await compatible(rpc, algorithm):
            yield rpc
            return
        # Older gateway workers may still own the previous version's stdio process.
        # Switch only before the single-use ticket is issued. Never resubmit a job.
        if not {"evolve_run", "task_step"}.issubset(names):
            raise programs.ExperimentError("请重新连接 sdresearch 并重启 WorkSwarm。")
        await require_service(rpc)
        async with current_session() as fresh:
            if not await compatible(fresh, algorithm):
                raise programs.ExperimentError(
                    "SD 引擎版本不匹配，请重新安装插件并重启 WorkSwarm。"
                )
            yield fresh


async def start(rpc, kind, payload):
    await require_service(rpc)
    return await submit(rpc, kind, payload)


async def submit(rpc, kind, payload):
    root = setup_sd.STATE_DIR / "jobs"
    root.mkdir(exist_ok=True, parents=True, mode=0o700)
    for old in root.glob("?" * 48):
        try:
            if old.is_file() and old.stat().st_mtime < time.time() - 180:
                old.unlink(missing_ok=True)
        except OSError:
            pass
    ticket = secrets.token_hex(24)
    path = root / ticket
    raw = json.dumps(
        dict(payload=payload, kind=kind, expires=time.time() + 55),
        ensure_ascii=False,
        allow_nan=False,
    ).encode()
    if len(raw) > 8 * 1024**2:
        raise programs.ExperimentError("本次数据超过 8 MB，请缩小实验或图谱范围。")
    try:
        with os.fdopen(
            os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb"
        ) as file:
            file.write(raw)
        return await call(rpc, kind, ticket=ticket)
    finally:
        path.unlink(missing_ok=True)


async def one(kind, payload):
    async with setup_sd.local_gateway() as rpc:
        return await start(rpc, kind, payload)


async def run(kind, payload, model, emit, stop):
    async with transport(kind, payload) as rpc:
        key = (await submit(rpc, kind, payload))["job"]
        replies = {}
        finished = False
        calls = 0

        async def answer(ref, msgs):
            if model is None:
                raise RuntimeError("Model not authorized")
            result = await asyncio.wait_for(model.invoke(msgs), 72)
            usage = getattr(result, "usage_metadata", None) or {}
            return ref, dict(content=result.content, tokens=usage.get("total_tokens"))

        try:
            while True:
                out = await call(
                    rpc, "task_step", job=key, replies=replies, cancel=stop.is_set()
                )
                for record in out.get("progress", []):
                    await emit(record)
                if out["status"] == "done":
                    finished = True
                    return out["result"]
                asks = out.get("requests", {})
                calls += len(asks)
                cap = (
                    48
                    if kind == "idea_tree_run"
                    else 40
                    if payload["plan"]["kind"] == "text"
                    else payload["plan"]["rounds"]
                )
                if calls > cap:
                    raise RuntimeError("Model budget exceeded")
                replies = {}
                if asks and not stop.is_set():
                    tasks = [asyncio.create_task(answer(k, v)) for k, v in asks.items()]
                    try:
                        while not stop.is_set() and not all(t.done() for t in tasks):
                            await asyncio.wait(
                                tasks, timeout=0.18, return_when=asyncio.ALL_COMPLETED
                            )
                        if not stop.is_set():
                            replies = dict(await asyncio.gather(*tasks))
                    finally:
                        for task in tasks:
                            if not task.done():
                                task.cancel()
                        await asyncio.gather(*tasks, return_exceptions=True)
        finally:
            if not finished:
                try:
                    await call(rpc, "task_step", job=key, cancel=True)
                except Exception:
                    pass


async def evolve(plan, blocks, notify, cancel):
    if plan["kind"] == "codec":
        blocks = [base64.b64encode(b).decode() for b in blocks]
    model = None if plan.get("local") else assist.configured_model(plan["model"])
    job = await run("evolve_run", dict(plan=plan, blocks=blocks), model, notify, cancel)
    job["service"] = "sdresearch.evolve_run"
    return job


async def tree(r, model, notify, stop):
    async def emit(info):
        if notify:
            notify(
                dict(phase=info["phase"], nodes=[None] * info["nodes"]), info["calls"]
            )

    out = await run("idea_tree_run", dict(record=r), model, emit, stop)
    r.clear()
    r.update(out["record"])
    return out["calls"]
