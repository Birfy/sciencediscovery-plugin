"""Portable, inert workspace evidence in the SD Research Package format."""

from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
import re
import tarfile


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


def _artifacts(versions, rows, sid, project, title):
    """Preserve SD version numbers, including gaps and repeated content."""
    groups, known = {}, {}
    for v, row in zip(versions, rows):
        if v.get("cut") or v["sha"] != row["checksum"]:
            continue  # Never present a fragment as the complete artifact.
        number = v["id"]
        job = v.get("judgment") or {}
        # Identical filenames from unrelated experiments are not revisions.
        key = (v["branch"], v["stage"], v.get("file"), job.get("scorecard"))
        if key not in groups:
            name = f"research/result-{number:04d}.md"
            groups[key] = dict(
                id=f"result-{number}", projectId=project, sessionId=sid,
                createdInSessionId=sid, createdInSessionTitle=title,
                createdAt=v["time"], origin="server_generated", kind="markdown",
                logicalName=name, name=name, title=v.get("file") or f"研究成果 v{number}",
                versions=[],
            )
        item = groups[key]
        item.update(currentVersion=number, updatedAt=v["time"])
        refs = list(v.get("inputs", []))
        if v.get("reviewed"):
            refs.append(v["reviewed"])
        inputs = [known[(x["id"], x["sha"])] for x in refs
                  if (x["id"], x["sha"]) in known]
        version = dict(
            id=f"version-{number}", artifactId=item["id"], version=number,
            sessionId=sid, projectId=project, createdAt=v["time"],
            sourcePath=row["path"], mediaType="text/markdown",
            objectPath=row["objectPath"],
            content=dict(hash=row["checksum"], size=row["size"]),
            inputArtifactVersionIds=list(dict.fromkeys(inputs)), executionRunIds=[],
        )
        if item["versions"]:
            version["baseVersionId"] = item["versions"][-1]["id"]
        item["versions"].append(version)
        known[number, v["sha"]] = version["id"]
    # Distinguish same-name results with different scorecards or branches
    # without changing their artifact IDs, ancestry or version numbers.
    items = list(groups.values())
    titles = [item["title"] for item in items]
    for item in items:
        if titles.count(item["title"]) > 1:
            item["title"] += f" · v{item['currentVersion']}"
    return items


def reproduction(state, v):
    """Return only verified session-generated code. Never read project paths."""
    from . import design
    from .sciencediscovery_evolve.shard_roles import cases_for

    job = v.get("judgment") or {}
    hashes = job.get("files") or {}
    digest = hashes.get("会话实验草案")
    if not digest or v.get("cut") or "test" not in job:
        return
    draft = (state.get("design") or {}).get("draft")
    if not draft or design.digest(draft) != digest:
        draft = state.get("export_drafts", {}).get(digest)
    if not draft or design.digest(draft) != digest:
        return
    winner = next((x for x in job["nodes"] if x["index"] == job["winner"]), None)
    if not winner or winner["sha"] != v["sha"]:
        return
    sources = {"baseline.py": draft["baseline"], "evaluate.py": draft["evaluator"],
               "candidate.py": v["text"]}
    actual = {name: sha256(body.encode()).hexdigest() for name, body in sources.items()}
    if actual != {**{k: hashes.get(k) for k in ("baseline.py", "evaluate.py")},
                  "candidate.py": v["sha"]}:
        return
    if job["metric"] != draft["metric"] or job["direction"] != draft["direction"]:
        return
    return sources, dict(
        version=v["id"], runId=job["id"], method=job["method"], metric=job["metric"],
        direction=job["direction"], test=job["test"], scorecard=job["scorecard"],
        shards=list(cases_for([8, 9], 10, 0)), sha256=actual, contract=draft["contract"],
    )


