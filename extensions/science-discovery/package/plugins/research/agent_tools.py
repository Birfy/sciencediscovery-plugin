"""Public DeepAgent tools. Only the current tool event can supply the session."""

import asyncio, json, re, logging
from contextvars import ContextVar
from . import assist, conversation, experiment, ideas, programs, setup_sd
from openjiuwen.core.events.builtins.event_types.tool_register import ToolRegisterSpec
from openjiuwen.core.foundation.tool import ToolCard

BOUND = ContextVar("sd_agent_tool_scope", default=None)


def string(size=160):
    return {"type": "string", "maxLength": size}


SOURCES = (
    "all",
    "crossref",
    "arxiv",
    "pubmed",
    "europepmc",
    "openalex",
    "doi",
    "arxivid",
)
SPECS = {
    "search_literature": (
        "Search public scholarly literature via WorkSwarm sdliterature MCP. 文献检索首选。Use public keywords only, or an exact DOI/arXiv ID. Returns verified identifiers, URLs, metadata and available abstracts, not full text. No paid search.",
        {
            "query": string(250),
            "source": {"type": "string", "enum": list(SOURCES)},
            "limit": {"type": "integer", "minimum": 1, "maximum": 10},
        },
        ["query"],
    ),
    "get_evolve_budget": (
        "Read actual SD expansion and model-call limits for this session before creating an experiment.",
        {},
        [],
    ),
    "create_evolve_run": (
        "Create a real Evolve run in this session. Supply statement for lossless byte compression or text improvement, or manifestPath for an existing workspace experiment JSON. Use local=true only if the user explicitly requests offline parameter search. Otherwise use the session model. Return the runId and actual status. Approval takes place in chat, do not poll.",
        {
            "statement": string(1800),
            "algorithm": {"type": "string", "enum": ["puct", "openevolve"]},
            "expansions": {"type": "integer", "minimum": 1, "maximum": 12},
            "manifestPath": string(260),
            "startingPointText": string(1800),
            "rubric": string(480),
            "local": {"type": "boolean"},
        },
        [],
    ),
    "get_evolve_run": (
        "Read an actual Evolve run in this session, including progress, result and version. Omit runId for latest.",
        {"runId": string()},
        [],
    ),
    "stop_evolve_run": (
        "Cancel the specified active experiment only at the user's request. Pass its exact runId.",
        {"runId": string()},
        ["runId"],
    ),
    "create_idea_research": (
        "Create a real Idea Tree study. Provide the objective and prepared public evidence with sources. Use an empty materials string if retrieval is skipped. Report status and researchId, do not poll.",
        {"objective": string(2000), "materials": string(10000)},
        ["objective", "materials"],
    ),
    "get_idea_research": (
        "Read this session's Idea Tree status, progress and findings. Omit researchId for latest.",
        {"researchId": string()},
        [],
    ),
}
NAMES = frozenset(SPECS)


def implementation(name):
    async def execute(**kw):
        scope = BOUND.get()
        if not scope or name not in scope[2]:
            return '{"error":"inactive_tool_context"}'
        host, ops, _, lock = scope
        async with lock:
            try:
                result = await invoke(host, ops, name, kw)
            except programs.ExperimentError as e:
                result = {"error": str(e)}
            except Exception as e:
                logging.getLogger(__name__).warning(
                    "SD tool %s failed: %s", name, type(e).__name__
                )
                result = {
                    "error": "操作未完成，请检查会话模型、实验参数和最新状态。",
                    "type": type(e).__name__,
                }
        return json.dumps(result, ensure_ascii=False, allow_nan=False)

    execute.__name__ = name
    return execute


async def register(ops):
    for name, (desc, props, required) in SPECS.items():
        try:
            await ops.tool.register(
                ToolRegisterSpec(
                    source=implementation(name),
                    card=ToolCard(
                        id=name,
                        name=name,
                        description=desc,
                        input_params={
                            "type": "object",
                            "properties": props,
                            "required": required,
                            "additionalProperties": False,
                        },
                    ),
                )
            )
        except Exception as exc:
            # Agents can be reused across multiple turns. Existing tools stay bound
            # to event-local context only and never retain the registering session.
            logging.getLogger(__name__).debug(
                "SD register %s: %s", name, type(exc).__name__
            )


def summary(d):
    if not d:
        return {"status": "not_found"}
    return dict(
        runId=d["id"],
        statement=d["objective"],
        status=d["status"],
        step=d["step"],
        algorithm=d["algorithm"],
        expansions=d["rounds"],
        evaluated=max(0, len(d.get("progress", [])) - 1)
        if not d.get("job")
        else max(0, len(d["job"]["nodes"]) - 1),
        result=d.get("result"),
        model=d.get("model"),
        modelCalls=(d.get("job") or {}).get("calls"),
        provider=(d.get("job") or {}).get("provider"),
        scorecard=(d.get("job") or {}).get("scorecard"),
        error=d.get("error"),
        version=d.get("version"),
        requiresConfirmation=d.get("status") == "design",
        local=d.get("local", False),
    )


