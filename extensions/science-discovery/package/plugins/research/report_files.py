"""Freeze only explicitly selected text in this session, never a model-supplied file."""
import asyncio
import mimetypes
import os
from pathlib import Path
import re
import stat
import uuid

from . import continuity, lab


FORMATS = {".txt", ".csv", ".tsv", ".md", ".json", ".jsonl", ".log", ".tex"}


def uploaded_text(base, sid, filename):
    """Pin directory descriptors from the host's local upload store down."""
    if (not re.fullmatch(r"web_[A-Za-z0-9_-]{1,160}", sid)
            or filename.startswith(".") or not filename or len(filename) > 255
            or re.search(r"[/\\:\x00-\x1f\x7f]", filename)
            or Path(filename).suffix.lower() not in FORMATS):
        raise ValueError
    if os.open not in os.supports_dir_fd or not hasattr(os, "O_NOFOLLOW"):
        raise OSError
    flags = os.O_RDONLY | os.O_NOFOLLOW
    directory = flags | os.O_DIRECTORY
    fd = os.open(base, directory)
    try:
        for part in (sid, "uploads"):
            child = os.open(part, directory, dir_fd=fd)
            os.close(fd)
            fd = child
        with os.fdopen(os.open(filename, flags | os.O_NONBLOCK, dir_fd=fd), "rb") as src:
            before = os.fstat(src.fileno())
            if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1
                    or not 0 < before.st_size <= 200_000):
                raise ValueError
            raw = src.read(200_001)
            after = os.fstat(src.fileno())
            if len(raw) != before.st_size or before.st_mtime_ns != after.st_mtime_ns:
                raise ValueError
            return raw.decode("utf-8-sig")
    finally:
        os.close(fd)


def local_upload(ctx, name):
    from jiuwenswarm.common.utils import get_agent_sessions_dir
    from jiuwenswarm.server.runtime.session.session_metadata import get_session_metadata

    sid = ctx.session_id
    if not re.fullmatch(r"web_[A-Za-z0-9_-]{1,160}", sid):
        raise ValueError
    meta = get_session_metadata(sid, enable_writeback=False)
    if not meta or meta.get("user_id") != "" or ctx.metadata.get("team_name"):
        raise ValueError
    continuity.domain(meta, ctx)
    return uploaded_text(get_agent_sessions_dir(), sid, name)


def freeze(state, path, content, mime=None):
    if (not content.strip() or len(content) > 50000 or "\0" in content
            or continuity.forbidden(content)):
        return "没有保存。请确认文件为非空 UTF-8 文本，不超过 5 万字且不含敏感凭据。"
    lab.save(state, "file-" + uuid.uuid4().hex, content, source=path)
    v = state["versions"][-1]
    v["source_mime"] = mime or mimetypes.guess_type(path)[0] or "text/plain"
    state.update(page="versions", detail="read", version=v["id"])
    return (f"已保存文件快照 v{v['id']}。可发送「研究报告：根据刚才的文件写摘要并标注来源」。"
            "写报告时可引用本分支最近三个版本。")


async def pin_upload(ops, state, name):
    try:
        value = await asyncio.to_thread(local_upload, ops.session_context, name)
    except (OSError, ValueError, RuntimeError, ImportError, TypeError):
        return ("未保存文件。请先在本会话上传 TXT、CSV、TSV、Markdown 或 JSON 文本，"
                "再单独发送「引用上传文件：文件名」。也可在「科研笔记 → 预览」选择工作区文本并点「保存快照」。")
    return freeze(state, "uploads/" + name, value)