def project_action(v):
    """Offer an explicit action only for a complete, identified project result."""
    from . import programs

    job = v.get("judgment") or {}
    hashes = job.get("files") or {}
    name = job.get("sample")
    if (job.get("testGate") or v.get("cut") or v.get("file") != "candidate.py" or not job.get("test")
            or job.get("method") not in ("puct", "open")
            or not isinstance(name, str) or name not in hashes
            or not re.fullmatch("[0-9a-f]{32}", job.get("id", ""))
            or not isinstance(v.get("text"), str)):
        return None
    try:
        programs.path(name, ".json")
    except programs.ExperimentError:
        return None
    sha = sha256(v["text"].encode()).hexdigest()
    if v.get("sha") != sha or not any(
        n.get("index") == job.get("winner") and n.get("sha") == sha
        for n in job.get("nodes", [])
    ):
        return None
    # A source-only action must never authorize disclosure of CSV data.
    suffix = "data_" if job.get("dataset") else ""
    return f"export_project_{suffix}{v['id']}_{job['id']}"


async def project_reproduction(ops, v, action, experiments=()):
    """Read the selected run's hash-locked inputs after an explicit export."""
    from pathlib import PurePosixPath
    from . import programs
    from .sciencediscovery_evolve.shard_roles import cases_for

    if not action or action != project_action(v):
        raise programs.ExperimentError("所选成果已变化，请回到成果页重新选择。")
    job = v["judgment"]
    name, hashes = job["sample"], job["files"]

    async def verified(label, key, relative, limit):
        if key not in hashes:
            raise programs.ExperimentError(f"缺少{label}的原始摘要，无法核验。")
        content = await programs.read_file(ops, relative, limit)
        if sha256(content.encode()).hexdigest() != hashes[key]:
            raise programs.ExperimentError(f"{label}已变化。请恢复到实验时的版本后重试。")
        return content

    manifest = await verified("清单", name, name, 8192)
    m, names, _, _ = programs.parse_manifest(manifest)
    if (job["metric"] != m.get("metric", "quality")
            or job["direction"] != m.get("direction", "maximize")):
        raise programs.ExperimentError("评分指标或方向与已保存的实验不一致。")
    is_dataset = m.get("mode") == "dataset_metric"
    if is_dataset != bool(job.get("dataset")):
        raise programs.ExperimentError("清单类型与所选成果不一致。请重新选择成果。")
    parent = PurePosixPath(name).parent
    sources = {"candidate.py": v["text"]}
    sources["baseline.py"] = await verified("基线", names[0], str(parent / names[0]), 12000)
    meta = dict(
        version=v["id"], runId=job["id"], method=job["method"], metric=job["metric"],
        direction=job["direction"], test=job["test"], scorecard=job["scorecard"],
        contract=m["objective"], manifestSha256=hashes[name],
        runtimeVersion=job.get("runtimeVersion"), workers=job.get("workers", 1),
    )
    if is_dataset:
        from . import datasets
        csv = await verified("数据集", names[1], str(parent / names[1]), 1_000_000)
        info = datasets.settings(m)
        _, rows, _, split = datasets.table(csv, info)
        info["rows"] = len(rows)
        if (info != job["dataset"] or programs.card(dict(job, bounds=[0, 1]), csv)["hash"]
                != job["scorecard"]):
            raise programs.ExperimentError("分片或评分配置与所选实验不一致，已停止导出。")
        if job.get("baselineSource"):
            # Never substitute the manifest's base.py for a fork's actual seed.
            source = job["baselineSource"]
            seed = next((n.get("text") for j in experiments if j.get("id") == job["id"]
                         and j.get("version") == v["id"] for n in j.get("nodes", [])
                         if n.get("index") == 0), None)
            if (not seed or sha256(seed.encode()).hexdigest() != source.get("sha")
                    or source.get("datasetSha") != hashes[names[1]]
                    or source.get("scorecard") != job["scorecard"]
                    or not any(n.get("index") == 0 and n.get("sha") == source["sha"]
                               for n in job["nodes"])):
                raise programs.ExperimentError("原基线代码已不可用或摘要不一致，已停止导出。")
            sources["baseline.py"] = seed
            meta["baselineSource"] = source
        sources["dataset.csv"] = csv
        sources["split.json"] = encode(split).decode()
        meta.update(mode="dataset_metric", dataset=info, winner=job["winner"])
        # A two-code comparison is only meaningful for a distinct selected candidate.
        if sources["baseline.py"].strip() != v["text"].strip():
            replay = dict(mode="dataset_metric", objective=m["objective"], metric=m["metric"],
                          direction=m["direction"], baseline="baseline.py", datasetPath="dataset.csv",
                          targetColumn=info["targetColumn"], split=info["split"],
                          candidates=["candidate.py"], expansions=1, workers=1)
            programs.parse_manifest(json.dumps(replay))
            sources["replay.json"] = encode(replay).decode()
    else:
        sources["evaluate.py"] = await verified("评估器", names[1], str(parent / names[1]), 64000)
        meta["shards"] = list(cases_for([8, 9], 10, 0))
    meta["sha256"] = {k: sha256(value.encode()).hexdigest() for k, value in sources.items()}
    return sources, meta