def study(s, requested=None):
    rows = [
        (i, b["research"]) for i, b in enumerate(s["branches"]) if b.get("research")
    ]
    if requested:
        rows = [x for x in rows if x[1]["id"] == requested]
    if not rows:
        return dict(status="not_found")
    ix, r = max(rows, key=lambda x: x[1]["updatedAt"])
    findings = [
        dict(id=n["id"], hypothesis=n.get("hypothesis", "")[:500], score=n["score"])
        for n in r["nodes"]
        if n.get("score") is not None
    ]
    live = s.get("idea_live") if ix == s["active"] else None
    status = (
        "running"
        if live
        else "awaiting_confirmation"
        if not r["round"] and r["status"] == "paused" and not r["batch"]
        else r["status"]
    )
    return dict(
        researchId=r["id"],
        status=status,
        objective=r["objective"],
        round=r["round"],
        progress=live,
        phase=r.get("phase"),
        nodes=len(r["nodes"]),
        findings=findings[:10],
        version=r.get("version"),
        reason=r.get("reason"),
    )


def authorized(q, tree=False):
    if re.search(r"暂不|不要|先别|不执行|不启动|别跑|勿执行|do not|don't", q, re.I):
        return False
    return bool(
        re.search(
            r"(?:直接|立即|现在|自动)(?:开始|启动|执行|运行|跑)|--no-confirm|run now|start now|启动研究树|开始研究树",
            q,
            re.I,
        )
    )


async def literature(ops, turn, state, args):
    from .extension import STATE, unpack

    query = args.get("query")
    source = args.get("source", "all")
    limit = args.get("limit", 5)
    if (
        not isinstance(query, str)
        or not 1 <= len(query.strip()) <= 250
        or re.search(
            r"sk-[\w-]{18,}|[\r\n\x00]|-----BEGIN |(?:api[_-]?key|token|password)\s*[:=]|(?:/Users/|/home/|[A-Za-z]:\\)",
            query,
            re.I,
        )
        or source not in SOURCES
        or type(limit) is not int
        or not 1 <= limit <= 10
    ):
        return dict(error="仅传入公开检索词或文献标识（1–250 字符），每次取 1–10 条。")
    if turn.get("literature_calls", 0) >= 5:
        return dict(error="本轮已完成五次文献检索请求，请汇总已有证据并列出缺口。")
    turn["literature_calls"] = turn.get("literature_calls", 0) + 1
    ix = state["active"]
    try:
        papers = await asyncio.wait_for(
            setup_sd.search(query.strip(), source, limit), timeout=23
        )
    except setup_sd.LiteratureUnavailable as exc:
        return dict(error=str(exc), service="sdliterature")
    except (TimeoutError, ConnectionError, OSError):
        return dict(
            error="文献服务超时或网关不可达。可缩小检索范围或稍后重试。", source=source
        )
    except (ValueError, RuntimeError, KeyError):
        return dict(
            error="文献来源未返回可核实的题录。可改用其他来源或核对文献标识。",
            source=source,
        )
    # Do not let a slow result overwrite another branch or lose the tool reply
    # if a concurrent panel action advances the state version.
    saved = False
    try:
        snap = await ops.state.get(STATE)
        latest = unpack(snap)
        if (
            latest["active"] == ix
            and latest["branches"][ix]["name"] == state["branches"][ix]["name"]
            and papers["rows"]
        ):
            latest["branches"][ix]["papers"] = papers
            await ops.state.set(STATE, latest, expected_version=snap.version)
            saved = True
    except Exception as exc:
        logging.getLogger(__name__).warning(
            "SD paper snapshot not saved: %s", type(exc).__name__
        )
    return dict(
        **papers,
        service="sdliterature.search",
        saved=saved,
        evidence="题录和可用摘要，非全文。只引用返回的标识与链接。",
    )


