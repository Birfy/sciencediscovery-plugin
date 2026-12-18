"""SD measurement domain for bounded, executable lossless codecs. No eval or shell."""

import bz2, zlib, lzma, json, hashlib, tempfile, threading
from itertools import product
from pathlib import Path
from . import lab

BASE = ("zlib", 6, "raw")


def corpus(data):
    """Split only the project bytes selected by the user. Never invent missing input."""
    if not isinstance(data, bytes) or not 1024 <= len(data) <= 500000:
        raise ValueError("size")
    return [data[len(data) * i // 8 : len(data) * (i + 1) // 8] for i in range(8)]


def valid(c):
    return (
        len(c) == 3
        and c[0] in ("zlib", "bz2", "lzma")
        and type(c[1]) == int
        and 1 <= c[1] <= (3 if c[0] == "lzma" else 9)
        and c[2] in ("raw", "delta", "even")
    )


def encode(data, c):
    if not valid(c):
        raise ValueError("codec")
    kind, l, t = c
    if t == "delta":
        data = data[:1] + bytes((b - a) % 256 for a, b in zip(data, data[1:]))
    if t == "even":
        data = data[::2] + data[1::2]
    if kind == "lzma":
        return lzma.compress(data, preset=l)
    return (bz2 if kind == "bz2" else zlib).compress(data, l)


def decode(data, c):
    from itertools import accumulate

    kind, l, t = c
    data = {"zlib": zlib, "bz2": bz2, "lzma": lzma}[kind].decompress(data)
    if t == "delta":
        data = bytes(x % 256 for x in accumulate(data))
    if t == "even":
        raw = bytearray(len(data))
        m = (len(data) + 1) // 2
        raw[::2], raw[1::2] = data[:m], data[m:]
        data = bytes(raw)
    return data


def source(c):
    if not valid(c):
        raise ValueError
    import inspect

    return (
        "import bz2, lzma, zlib\n\n"
        + "\n".join(inspect.getsource(f) for f in (valid, encode, decode))
        + f"\nCONFIG = {tuple(c)!r}\n\ndef compress(data):\n    return encode(data, CONFIG)\n\ndef decompress(data):\n    return decode(data, CONFIG)\n"
    )


def measure(c, blocks):
    total = packed = 0
    for b in blocks:
        out = encode(b, c)
        if decode(out, c) != b:
            raise ValueError("round trip failed")
        total += len(b)
        packed += len(out)
    return dict(
        raw=total, size=packed, score=total / (total + packed), count=len(blocks)
    )


def probe(blocks, c):
    x = measure(c, blocks[2:6])
    if x != measure(c, blocks[2:6]):
        raise ValueError("unstable")
    return dict(**x, sha=hashlib.sha256(b"".join(blocks)).hexdigest())


def label(c):
    return f"{c[0]} · {c[1]} · " + dict(raw="原样", delta="差分", even="奇偶分列")[c[2]]


def local_variant(parent, measurements):
    """Mutate the engine-selected parent using only already measured gate data.

    Try every codec, then cover pairs of codec and reversible transform.
    Prefer nearby pairs, breaking ties by observed bytes, then compression
    level. No candidate is scored speculatively and no holdout data enters.
    """
    parent = tuple(parent)
    seen = {tuple(row["config"]): row["gateBytes"] for row in measurements}
    if parent not in seen:
        raise ValueError("unmeasured parent")
    families, pairs = {}, {}
    for (name, _, mode), size in seen.items():
        families[name] = min(size, families.get(name, size))
        pairs[name, mode] = min(size, pairs.get((name, mode), size))

    def rank(candidate):
        name, level, mode = candidate
        pair = name, mode
        return (
            name in families,
            pair in pairs,
            name != parent[0],
            mode != parent[2],
            pairs.get(pair, families.get(name, 0)),
            -level,
            candidate,
        )

    space = product(("zlib", "bz2", "lzma"), range(1, 10), ("raw", "delta", "even"))
    return min((c for c in space if valid(c) and c not in seen), key=rank)


def search(plan, blocks, choose, progress, stop):
    from .sciencediscovery_evolve.engine import RunSpec
    from . import engines, programs
    from .sciencediscovery_evolve.vendor.puct.domain import Domain

    seed = tuple(plan["base"])
    if probe(blocks, seed) != plan["probe"]:
        raise ValueError("input changed")
    if (choose is None) != bool(plan.get("local")):
        raise programs.ExperimentError(
            "候选来源与授权不一致，请重新确认模型或本地模式。"
        )
    parents = {}
    known = {source(seed).strip(): seed}
    emitted = set()
    seedcode = source(seed).strip()
    lock = threading.Lock()
    total = 0
    invalid = []

    def evaluate(code, shards):
        if stop.is_set():
            return False, dict(score=float("-inf")), "stopped"
        if code.strip() not in known:
            return False, dict(score=float("-inf")), "Unknown codec"
        x = measure(known[code.strip()], [blocks[i] for i in shards])
        return (
            True,
            dict(
                score=x["score"],
                criteria={"bytes": x["score"]},
                rawCriteria={"bytes": x["size"]},
                size=x["size"],
            ),
            "",
        )

    def suggest(program):
        c = known[program.code.strip()]
        return json.dumps(
            dict(
                parent=c,
                goal=plan["objective"],
                previous=list(known.values()),
                measurements=[
                    dict(config=v, gateBytes=measure(v, blocks[2:6])["size"])
                    for v in known.values()
                ],
                gateBytes=measure(c, blocks[2:6])["size"],
            ),
            ensure_ascii=False,
        )

    domain = Domain(
        name="compression",
        entrypoint="compress",
        metric_key="score",
        metric_better="higher",
        initial_program=seedcode,
        initial_summary=label(seed),
        evaluate=evaluate,
        reward=lambda m: m["score"],
        prompt=suggest,
        task_prompt=lambda i: f"codec {i}",
        test_shards=(6, 7),
        data_summary={},
    )

    def factory(*args):
        def generate(prompt, *args, **kwargs):
            nonlocal total
            with lock:
                if stop.is_set():
                    raise InterruptedError
                if choose is None:
                    # OpenEvolve appends inspiration text after the domain JSON.
                    context, _ = json.JSONDecoder().raw_decode(prompt)
                    c = local_variant(context["parent"], context["measurements"])
                    parents[c] = tuple(context["parent"])
                else:
                    if total >= plan["rounds"] or invalid:
                        raise programs.ExperimentError("已达到模型调用预算。")
                    total += 1
                    try:
                        item = choose(prompt)
                        if not isinstance(item, (list, tuple)) or not valid(item):
                            raise ValueError
                        c = tuple(item)
                    except (ValueError, KeyError, TypeError):
                        invalid.append(f"第 {total} 次模型请求未返回有效压缩参数。")
                    if not invalid and c in known.values():
                        invalid.append(f"第 {total} 次模型请求重复了已评测参数。")
                    if invalid:
                        raise programs.ExperimentError(
                            invalid[0] + "已停止，未用预设候选补齐。"
                        )
                text = source(c).strip()
                known[text] = c
                return text

        return generate

    card = dict(
        schemaVersion=1,
        aggregate="weighted_sum",
        constraints=[],
        solvedThreshold=0.999,
        criteria=[
            dict(
                id="bytes",
                name="lossless",
                direction="maximize",
                weight=1.0,
                normalize=dict(kind="identity"),
                measure=dict(
                    kind="sd_codec",
                    split=dict(rolloutShards=2, gateShards=4, testShards=2),
                ),
            )
        ],
        dataset=plan["probe"]["sha"],
        baseline=seed,
    )
    card["hash"] = "sha256:" + lab.digest(json.dumps(card, sort_keys=True))
    rid = plan["id"]
    spec = RunSpec(
        search_id=rid,
        algorithm=plan["algorithm"],
        expansions=plan["rounds"],
        scorecard_hash=card["hash"],
        scorecard=card,
        statement=plan["objective"],
        baseline_code=seedcode,
        options={"mode": "serial"},
        workers=1,
    )
    events = []
    nodes = []
    with tempfile.TemporaryDirectory(prefix="sd-lossless-") as work:
        from .sciencediscovery_evolve.candidates import CandidateStore

        store = CandidateStore(Path(work))

        def event(e):
            events.append(e)
            if e["type"] in ("seeded", "expanded") and e.get("valid", True):
                i = e["nodeIndex"]
                code = seedcode if i == 0 else store.get(rid, e["codeHash"]).strip()
                c = known[code]
                x = measure(c, blocks[2:6])
                if i not in emitted:
                    emitted.add(i)
                    n = dict(
                        index=i,
                        parent=e.get("parentIndex"),
                        text=code,
                        config=list(c),
                        provider="baseline"
                        if not i
                        else "local"
                        if choose is None
                        else "model",
                        sha=lab.digest(code),
                        score=x["score"],
                        size=x["size"],
                        accepted=i == 0,
                    )
                    nodes.append(n)
                    progress(dict(n))
            if e["type"] == "merged":
                for n in nodes:
                    if e.get("nodeIndex") == n["index"]:
                        n["accepted"] = e.get("accepted", False)

        cls = engines.load(plan["algorithm"])
        engine = cls(store_root=Path(work), completion_factory=factory)
        engine.codec_domain = domain
        try:
            engine.run(spec, event, stop.is_set)
        finally:
            if invalid and not stop.is_set():
                raise programs.ExperimentError(
                    invalid[0] + "已停止，未用预设候选补齐。"
                )
    end = next((e for e in reversed(events) if e["type"] == "search_finished"), {})
    if stop.is_set():
        raise InterruptedError
    if end.get("status") != "succeeded" or not nodes:
        raise RuntimeError(str([e for e in events if e["type"] == "log"][-2:])[:400])
    if len(nodes) != plan["rounds"] + 1 or (
        choose is not None and total != plan["rounds"]
    ):
        raise programs.ExperimentError(
            "有效候选数与确认的扩展预算不符，本轮不生成成果。"
        )
    if choose is None:
        by_index = {n["index"]: tuple(n["config"]) for n in nodes}
        for n in nodes:
            if n["index"] and parents[by_index[n["index"]]] != by_index.get(n["parent"]):
                raise programs.ExperimentError("候选来源和搜索树的父节点不一致，未生成成果。")
    win = next(n for n in nodes if n["index"] == end["bestNodeIndex"])
    return dict(
        id=rid,
        method=plan["algorithm"],
        objective=plan["objective"],
        winner=win["index"],
        nodes=nodes,
        calls=total,
        fallback=0,
        provider="local" if choose is None else "model",
        scorecard=card["hash"],
        holdout=measure(win["config"], blocks[6:]),
        reference=measure(seed, blocks[6:]),
        probe=plan["probe"],
        rubric="逐字节无损还原，复评集压缩字节数最小。独立留出 2/8。",
        origin=0,
        model=plan.get("model", "本地参数搜索"),
        stop=end.get("stopReason", ""),
    )
