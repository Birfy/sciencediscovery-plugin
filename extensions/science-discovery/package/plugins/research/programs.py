"""WorkSwarm project adapter for the packaged SD custom_script domain."""

import asyncio, json, math, re, tempfile, uuid
from pathlib import Path, PurePosixPath
from . import lab, structures


class ExperimentError(ValueError):
    pass


def path(name, suffix):
    if (
        not isinstance(name, str)
        or not re.fullmatch(r"[\w. /-]{1,160}", name)
        or any(t.startswith(".") or not t for t in name.split("/"))
        or PurePosixPath(name).suffix != suffix
    ):
        raise ExperimentError("仅支持项目内相对路径，请检查实验清单和 Python 文件名。")
    return name


async def read_file(ops, name, limit):
    try:
        f = await structures.read(ops, dict(file=name))
        text = f["content"]
        if (
            not isinstance(text, str)
            or not text.strip()
            or f.get("truncated")
            or len(text.encode()) > limit
        ):
            raise ValueError
        return text
    except Exception:
        raise ExperimentError(
            f"宿主无法完整读取 {name}，请检查项目路径、编码和大小（上限 {limit} 字节）。"
        ) from None


async def load(ops, name):
    src = await read_file(ops, path(name, ".json"), 8192)
    try:
        m = json.loads(src)
        if (
            not isinstance(m, dict)
            or set(m)
            - set(
                "objective baseline evaluator candidates metric direction range expansions mode".split()
            )
            or m.get("mode", "custom_script") != "custom_script"
        ):
            raise ValueError
        metric = m.get("metric", "quality")
        direction = m.get("direction", "maximize")
        choices = m.get("candidates", [])
        rounds = m.get("expansions", len(choices) or 3)
        lo, hi = m.get("range", [0, 1])
        task = m["objective"]
        if (
            not isinstance(task, str)
            or not 1 <= len(task.strip()) <= 900
            or not re.fullmatch("[a-zA-Z][a-zA-Z0-9_]{0,47}", metric)
            or direction not in ("minimize", "maximize")
            or type(rounds) != int
            or not 1 <= rounds <= 12
            or not isinstance(choices, list)
            or (choices and len(choices) != rounds)
            or not all(
                type(v) in (float, int) and math.isfinite(v) for v in (lo, hi, hi - lo)
            )
            or lo >= hi
        ):
            raise ValueError
        names = [path(n, ".py") for n in [m["baseline"], m["evaluator"], *choices]]
        if len(set(names)) != len(names):
            raise ValueError
    except (ValueError, TypeError, KeyError, OverflowError):
        raise ExperimentError(
            "清单无效。请提供 objective、baseline、evaluator，候选数应等于预算（1–12），指标范围必须递增。"
        ) from None
    data = [
        await read_file(
            ops, str(PurePosixPath(name).parent / f), 64000 if i == 1 else 12000
        )
        for i, f in enumerate(names)
    ]
    meta = dict(
        input=name,
        objective=task,
        rounds=rounds,
        metric=metric,
        direction=direction,
        bounds=[lo, hi],
        local=bool(choices),
        files=names,
        hashes=[lab.digest(x) for x in [src, *data]],
    )
    return meta, data


async def frozen(ops, d):
    meta, data = await load(ops, d["input"])
    if d["hashes"] != meta["hashes"]:
        raise ExperimentError("实验文件已变化，请重新发送实验清单并确认。")
    return data


def capability():
    from .sciencediscovery_evolve.vendor.puct.sandbox import detect_local_capability

    cap = detect_local_capability()
    if cap.backend not in ("bwrap", "seatbelt"):
        raise ExperimentError(
            "没有可用的隔离执行环境。Linux 请启用 bubblewrap，macOS 需 sandbox-exec。已阻止直接运行。"
        )
    return cap


def card(d, script):
    measure = dict(
        kind="custom_script",
        scriptCas="sha256:" + lab.digest(script),
        timeoutSeconds=8,
        split=dict(gateShards=4, rolloutShards=4, testShards=2, seed=0, shardRows=0),
    )
    c = dict(
        schemaVersion=1,
        aggregate="weighted_sum",
        constraints=[],
        solvedThreshold=1.0,
        criteria=[
            dict(
                weight=1.0,
                name=d["metric"],
                id=d["metric"],
                measure=measure,
                direction=d["direction"],
                normalize=dict(kind="clamp", lo=d["bounds"][0], hi=d["bounds"][1]),
            )
        ],
    )
    c["hash"] = "sha256:" + lab.digest(json.dumps(c, sort_keys=True))
    return c


def measure(d, code, script, slots, stop=None):
    from .sciencediscovery_evolve.script_domain import _run_evaluator, cases_for

    if stop and stop():
        raise InterruptedError
    response = _run_evaluator(
        code,
        script,
        cases_for(slots, 10, 0),
        capability=capability(),
        timeout=8,
        should_stop=stop,
    )
    result = (response.get("metrics") or {}).get(d["metric"])
    if (
        response.get("valid") is not True
        or type(result) not in (int, float)
        or not math.isfinite(result)
        or not d["bounds"][0] <= result <= d["bounds"][1]
    ):
        raise ExperimentError("未得到有效指标，请核对评估器、分片和指标范围。")
    return result