async def invoke(host, ops, name, args):
    args = {k: v for k, v in args.items() if v is not None}
    from .extension import STATE, unpack

    sid = host.sid(ops)
    turn = host.inflight.get(sid)
    if not turn or turn.get("exited"):
        return dict(error="没有活动的 SD 用户会话")
    snap = await ops.state.get(STATE)
    s = unpack(snap)
    d = s.get("design")
    if name == "search_literature":
        return await literature(ops, turn, s, args)
    if name == "get_evolve_budget":
        return dict(
            algorithms=["puct", "openevolve"],
            maxExpansions=dict(codec=12, text=3, program=12),
            maxModelCalls=dict(
                local=0,
                text=40,
                codec="one per expansion",
                program="at most one per expansion",
                ideaTreePerRound=48,
            ),
            timeoutSeconds=240,
            active=summary(d),
            note="Local ceilings only. Provider balance is unknown.",
        )
    if name == "get_evolve_run":
        rid = args.get("runId")
        if rid and (not d or d["id"] != rid):
            return s.get("sd_history", {}).get(rid, dict(status="not_found"))
        return summary(d)
    if name == "get_idea_research":
        return study(s, args.get("researchId"))
    q = turn.get("user_query", "")
    if not q or not turn.get("request_id") or turn.get("native_search"):
        return dict(error="只能由当前主对话发起")
    req = turn["request_id"]
    if name == "stop_evolve_run":
        if not re.search(
            r"停止|终止|取消|停掉|停下|中止|\b(stop|cancel|abort)\b", q, re.I
        ):
            return dict(error="请用户明确要求停止实验")
        if not d or args.get("runId") != d["id"]:
            return dict(status="not_found")
        if d["status"] not in ("running", "design", "unsupported"):
            return summary(d)
        d.update(status="cancelled", request=req)
        d.pop("launch", None)
        await ops.state.set(STATE, s, expected_version=snap.version)
        if d["id"] in host.searches:
            host.searches[d["id"]][0].set()
        turn["agent_action"] = "evolve"
        return summary(d)
    if turn.get("agent_action") or sid in host.jobs or (d and d["status"] == "running"):
        return dict(error="本轮已提交，或已有任务在运行，请查询已有进度。")
    if name == "create_evolve_run":
        path = args.get("manifestPath", "").strip()
        statement = args.get("statement", "").strip()
        alg = args.get("algorithm", "puct")
        if not (path or statement) or alg not in ("puct", "openevolve"):
            return dict(error="需要 statement 或项目内 manifestPath，以及受支持的算法")
        if d and d["status"] == "design" and d.get("objective"):
            if (
                d.get("input") != path
                and d["objective"] != statement
                and not turn.get("design")
            ):
                return dict(error="已有待确认实验，请先停止或完成。", runId=d["id"])
            if d["step"] > 1 or d["kind"] == "program":
                return summary(d)
            statement = d["objective"]
        if d and d["status"] in ("done", "cancelled", "failed"):
            s["sd_history"] = dict(
                list({**s.get("sd_history", {}), d["id"]: summary(d)}.items())[-12:]
            )
        if path:
            meta, _ = await programs.load(ops, path)
            d = experiment.create(s, path, dict(algorithm=alg))
            d.update(meta, kind="program", auto=False, status="design")
        else:
            if not d or d["status"] != "design" or not d["objective"]:
                d = experiment.create(s, statement, dict(algorithm=alg))
            if d["kind"] == "unknown":
                return dict(
                    error="通用程序实验需要项目 JSON 清单 manifestPath。支持无损字节压缩和文本改进。"
                )
            if d.get("invalid_budget"):
                return dict(error="请用户指定 1–12 次扩展。")
            rounds = (
                d["rounds"]
                if d.get("explicit_rounds")
                else args.get("expansions", d["rounds"])
            )
            if type(rounds) != int or not 1 <= rounds <= (
                12 if d["kind"] == "codec" else 3
            ):
                return dict(error="扩展预算超限，请查询 get_evolve_budget")
            d.update(algorithm=alg, rounds=rounds)
            if d["kind"] == "codec":
                requested_local = args.get("local", d.get("local", False)) is True
                d["local"] = (
                    requested_local
                    and bool(
                        re.search(
                            r"(本地搜索|本地压缩|离线搜索|离线压缩|不调用模型|offline search)",
                            q,
                            re.I,
                        )
                    )
                    and not re.search(
                        r"(不要|不用|禁用|禁止|别用|不要用)(本地|离线)", q
                    )
                )
            elif args.get("startingPointText"):
                d["seed"] = args["startingPointText"]
            if args.get("rubric") and d["kind"] == "text":
                d["rubric"] = args["rubric"]
            if authorized(q) and (d.get("local") or "--no-confirm" in q):
                for _ in range(3):
                    await experiment.forward(d, ops)
                    if d.get("error") or d["status"] != "design":
                        break
        d["request"] = req
        d.pop("launch", None)
        await ops.state.set(STATE, s, expected_version=snap.version)
        turn["agent_action"] = "evolve"
        result = summary(d)
        if d["status"] == "running":
            result.update(
                status="queued",
                note="搜索会在本轮回复完成后执行，请结束本轮，不要轮询。",
            )
        return result
    if name == "create_idea_research":
        obj = args["objective"].strip()
        if not obj:
            return dict(error="缺少研究问题")
        conversation.begin(s, obj)
        b = conversation.current(s)
        if b.get("research"):
            return study(s, b["research"]["id"])
        plan = ideas.plan(s)
        if not plan:
            return dict(error="当前分支无法启动研究，请检查节点及研究强度。")
        r = ideas.start(plan, await assist.session_model(ops))
        if args.get("materials"):
            r["materials"] = json.dumps(
                dict(context=json.loads(r["materials"]), evidence=args["materials"]),
                ensure_ascii=False,
            )
        b["research"] = r
        s.update(
            chat_request=req,
            chat_ix=s["active"],
            chat_mode="tree",
            chat_label="研究树 · " + b["name"],
        )
        await ops.state.set(STATE, s, expected_version=snap.version)
        run = authorized(q, True) or turn.get("job_kind") == "once"
        turn["agent_action"] = "tree_run" if run else "tree"
        answer = study(s, r["id"])
        if run:
            answer["status"] = "queued"
        return answer
    return dict(error="unknown tool")
