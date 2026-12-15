"""SD viewer links for host-delivered outputs. Resolve only in this session."""

from pathlib import Path, PurePosixPath
import json, re, asyncio
from . import structures, lab

DOCS = {".csv", ".tsv", ".json", ".md", ".txt", ".py", ".tex", ".ipynb"}


def supported(name):
    return isinstance(name, str) and (
        structures.supported(name) or Path(name).suffix.lower() in DOCS
    )


def paths(call):
    try:
        args = (
            json.loads(call.arguments)
            if isinstance(call.arguments, str)
            else call.arguments
        )
        name = call.tool_name
        if name == "tool_call":
            name, args = args["name"], args["args"]
        if name == "send_file_to_user":
            raw = args.get("abs_file_path_list", [])
            if isinstance(raw, str) and raw.lstrip().startswith("["):
                raw = json.loads(raw)
            return raw[:10] if isinstance(raw, list) else [raw]
        if name in ("write_file", "edit_file"):
            return [args.get("file_path")]
    except (ValueError, TypeError, KeyError, AttributeError):
        pass
    return []


def relative(path, base):
    if (
        not base
        or not supported(path)
        or len(path) > 512
        or any(ord(x) < 32 for x in path)
    ):
        return
    p = Path(path)
    if p.is_absolute():
        try:
            p = p.relative_to(base)
        except ValueError:
            return
    if not p.parts or any(x.startswith(".") or ":" in x or "\\" in x for x in p.parts):
        return
    return p.as_posix()


async def workspace(ops):
    root = await ops.session.root() or await ops.session.cwd()
    if not root or not Path(root).is_absolute() or Path(root).parent == Path(root):
        return
    return str(Path(root))


def references(text):
    if not isinstance(text, str):
        return []
    return [
        x
        for x in re.findall(r"(?:`|\]\()([^`\n()]{1,400})(?:`|\))", text[:60000])
        if supported(x)
    ][:8]


async def remember(ops, s, req, candidates):
    # turn.complete may not have a bound cwd. Keep a file reference only;
    # all path resolution and access happen via the clicked WebUI session.
    entries = {}
    for raw in candidates:
        if not supported(raw) or len(raw) > 512 or any(ord(x) < 32 for x in raw):
            continue
        p = Path(raw)
        if ".." in p.parts or not p.name or p.name.startswith("."):
            continue
        if not p.is_absolute() and not relative(raw, "/"):
            continue
        path = str(p)
        if len(entries) < 6 and not any(
            Path(other).is_absolute() and str(other).endswith("/" + path)
            for other in entries.values()
        ):
            entries[lab.digest(req + "\n" + path)[:20]] = path
    if not entries:
        return []
    s["outputs"] = dict(list({**s.get("outputs", {}), req: entries}.items())[-32:])
    return list(entries.values())


async def read(ops, name):
    try:
        base = await workspace(ops)
        name = relative(name, base)
        if not name:
            return None
        expanded = [
            str(p) for p in reversed(PurePosixPath(name).parents) if str(p) != "."
        ]
        if structures.supported(name):
            # The user selected this output. Only open regular structure files
            # within the host's session root, including non-project work sessions.
            return await asyncio.to_thread(structures.selected, base, name)
        f = await structures.read(ops, dict(file=name, expanded=expanded))
        if (
            f
            and f.get("content")
            and not f.get("truncated")
            and len(f["content"].encode()) <= 500000
        ):
            return dict(
                name=Path(name).name,
                content=f["content"],
                mimeType=f.get("mimeType") or "",
            )
    except (OSError, ValueError, TypeError, RuntimeError, AttributeError, KeyError):
        pass
    return None
