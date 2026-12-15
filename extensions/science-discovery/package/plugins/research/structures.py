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
    if not supported(name) or not root or any(c in name for c in ("\\", ":", "\0")):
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
    if not stat.S_ISREG(st.st_mode) or st.st_size > 500000 or st.st_nlink != 1:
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
        raw = stream.read(500001)
    if len(raw) > 500000 or b"\0" in raw:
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
    tree = await ops.session.files(expanded_paths=state.get("expanded", []))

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
        return None
    try:
        return await asyncio.to_thread(selected, root, name)
    except (OSError, ValueError, UnicodeError):
        return None