def reference_lists(history):
    """Keep search hits separate from references deliberately saved as evidence."""
    for version in history:
        snapshot = version.get("literature") or {}
        for role, records in (("retrieved", snapshot.get("rows", [])),
                              ("selected", version.get("citations", []))):
            if not records:
                continue
            prefix = f"v{version['id']:04d}-{role}"
            items = []
            for i, paper in enumerate(records, 1):
                item = dict(id=f"{prefix}-{i}", type="document", title=paper["title"])
                if paper.get("url"):
                    item["URL"] = paper["url"]
                doi = paper.get("doi") or paper.get("identifier") or ""
                if re.fullmatch(r"10\.\d{4,9}/[^\s?#]+", doi):
                    item["DOI"] = doi
                year = str(paper.get("year", ""))
                if re.fullmatch("[1-9][0-9]{3}", year):
                    item["issued"] = {"date-parts": [[int(year)]]}
                authors = [{"literal": x} for x in paper.get("authors", []) if x]
                if authors:
                    item["author"] = authors
                items.append(item)
            yield "references/" + prefix + ".csl.json", items


def archive(state, token, *, reproduce=None):
    title = state["branches"][0]["name"]
    sid = "session-" + token
    project = "project-" + token
    workspace, files = [], {}

    def add(name, data):
        data = data if isinstance(data, bytes) else data.encode()
        addr = sha256(data).hexdigest()
        path = "objects/" + addr
        files[path] = data
        # Desktop compares these records verbatim when forking a read-only
        # import. Only inventory entries use objects/<digest> and sizeBytes.
        workspace.append(
            dict(
                path="research/" + name,
                size=len(data),
                objectPath=addr,
                checksum=addr,
            )
        )

    add("tree.json", encode(dict(active=state["active"], branches=state["branches"])))
    history = []
    for v in state.get("versions", []):
        name = f"version-{v['id']:04d}.md"
        add(name, v["text"])
        history.append(dict({k: x for k, x in v.items() if k != "text"}, document=name))
    artifacts = _artifacts(state.get("versions", []), workspace[1:], sid, project, title)
    add("history.json", encode(history))
    for filename, items in reference_lists(history):
        add(filename, encode(items))
    instructions = ""
    if reproduce:
        sources, metadata = reproduce
        for filename, code in sources.items():
            add("experiment/" + filename, code)
        add("experiment/run.json", encode(metadata))
        instructions = (
            f"\n\n## v{metadata['version']} 复算材料\n\n"
            "research/experiment 下的代码可能来自项目文件或模型。请先审阅，仅在隔离环境运行。"
            "使用相同 Python 环境，分别将 baseline.py 和 candidate.py 作为 candidate.py，"
            "与 evaluate.py 放入不同的干净目录。将 SCIENCE_AGENT_SHARDS 设为 run.json "
            "中 shards 的逗号分隔值，SCIENCE_AGENT_RESULT 设为各自的结果文件路径。"
            "分别运行 python evaluate.py。检查 valid 为 true，并将 metrics 对应指标"
            "与 test 中的基线和候选值比较。未打包执行环境或所有中间候选。"
        )
        if metadata.get("mode") == "dataset_metric":
            instructions = (
                f"\n\n## v{metadata['version']} 数据集复算材料\n\n"
                "research/experiment 下含完整 CSV 及可能由模型生成的代码。请先审阅，仅在隔离环境运行。"
                "按 split.json 的零起始数据行号划分 dataset.csv（跳过表头与空行）。训练表保留目标列，"
                "逐片从测试表移除 run.json 中 dataset.targetColumn 指定的列，调用两份代码的 "
                "train_and_predict(train_path, test_path)。逐片计算 metric，再按角色取算术平均。"
                "用 test 分片均值核对 run.json 的 test 数组，顺序为基线和优选。"
                + ("也可将这些文件放入同一工作区目录，在 Evolve 提交 replay.json，按原算法确认一次项目候选对照。"
                   if "replay.json" in sources else "本次保留了基线，没有不同的优选代码。")
                + "不含其他候选及模型生成过程。"
            )
    session = dict(
        session=dict(id=sid, title=title, projectId=project),
        workspace=workspace,
        messages=[],
        workspaceProvenance=[],
        runs=[],
        runEvents=[],
    )
    files["records.json"] = encode(dict(sessions=[session], artifacts=artifacts))
    omissions = [
        "不含会话原文、外部项目文件、运行环境和完整执行轨迹。截断的版本只包含保存的片段。"
    ]
    if reproduce and "manifestSha256" in reproduce[1]:
        omissions[0] = ("附有所选成果的项目基线、评估器和优选代码。未附加其他项目文件、"
                        "会话原文、运行环境或完整执行轨迹。截断的版本只包含保存的片段。")
    if reproduce and reproduce[1].get("mode") == "dataset_metric":
        omissions[0] = ("附有所选成果的完整数据集、分片、基线与优选代码。未附加其他项目文件、"
                        "会话原文、运行环境或完整执行轨迹。截断的版本只包含保存的片段。")
    files["README.md"] = (
        "# ScienceDiscovery · WorkSwarm\n\nresearch/tree.json 保存研究树、证据与演化记录。"
        "history.json 保存版本来源与完整正文摘要。version-*.md 是留存正文。\n\n"
        "如有文献，research/references/ 按版本分开保存 CSL JSON。retrieved 是检索命中，"
        "selected 是手动收录。作者可能不全，引用前请核对原文。\n\n"
        + omissions[0] + instructions
    ).encode()
    kinds = {"records.json": "records", "README.md": "readme"}
    inventory = [
        dict(
            path=p,
            sizeBytes=len(b),
            checksum=sha256(b).hexdigest(),
            kind=kinds.get(p, "object"),
        )
        for p, b in files.items()
    ]
    manifest = dict(
        format="sciencediscovery-research-package",
        schemaVersion=1,
        packageKind="evidence",
        createdAt=datetime.now(timezone.utc).isoformat(timespec="seconds"),
        producer=dict(
            product="ScienceDiscovery",
            version="0.9.117",
            plugin="science.discovery.native",
            pluginVersion="0.9.117",
        ),
        source=dict(projectId=project, sessionIds=[sid], title=title),
        inventory=inventory,
        omissions=omissions,
    )
    buf = BytesIO()
    with tarfile.open(
        fileobj=buf, mode="w:gz", format=tarfile.USTAR_FORMAT, compresslevel=5
    ) as tar:
        for path, data in {"manifest.json": encode(manifest), **files}.items():
            entry = tarfile.TarInfo(path)
            entry.size = len(data)
            tar.addfile(entry, BytesIO(data))
    return buf.getvalue()
