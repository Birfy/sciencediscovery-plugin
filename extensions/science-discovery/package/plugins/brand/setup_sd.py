"""One-way import via public WorkSwarm methods, on first activation or explicit repair."""

import asyncio, json, os, uuid, re, sys, hashlib, logging
from pathlib import Path
from websockets.asyncio.client import connect


from contextlib import asynccontextmanager


@asynccontextmanager
async def local_gateway():
    path = (os.environ.get("WEB_PATH") or "/ws").lstrip("/")
    port = int(os.environ.get("WEB_PORT") or "19000")
    if not re.fullmatch(r"[a-zA-Z0-9_/-]+", path) or not 1 <= port <= 65535:
        raise ValueError("Invalid local gateway")
    options = dict(open_timeout=4, close_timeout=1, max_size=16 * 1024**2)
    import websockets

    if int(websockets.__version__.split(".")[0]) >= 15:
        options["proxy"] = None
    async with connect(f"ws://127.0.0.1:{port}/{path}", **options) as channel:

        async def rpc(method, params):
            key = str(uuid.uuid4())
            await channel.send(
                json.dumps(
                    dict(
                        id=key,
                        type="req",
                        method=method,
                        params=params,
                        is_stream=False,
                    )
                )
            )
            async with asyncio.timeout(28):
                async for msg in channel:
                    frame = json.loads(msg)
                    if frame.get("type") == "res" and frame.get("id") == key:
                        if not frame.get("ok"):
                            raise ValueError(method)
                        return frame.get("payload") or {}
            raise ConnectionError

        async with asyncio.timeout(4):
            if json.loads(await channel.recv()).get("event") != "connection.ack":
                raise ValueError("Gateway handshake")
        yield rpc


async def import_resources():
    base = PACKAGE / "resources"
    async with local_gateway() as rpc:
        installed = {
            x["name"]
            for x in (await rpc("skills.list", {"with_installed": True}))["skills"]
        }
        results = {
            "skills": [],
            "experts": [],
            "skipped": [],
            "failed": [],
            "inactive": [],
        }
        for name in SERVERS:
            try:
                results[name] = (
                    "connected"
                    if await ready_server(rpc, name, provision=True)
                    else "disabled"
                )
            except Exception:
                results["failed"].append(name)
        try:
            results["literature"] = await ensure_literature(rpc)
        except Exception:
            results["failed"].append(SERVER)
        for item in sorted((base / "skills").glob("sd-*")):
            if item.name in installed:
                results["skipped"].append(item.name)
                continue
            try:
                reply = await rpc(
                    "skills.import_local", dict(path=str(item.resolve()), force=False)
                )
                results["skills" if reply.get("success") else "failed"].append(
                    item.name
                )
            except ValueError:
                results["failed"].append(item.name)
        templates = (await rpc("agent_templates.list", {"filter": "local"}))[
            "templates"
        ]
        ids = {x.get("id") or x.get("name") for x in templates}
        for item in sorted((base / "experts").glob("sd-*")):
            if item.name in ids:
                results["skipped"].append(item.name)
                continue
            try:
                reply = await rpc(
                    "agent_templates.import_local", {"path": str(item.resolve())}
                )
                if reply.get("id") != item.name:
                    raise ValueError("id")
                if item.name in (
                    "sd-assessment-screener",
                    "sd-creative-material-design",
                    "sd-insight-aggregator",
                ):
                    results["inactive"].append(item.name)
                    continue
                await rpc("agent_templates.install", {"id": item.name})
                results["experts"].append(item.name)
            except ValueError:
                results["failed"].append(item.name)
        return results


PACKAGE = Path(__file__).resolve().parent.parent / "research"
SERVER = "sdliterature"
TOOL = "mcp_" + SERVER + "_search"
SCRIPT = PACKAGE / "literature" / "server.py"
STATE_DIR = Path.home() / ".local" / "share" / "science.discovery.native"
STAMP = STATE_DIR / (
    "resources-"
    + hashlib.sha256(
        (str(PACKAGE) + str(os.getenv("WEB_PORT", "19000"))).encode()
    ).hexdigest()[:16]
    + ".json"
)
_tasks = set()


