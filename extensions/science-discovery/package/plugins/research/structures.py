"""Read only explicitly selected structure files unsupported by the generic text viewer."""

import os, stat, asyncio
from pathlib import Path, PurePosixPath

FORMATS = {
    ".pdb",
    ".ent",
    ".cif",
    ".mmcif",
    ".mcif",
    ".xyz",
    ".sdf",
    ".mol",
    ".mol2",
    ".pqr",
}


def supported(name):
    return bool(name) and PurePosixPath(name).suffix.lower() in FORMATS


def selected(root, name):
    if not supported(name):
        return None
    return selected_text(root, name, FORMATS)


def selected_text(root, name, formats):
    """Read an explicitly selected local file within its verified session root."""
    if PurePosixPath(name).suffix.lower() not in formats or not root or any(c in name for c in ("\\", ":", "\0")):
        return None
    path = PurePosixPath(name)
    if (
        path.is_absolute()
        or ".." in path.parts
        or path.as_posix() != name
        or not Path(root).is_absolute()
    ):
        return None
    base = Path(root).resolve(strict=True)
    file = base
    for part in path.parts:
        file = file / part
        if file.is_symlink():
            return None
    if not file.resolve(strict=True).is_relative_to(base):
        return None
    st = file.stat()
    if not stat.S_ISREG(st.st_mode) or st.st_size > 4_000_000 or st.st_nlink != 1:
        return None
    fd = os.open(
        file,
        os.O_RDONLY
        | getattr(os, "O_NOFOLLOW", 0)
        | getattr(os, "O_NONBLOCK", 0)
        | getattr(os, "O_BINARY", 0),
    )
    with os.fdopen(fd, "rb") as stream:
        if not os.path.samestat(st, os.fstat(fd)) or not file.resolve(
            strict=True
        ).is_relative_to(base):
            return None
        raw = stream.read(4_000_001)
    if len(raw) > 4_000_000 or b"\0" in raw:
        return None
    return dict(
        name=path.name,
        path=name,
        content=raw.decode("utf-8-sig"),
        mimeType="text/plain",
    )


async def read(ops, state):
    name = state.get("file")
    reply = await ops.session.read_file(path=name)
    if reply.get("status") != "unsupported" or not supported(name):
        return reply.get("file")
    # No extra access outside local project mode or to files not listed by the host.
    # Electron can retain the visible child rows while reporting an empty
    # expansion list. Ask for the selected path only, still requiring a host
    # listing before reading a format unsupported by the generic preview.
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts or path.as_posix() != name:
        return None
    parents = [str(d) for d in reversed(path.parents) if str(d) != "."]
    tree = await ops.session.files(expanded_paths=parents)

    def contains(nodes):
        return any(
            (i.get("kind") == "file" and i.get("path") == name)
            or contains(i.get("children") or [])
            for i in nodes
        )

    if not contains(tree.get("treeData", [])):
        return None
    root = await ops.session.root()
    if not root:
        if not name.startswith(("outputs/", "work/")):
            return None
        root = await task_root(ops)
        if not root:
            return None
    try:
        return await asyncio.to_thread(selected, root, name)
    except (OSError, ValueError, UnicodeError):
        return None


def registered_outputs(session_id, cwd):
    """Projectless tasks expose work/ as cwd and outputs/ as a sibling."""
    if not session_id:
        return None
    try:
        from jiuwenswarm.common.projectless_workspace import (
            get_registered_projectless_task_root,
        )

        root = get_registered_projectless_task_root(session_id)
        if not root:
            return None
        root = Path(root).resolve(strict=True)
        if root == root.parent:
            return None
        if cwd is None:
            # Reader events in a projectless task can lack the agent's cwd.
            # Require a second, exact session binding in that case. The caller
            # must also confirm the file through the host's session file API.
            marker = root / ".session_id"
            if marker.is_symlink() or not marker.is_file() or marker.stat().st_size > 512:
                return None
            if marker.read_text(encoding="utf-8").strip() != session_id:
                return None
        elif not cwd or Path(cwd).resolve(strict=True) not in (root, root / "work"):
            return None
        if (root / "work").is_symlink() or not (root / "work").is_dir():
            return None
        if (root / "outputs").is_symlink() or not (root / "outputs").is_dir():
            return None
        return root
    except (OSError, ValueError, ImportError, RuntimeError):
        return None


async def task_root(ops):
    if await ops.session.root():
        return None
    sid = getattr(getattr(ops, "session_context", None), "session_id", None)
    if not sid:
        return None
    return await asyncio.to_thread(registered_outputs, sid, await ops.session.cwd())
