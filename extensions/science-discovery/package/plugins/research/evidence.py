"""Portable, inert workspace evidence in the SD Research Package format."""

from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO
import json
import tarfile


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


def archive(state, token):
    title = state["branches"][0]["name"]
    sid = "session-" + token
    project = "project-" + token
    workspace, files = [], {}

    def add(name, data):
        data = data if isinstance(data, bytes) else data.encode()
        addr = sha256(data).hexdigest()
        path = "objects/" + addr
        files[path] = data
        workspace.append(
            dict(
                path="research/" + name,
                sizeBytes=len(data),
                objectPath=path,
                checksum=addr,
            )
        )

    add("tree.json", encode(dict(active=state["active"], branches=state["branches"])))
    history = []
    for v in state.get("versions", []):
        name = f"version-{v['id']:04d}.md"
        add(name, v["text"])
        history.append(dict({k: x for k, x in v.items() if k != "text"}, document=name))
    add("history.json", encode(history))
    session = dict(
        session=dict(id=sid, title=title, projectId=project),
        workspace=workspace,
        messages=[],
        workspaceProvenance=[],
        runs=[],
        trajectory=[],
        runEvents=[],
    )
    files["records.json"] = encode(dict(sessions=[session], artifacts=[]))
    omissions = [
        "不含会话原文、外部项目文件、运行环境和完整执行轨迹。截断的版本只包含保存的片段。"
    ]
    files["README.md"] = (
        "# ScienceDiscovery · WorkSwarm\n\nresearch/tree.json 保存研究树、证据与演化记录。"
        "history.json 保存版本来源与完整正文摘要。version-*.md 是留存正文。\n\n"
        + omissions[0]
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
            version="0.9.31",
            plugin="science.discovery.native",
            pluginVersion="0.9.31",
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
