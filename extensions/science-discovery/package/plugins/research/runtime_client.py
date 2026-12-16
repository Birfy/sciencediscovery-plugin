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


current_session = setup_sd.fresh_research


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
        if kind not in ("evolve_run", "idea_tree_run"):
            yield rpc
            return
        algorithm = (
            "idea-tree" if kind == "idea_tree_run" else payload["plan"]["algorithm"]
        )
        tools = (await rpc("mcp_app.list_tools", dict(server="sdresearch")))["tools"]
        names = {tool["name"] for tool in tools}
        # Old workers can list engine_status without supporting Idea Tree probes.
        probe = "puct" if kind == "idea_tree_run" else algorithm
        if "engine_status" in names and await compatible(rpc, probe):
            if probe == algorithm or await compatible(rpc, algorithm):
                yield rpc
                return
        # Older gateway workers may still own the previous version's stdio process.
        # Switch only before the single-use ticket is issued. Never resubmit a job.
        if not {kind, "task_step"}.issubset(names):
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


def model_failure(exc):
    # Raw provider errors may contain the API key, prompt or server response.
    seen = set()
    while exc is not None and id(exc) not in seen:
        seen.add(id(exc))
        code = getattr(exc, "status_code", None)
        if code is None:
            code = getattr(getattr(exc, "response", None), "status_code", None)
        if code in (401, 403):
            return "模型鉴权失败，请核对 WorkSwarm 中的密钥和模型访问权限。"
        if code == 429:
            return "模型服务返回 429，请检查限流或额度，稍后再试。"
        if isinstance(code, int) and 400 <= code <= 599:
            return f"模型服务返回 HTTP {code}，请核对模型配置与服务状态。"
        if isinstance(exc, TimeoutError) or "Timeout" in type(exc).__name__:
            return "等待模型回复超时（单次上限 120 秒）。请检查模型延迟，或换用响应更快的模型。"
        if isinstance(exc, ConnectionError) or "Connect" in type(exc).__name__:
            return "无法连接模型服务，请检查模型地址和网络。"
        exc = exc.__cause__ or exc.__context__
    return "会话模型请求失败，请在 WorkSwarm 中验证该模型的连接和配置。"


async def model_answer(model, msgs):
    if model is None:
        raise programs.ExperimentError("本次任务没有获得模型调用授权。")
    try:
        result = await asyncio.wait_for(model.invoke(msgs), 120)
    except Exception as exc:
        raise programs.ExperimentError(model_failure(exc)) from None
    if getattr(result, "finish_reason", None) in ("length", "max_tokens"):
        raise programs.ExperimentError(
            "模型达到输出上限，未采用截断的回复。请降低推理强度、简化任务或切换模型后重试。"
        )
    content = getattr(result, "content", None)
    if not isinstance(content, str) or not content.strip():
        raise programs.ExperimentError("模型未返回可用正文，请检查输出长度与推理设置。")
    usage = getattr(result, "usage_metadata", None)
    # WorkSwarm returns a Pydantic UsageMetadata. Some adapters return a dict.
    tokens = (
        usage.get("total_tokens")
        if isinstance(usage, dict)
        else getattr(usage, "total_tokens", None)
    )
    if type(tokens) is not int or tokens <= 0:
        tokens = None
    return dict(content=content, tokens=tokens)


async def run(kind, payload, model, emit, stop):
    try:
        return await run_job(kind, payload, model, emit, stop)
    except programs.ExperimentError:
        raise
    except TimeoutError:
        raise programs.ExperimentError("等待 sdresearch 响应超时，请在工具与资源中重新自检。") from None
    except (OSError, ValueError, KeyError, ImportError) as exc:
        raise programs.ExperimentError(
            f"sdresearch 通信异常（{type(exc).__name__}），请在工具与资源中重新自检。"
        ) from None


async def run_job(kind, payload, model, emit, stop):
    async with transport(kind, payload) as rpc:
        key = (await submit(rpc, kind, payload))["job"]
        replies = {}
        finished = False
        calls = 0

        async def answer(ref, msgs):
            return ref, await model_answer(model, msgs)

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
                    raise programs.ExperimentError(f"本轮已达 {cap} 次模型请求上限，未提交额外请求。")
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
    model = None
    if not plan.get("local"):
        model = assist.configured_model(plan["model"], program=plan["kind"] == "program")
    job = await run("evolve_run", dict(plan=plan, blocks=blocks), model, notify, cancel)
    job["service"] = "sdresearch.evolve_run"
    return job


async def tree(r, model, notify, stop):
    async def emit(info):
        if notify:
            notify(
                info.get("checkpoint") or dict(phase=info["phase"], nodes=[None] * info["nodes"]), info["calls"]
            )

    out = await run("idea_tree_run", dict(record=r), model, emit, stop)
    r.clear()
    r.update(out["record"])
    return out["calls"]
