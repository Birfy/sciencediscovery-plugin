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


def _structure(base, cwd, raw):
    """Use only the host root and approved relative paths. Never follow links inside it."""
    root = Path(base).resolve(strict=True)
    if root.parent == root or not root.is_dir():
        return None, "当前会话没有可用工作目录。"
    original = Path(raw)
    if ".." in original.parts or not original.name:
        return None, "文件路径超出当前会话。"
    name = relative(raw, base)
    if original.is_absolute() and not name:
        # macOS can expose /var and /private/var for the same workspace.
        name = relative(raw, str(root))
        if not name:
            for parent in original.parents:
                if parent == parent.parent:
                    break
                if parent.resolve(strict=False) == root:
                    name = relative(raw, str(parent))
                    break
    if not name:
        return None, "文件不在当前会话的工作区内。请将其保存到项目中或选择本地文件。"
    options = []
    if not original.is_absolute() and cwd and Path(cwd).is_absolute():
        for prefix in (Path(base), root):
            try:
                sub = Path(cwd).relative_to(prefix)
            except ValueError:
                continue
            nested = relative((sub / name).as_posix(), str(root))
            if nested and nested != name:
                options.append(nested)
            break
    options.append(name)
    if not original.is_absolute() and len(original.parts) == 1:
        options.extend(["outputs/" + name, "output/" + name])
    matches = []
    for item in dict.fromkeys(options):
        try:
            file = structures.selected(root, item)
        except FileNotFoundError:
            continue
        except UnicodeError:
            return None, "文件不是 UTF-8 结构文本，请先解压或转换编码。"
        if not file:
            return (
                None,
                "无法读取该结构。请选择 500 KB 以内的普通文本文件，不支持链接或二进制文件。",
            )
        if not file["content"].strip():
            return None, "结构文件为空，请检查生成或下载是否完成。"
        if item == name and not matches:
            return file, None
        matches.append(file)
    if len(matches) == 1:
        return matches[0], None
    if matches:
        return None, "工作区有同名文件，请在会话发送「预览文件：目录/文件名」。"
    return None, "当前工作区找不到该文件。请核对生成位置，或选择已下载的本地文件。"


async def resolve(ops, name):
    try:
        base = await workspace(ops)
        if not base:
            return None, "未绑定工作区。请回到生成文件的会话或打开本地文件。"
        if structures.supported(name):
            try:
                cwd = await ops.session.cwd()
            except (RuntimeError, ValueError, AttributeError):
                cwd = None
            task = await structures.task_root(ops)
            if task:
                short = relative(name, str(task))
                if short and short.startswith(("outputs/", "work/")):
                    return await asyncio.to_thread(_structure, task, None, short)
                if short and "/" not in short:
                    # Do not silently choose another file if both directories contain this name.
                    options = []
                    for sub in ("outputs", "work"):
                        item, reason = await asyncio.to_thread(
                            _structure, task, None, sub + "/" + short
                        )
                        if item:
                            options.append(item)
                    if len(options) > 1:
                        return (
                            None,
                            "工作目录和产物目录有同名文件，请指定 outputs/ 或 work/ 下的路径。",
                        )
                    if options:
                        return options[0], None
            return await asyncio.to_thread(_structure, base, cwd, name)
        name = relative(name, base)
        if name:
            expanded = [
                str(p) for p in reversed(PurePosixPath(name).parents) if str(p) != "."
            ]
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
                ), None
    except PermissionError:
        return None, "宿主没有读取该文件的权限，请检查项目授权。"
    except (OSError, ValueError, TypeError, RuntimeError, AttributeError, KeyError):
        pass
    return None, "工作区无法读取该文件，请核对文件路径和访问权限。"


async def read(ops, name):
    return (await resolve(ops, name))[0]