def spec():
    if not SCRIPT.is_file():
        raise FileNotFoundError("missing literature connector")
    # Stdio transports inherit a minimal environment. Forward only public TLS/proxy settings.
    env = {
        k: os.environ[k]
        for k in ("SSL_CERT_FILE", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY")
        if k in os.environ and not any(ch in os.environ[k] for ch in "@?#")
    }
    return dict(
        name=SERVER,
        command=sys.executable,
        args=["-I", str(SCRIPT)],
        transport="stdio",
        enabled=True,
        env=env,
    )


def matches(d):
    return d.get("args") == ["-I", str(SCRIPT)] and d.get("command") == sys.executable


def owned_prior(details, script=None):
    args = details.get("args") or []
    if (
        len(args) != 2
        or args[0] != "-I"
        or details.get("command") != sys.executable
        or details.get("transport") != "stdio"
    ):
        return False
    script = script or SCRIPT
    if not isinstance(args[1], str) or len(SCRIPT.parents) < 5:
        return False
    package = SCRIPT.parents[4]
    try:
        old = Path(args[1]).relative_to(package).parts
        new = script.relative_to(package).parts
    except ValueError:
        return False
    return (
        package.name == "science.discovery.native"
        and len(old) > 1
        and old[1:] == new[1:]
        and bool(re.fullmatch(r"0\.9\.(?:[0-9]|1[0-9]|2[0-3])", old[0]))
        and details.get("enabled") is not False
        and not (
            set(details.get("env") or {})
            - {"SSL_CERT_FILE", "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY"}
        )
    )


class LiteratureUnavailable(RuntimeError):
    """Report a connection problem separately from a provider failure."""


async def ensure_literature(rpc, *, provision=True):
    config = spec()
    existing = next(
        (
            x
            for x in (await rpc("mcp.list", dict(filter="local")))["items"]
            if x.get("name") == SERVER
        ),
        None,
    )
    if existing:
        details = (await rpc("mcp.show", dict(name=SERVER)))["item"]
        if existing.get("enabled") is False or details.get("enabled") is False:
            return "disabled"
        if not matches(details):
            if not owned_prior(details):
                raise ValueError("A different connector has this name")
            if existing.get("connection_state") != "connected":
                return "disabled"
            await rpc("command.mcp", dict(action="update", **config))
            current = (await rpc("mcp.show", dict(name=SERVER)))["item"]
            if not matches(current) or current.get("connection_state") != "connected":
                raise RuntimeError("Update pending")
        if existing.get("connection_state") == "connected":
            return "connected"
        return "disabled"
    if not provision and report().get("literature") in ("disabled", "connected"):
        return "missing"
    await rpc("mcp.register_custom", config)
    result = await rpc("mcp.connect", dict(name=SERVER))
    if result.get("type") != "connected":
        raise RuntimeError("Not connected")
    return "connected"


SERVERS = {"sdresearch": "runtime_server.py", "sdsources": "sources_server.py"}


async def ready_server(rpc, name, provision=False):
    path = PACKAGE / SERVERS[name]
    if not path.is_file():
        raise FileNotFoundError(name)
    config = dict(spec(), name=name, args=["-I", str(path)])
    if name == "sdresearch":
        config["env"] = {}
    exists = next(
        (
            x
            for x in (await rpc("mcp.list", dict(filter="local")))["items"]
            if x.get("name") == name
        ),
        None,
    )
    if not exists:
        if not provision and report().get(name) == "connected":
            return False
        await rpc("mcp.register_custom", config)
        result = await rpc("mcp.connect", dict(name=name))
        if result.get("type") != "connected":
            return False
    current = (await rpc("mcp.show", dict(name=name)))["item"]
    if (
        current.get("enabled") is False
        or current.get("connection_state") != "connected"
    ):
        return False
    if current.get("args") != config["args"] and owned_prior(current, path):
        if name == "sdresearch" and current.get("env"):
            return False
        config["env"] = current.get("env") or {}
        await rpc("command.mcp", dict(action="update", **config))
        current = (await rpc("mcp.show", dict(name=name)))["item"]
        if (
            current.get("enabled") is False
            or current.get("connection_state") != "connected"
        ):
            return False
    same = (
        current.get("args") == config["args"]
        and current.get("command") == config["command"]
        and current.get("transport") == "stdio"
    )
    if not same:
        raise ValueError("MCP name in use")
    return True


async def fresh_call(arguments):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    cfg = spec()
    params = StdioServerParameters(
        command=cfg["command"], args=cfg["args"], env=cfg["env"]
    )
    with open(os.devnull, "w") as err:
        async with stdio_client(params, errlog=err) as (reader, writer):
            async with ClientSession(reader, writer) as client:
                await client.initialize()
                result = await client.call_tool("search", arguments)
                return dict(
                    isError=result.isError, structuredContent=result.structuredContent
                )


async def search(query, source="all", limit=5):
    query = query.strip()
    if not 1 <= len(query) <= 250 or re.search(r"sk-[\w-]{18,}", query):
        raise ValueError("Only public search terms are allowed")
    async with local_gateway() as rpc:
        try:
            status = await ensure_literature(rpc, provision=False)
            details = (
                (await rpc("mcp.show", dict(name=SERVER)))["item"]
                if status == "connected"
                else {}
            )
        except (ValueError, KeyError, RuntimeError) as exc:
            raise LiteratureUnavailable(
                "sdliterature 注册失败或同名配置冲突，请检查宿主 MCP 管理。"
            ) from exc
        if (
            status != "connected"
            or not matches(details)
            or details.get("transport") != "stdio"
            or details.get("enabled") is False
            or details.get("connection_state") != "connected"
        ):
            raise LiteratureUnavailable(
                "sdliterature 未连接。请在 WorkSwarm 的 MCP 管理中启用并连接，若缺失请在科研笔记设置中重试导入。"
            )
        arguments = dict(query=query, limit=limit, source=source)
        listed = (await rpc("mcp_app.list_tools", dict(server=SERVER))).get("tools", [])
        if "search_all" in {x.get("name") for x in listed}:
            reply = await rpc(
                "mcp_app.call_tool",
                dict(server=SERVER, tool="search", arguments=arguments),
            )
        elif {x.get("name") for x in listed} == {"search"} and "search_all" in {
            x.get("name") for x in details.get("tools", [])
        }:
            # beta1 can retain a previous stdio process until restart, even
            # after it successfully probes and applies the managed update.
            reply = await fresh_call(arguments)
        else:
            raise RuntimeError("Unexpected MCP tool list")
        data = reply.get("structuredContent") or {}
        if reply.get("isError") or not isinstance(data.get("records"), list):
            raise ValueError("No verifiable response")
        rows = []
        for r in data["records"][:limit]:
            url = str(r.get("url") or "")
            if not url.startswith(("https://", "http://")):
                continue
            rows.append(
                dict(
                    title=str(r["title"])[:240],
                    url=url[:400],
                    identifier=str(r["identifier"])[:160],
                    year=str(r.get("year") or "")[:6],
                    source=str(r.get("source") or source)[:30],
                    doi=str(r.get("doi") or "")[:180],
                    authors=[str(n)[:90] for n in (r.get("authors") or [])[:5]],
                    scope=r.get("contentScope", "metadata"),
                    abstract=str(r.get("abstract", ""))[:520],
                )
            )
        return dict(
            query=query,
            source=source,
            rows=rows,
            failed=(data.get("data") or {}).get("failed", []),
            at=data.get("retrievedAt"),
        )


def report():
    try:
        return json.loads(STAMP.read_text())
    except (OSError, ValueError):
        return {}


async def provision():
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    result = await import_resources()
    temp = STAMP.with_name(uuid.uuid4().hex + ".tmp")
    temp.write_text(json.dumps(result), encoding="utf-8")
    temp.replace(STAMP)
    return result


async def bootstrap():
    for delay in (0, 3, 10):
        await asyncio.sleep(delay)
        if STAMP.exists() and not report().get("failed"):
            return
        try:
            r = await provision()
            if not r["failed"]:
                return
        except Exception as e:
            logging.getLogger(__name__).warning(
                "SD resources incomplete (%s)", type(e).__name__
            )


def activate():
    if _tasks or (STAMP.exists() and not report().get("failed")):
        return
    task = asyncio.create_task(bootstrap())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
