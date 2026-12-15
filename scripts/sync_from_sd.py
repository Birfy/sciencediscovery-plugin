#!/usr/bin/env python3
"""Copy literature-review skills from a ScienceDiscovery checkout.

Usage:
  python3 scripts/sync_from_sd.py /path/to/sciencediscovery

The checkout must be clean at the commit you intend to record.
Copied files are byte-identical to the source. The plugin-only skill
skills/literature-review is not overwritten.
"""
from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "plugins" / "literature-review"
SKILLS = ("literature-searcher", "evidence-extractor", "report-writer")


def git(src: Path, *args: str) -> str:
    return subprocess.check_output(["git", "-C", str(src), *args], text=True).strip()


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    src = Path(sys.argv[1]).resolve()
    commit = git(src, "rev-parse", "HEAD")
    dirty = git(src, "status", "--porcelain", "--", "skills")
    if dirty:
        print("source skills/ has uncommitted changes; refuse to sync", file=sys.stderr)
        return 1

    files = []
    for name in SKILLS:
        source_dir = src / "skills" / name
        if not (source_dir / "SKILL.md").is_file():
            print(f"missing {source_dir / 'SKILL.md'}", file=sys.stderr)
            return 1
        dest_dir = PLUGIN / "skills" / name
        if dest_dir.exists():
            shutil.rmtree(dest_dir)
        shutil.copytree(source_dir, dest_dir, ignore=shutil.ignore_patterns("__pycache__"))
        for path in sorted(p for p in dest_dir.rglob("*") if p.is_file()):
            rel = path.relative_to(dest_dir).as_posix()
            files.append({
                "plugin_path": f"plugins/literature-review/skills/{name}/{rel}",
                "source_path": f"skills/{name}/{rel}",
                "sha256": sha256(path),
            })

    lock = {
        "source_repo": "openJiuwen-ai/sciencediscovery",
        "source_commit": commit,
        "host": "JiuwenSwarm v0.2.10",
        "files": files,
    }
    (ROOT / "SOURCES.lock.json").write_text(json.dumps(lock, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"synced {len(files)} files from {commit}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