def probe(d, data):
    from .sciencediscovery_evolve.script_domain import ScriptError

    baseline, script = data[:2]
    gate = range(4, 8)
    a = measure(d, baseline, script, gate)
    if a != measure(d, baseline, script, gate):
        raise ExperimentError("两次基线结果不一致，请固定随机种子后重试。")
    try:
        measure(d, "raise RuntimeError('invalid candidate')", script, gate)
    except (ScriptError, ExperimentError):
        return dict(value=a, backend=capability().backend)
    raise ExperimentError("评估器仍接受损坏的候选，请在加载失败时返回 valid=false。")


def describe(d):
    metric = d["metric"] + (
        " 越低越好" if d["direction"] == "minimize" else " 越高越好"
    )
    if d["step"] == 1:
        return (
            ("节点 " + str(d["link"]["number"]) + " · " if d.get("link") else "")
            + metric
            + "。清单 "
            + d["input"]
            + "，文件 "
            + "、".join(d["files"])
            + "。请先核对代码。确认后在隔离环境运行基线和无效候选。"
        )
    if d["step"] == 2:
        return f"{d['probe']['backend']} · 两次基线复评 {metric}，实测 {d['probe']['value']:.6g}。无效候选已拒绝。探索、复评、测试各分配 4、4、2 个分片，具体划分由评估器实现。"
    return (
        f"{d['algorithm']} · 最多 {d['rounds']} 次扩展。"
        + (
            "使用项目候选，不调用额外模型。"
            if d["local"]
            else f"将任务、代码和评估反馈交给 {d['model']}，最多 {d['rounds']} 次额外生成请求。"
        )
        + "确认后在隔离环境运行。"
    )


def run(d, data, generate, publish, cancel):
    from .sciencediscovery_evolve.engine import RunSpec
    from . import engines
    from .sciencediscovery_evolve.candidates import CandidateStore

    baseline, script, *choices = data
    if bool(choices) != bool(d.get("local")):
        raise ExperimentError("候选来源和已确认的清单不一致。")
    rid = uuid.uuid4().hex
    scorecard = card(d, script)
    spec = RunSpec(
        search_id=rid,
        algorithm=d["algorithm"],
        expansions=d["rounds"],
        scorecard=scorecard,
        scorecard_hash=scorecard["hash"],
        statement=d["objective"],
        baseline_code=baseline,
        llm_url="local:writer",
        llm_token="writer",
        options={"mode": "serial", "probed_script": True},
        workers=1,
        sandbox=capability(),
        script=script,
        candidate_timeout_seconds=8,
    )
    count = 0

    def factory(spec, sink, stop):
        def mutate(prompt, *args, **kwargs):
            nonlocal count
            if cancel.is_set() or count >= d["rounds"]:
                raise InterruptedError
            count += 1
            if choices:
                return "```python\n" + choices[count - 1] + "\n```"
            reply = generate(
                prompt,
                "SD_PROGRAM 按任务和接口只输出一个 Python 代码块。不得改变评估器、访问外部资源或读写文件。",
            )
            if len(reply.encode()) > 12000:
                raise ExperimentError("候选过长。")
            return reply

        return mutate

    engine = engines.load(d["algorithm"])
    nodes = {}
    end = {}
    with tempfile.TemporaryDirectory(prefix="sd-run-") as tmp:
        store = CandidateStore(Path(tmp))

        def emit(e):
            k = e["type"]
            n = e.get("nodeIndex")
            if k == "search_finished":
                end.update(e)
            elif k in ("seeded", "expanded") and e.get("valid", True):
                code = baseline if k == "seeded" else store.get(rid, e["codeHash"])
                val = e.get("score", e.get("baselineScore"))
                if not code or val is None or not math.isfinite(val):
                    return
                nodes[n] = dict(
                    index=n,
                    parent=e.get("parentIndex"),
                    text=code,
                    sha=lab.digest(code),
                    score=val,
                    accepted=n == 0,
                    provider="baseline" if not n else "project" if choices else "model",
                    label=d["files"][0] if not n else f"候选 {n}",
                )
                publish(nodes[n])
            elif n in nodes and k == "evaluated":
                nodes[n].update(gate=e.get("gateScore"), rollout=e.get("rolloutScore"))
            elif n in nodes and k == "merged":
                nodes[n]["accepted"] = e.get("accepted", False)

        engine(store_root=Path(tmp), completion_factory=factory).run(
            spec, emit, cancel.is_set
        )
    chosen = end.get("bestNodeIndex")
    if cancel.is_set():
        raise InterruptedError
    if (
        end.get("status") != "succeeded"
        or chosen not in nodes
        or len({n["text"].strip() for n in nodes.values()}) < 2
    ):
        raise ExperimentError("没有可用的搜索结果，请检查候选接口、依赖和评估器。")
    for n in dict.fromkeys([0, chosen]):
        nodes[n]["test"] = measure(d, nodes[n]["text"], script, [8, 9], cancel.is_set)
    return dict(
        id=rid,
        method="puct" if d["algorithm"] == "puct" else "open",
        scorecard=scorecard["hash"],
        objective=d["objective"],
        model=d["model"],
        calls=0 if choices else count,
        provider="project" if choices else "model",
        winner=chosen,
        nodes=list(nodes.values()),
        stop=end.get("stopReason", ""),
        origin=0,
        metric=d["metric"],
        direction=d["direction"],
        test=[nodes[0]["test"], nodes[chosen]["test"]],
        files=dict(zip([d["input"], *d["files"]], d["hashes"])),
        link=d.get("link"),
        rubric=describe_metric(d),
    )


def describe_metric(d):
    return d["metric"] + " · " + d["direction"] + " · " + str(d["bounds"])
