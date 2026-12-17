"""Stage a frozen Python suite and verify test-gated SD search results."""
import json
import re
import tempfile
from pathlib import Path

from . import lab, programs
from .programs import ExperimentError


def settings(m):
    entry = m.get("entrypointPath", m.get("baseline"))
    cmd = m.get("testCmd")
    frozen = m.get("frozenGlobs")
    if (not isinstance(cmd, list) or len(cmd) != 1
            or not isinstance(frozen, list) or not 1 <= len(frozen) <= 10
            or cmd[0] not in frozen or m.get("baseline", entry) != entry
            or not all(isinstance(s, str) and re.fullmatch(r"[a-zA-Z_]\w*\.py", s)
                       for s in [entry, *frozen])
            or len({n.casefold() for n in [entry, *frozen]}) != len(frozen) + 1):
        raise ExperimentError("测试模式需指定 entrypointPath，并在 frozenGlobs 列出 testCmd 的单个 Python 脚本及全部测试文件。请用同目录文件名。")
    split = dict(rolloutGroups=4, gateGroups=4, testGroups=0, seed=0)
    part = m.get("caseSplit", {})
    if not isinstance(part, dict) or set(part) - set(split):
        raise ExperimentError("请检查 caseSplit 的组数和种子。")
    split.update(part)
    if (any(type(n) is not int or n < 0 or n > (2147483647 if k == "seed" else 32)
            for k, n in split.items()) or min(split["gateGroups"], split["rolloutGroups"]) < 1
            or split["gateGroups"] + split["rolloutGroups"] < 4):
        raise ExperimentError("探索和复评各需 1–32 组，合计至少 4 组。留出可选 0–32 组。")
    if m.get("metric", "tests") != "tests" or m.get("direction", "maximize") != "maximize":
        raise ExperimentError("测试模式按通过率最大化评分。")
    return dict(entrypointPath=entry, testCmd=cmd, frozenGlobs=frozen, caseSplit=split)


def criterion(d, script):
    g = d["testGate"]
    return dict(kind="test_gate", entrypoint=[g["entrypointPath"]], testCmd=g["testCmd"],
                frozen=g["frozenGlobs"], caseSplit=g["caseSplit"], suiteSha=lab.digest(script))


def stage(root, d, code, script):
    g = settings(d["testGate"])
    files = json.loads(script)
    names = [g["entrypointPath"], *g["frozenGlobs"]]
    expected = d["hashes"][1:1+len(names)]
    if d.get("baselineSource") or d.get("gateSeed") is not None:
        source = d.get("baselineSource") or {}
        if (programs.seed_code(d) != code or source.get("suiteSha") != lab.digest(script)
                or source.get("scorecard") != programs.card(d, script)["hash"]):
            raise ExperimentError("历史基线或测试套件与所选记录不一致。")
        expected[0] = source["sha"]
    if (list(files) != names[1:] or names != d["files"][:len(names)]
            or [lab.digest(x) for x in [code, *files.values()]] != expected):
        raise ExperimentError("测试套件摘要不符，请重新提交清单。")
    root.mkdir()
    for name, body in [(names[0], code), *files.items()]:
        (root / name).write_bytes(body.encode())


def measure(root, g, code, cap, stop=None):
    from .sciencediscovery_evolve import test_gate_domain as domain
    from .sciencediscovery_evolve.sandbox_run import RunStopped

    try:
        cases = domain._run_suite(code, root, g["entrypointPath"], g["frozenGlobs"], [],
                                  g["testCmd"], capability=cap, timeout=8, should_stop=stop)
    except RunStopped:
        raise InterruptedError from None
    except (OSError, domain.TestGateError):
        raise ExperimentError("测试未产生有效 JUnit 报告。请检查冻结文件、用例名、跳过项和 SCIENCE_AGENT_JUNIT_XML。") from None
    if not cases:
        raise ExperimentError("测试报告为空。")
    total = domain._group_count(g)
    groups = [[] for _ in range(total)]
    for name, passed in cases.items():
        groups[domain._group_of(name, g["caseSplit"]["seed"], total)].append(passed)
    if not all(groups):
        raise ExperimentError("存在空用例组，请补充测试或减少分组。")
    result = dict(ids=lab.digest(json.dumps(sorted(cases))), count=len(cases),
                  outcomes=lab.digest(json.dumps(cases, sort_keys=True)))
    for role, indices in domain._roles(g).items():
        if indices:
            values = [ok for i in indices for ok in groups[i]]
            result[role] = dict(passed=sum(values), count=len(values), rate=sum(values)/len(values))
    return result


def probe(d, data):
    from .sciencediscovery_evolve.engine import RunSpec
    from .sciencediscovery_evolve.probe import ProbeError, run_probe

    baseline, script = data[:2]
    card = programs.card(d, script)
    cap = programs.capability()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "suite"
        stage(root, d, baseline, script)
        a = measure(root, d["testGate"], baseline, cap)
        if a != measure(root, d["testGate"], baseline, cap):
            raise ExperimentError("重复执行的用例或结果不一致，请固定测试输入。")
        if a["gate"]["rate"] == 1:
            raise ExperimentError("基线已通过全部复评用例，请增加能区分候选的测试。")
        spec = RunSpec(search_id="probe", algorithm=d["algorithm"], expansions=d["rounds"],
                       scorecard=card, scorecard_hash=card["hash"], workspace_dir=str(root),
                       sandbox=cap, baseline_code=baseline, candidate_timeout_seconds=8)
        try:
            result = run_probe(spec)
        except ProbeError:
            raise ExperimentError("原版测试探针失败。请确保函数体置空后仍能完整运行并生成 JUnit。") from None
        if (result["flat"] or result["baseline"] != a["gate"]["rate"]
                or result["worsened"] is None or result["worsened"] >= result["baseline"]):
            raise ExperimentError("置空函数体后复评分未降低或基线不稳定，请加强测试。")
    return dict(value=result["baseline"], damaged=result["worsened"], cases=a, backend=cap.backend)


def verify(d, baseline, script, nodes, winner, stop):
    cap = programs.capability()
    ref = d["probe"]["cases"]
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "suite"
        stage(root, d, baseline, script)
        for i, node in nodes.items():
            if stop():
                raise InterruptedError
            cases = measure(root, d["testGate"], node["text"], cap, stop)
            score = node["score"]
            if (cases["ids"] != ref["ids"] or (not i and cases != ref)
                    or abs(score - cases["gate"]["rate"]) > 1e-9):
                raise ExperimentError(f"候选 #{i} 的用例集合或复评分无法复现，未发布。")
            node["cases"] = cases
            if i in (0, winner) and "test" in cases:
                node["test"] = cases["test"]["rate"]
    return [nodes[n]["cases"]["gate"]["rate"] for n in (0, winner)]
