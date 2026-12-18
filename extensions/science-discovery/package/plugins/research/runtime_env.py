"""Standard-library-only MCP environment builder. Never install into WorkSwarm."""

import hashlib
import platform
import re
import threading
import os
from pathlib import Path
import subprocess
import sys
import time
from contextlib import contextmanager

HERE = Path(__file__).resolve().parent.parent / "research"
LOCK = HERE / "runtime-requirements.txt"


DATA_LOCK = HERE / "dataset-requirements.txt"


def directory(root, host, dataset=False):
    key = hashlib.sha256(os.fsencode(host) + LOCK.read_bytes() + (DATA_LOCK.read_bytes() if dataset else b"")).hexdigest()[:16]
    return root / "venvs" / (sys.implementation.cache_tag + "-" + key)


def interpreter(env):
    return env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


@contextmanager
def install_lock(root):
    root.mkdir(exist_ok=True, parents=True, mode=0o700)
    with (root / ".runtime.lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt

            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl

            fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        yield


def verify():
    # Probe the exact entry points without starting a transport or sending data.
    import runpy
    from websockets.asyncio.client import connect  # noqa: F401

    for script in ("runtime_server.py", "sources_server.py", "literature/server.py"):
        runpy.run_path(str(HERE / script))
    from research import engines, ideas

    for name in ("puct", "openevolve"):
        engines.load(name)
    ideas.effective_settings(ideas.config({}))


_last = threading.local()


def classify(log):
    # Subprocess output may contain credentials, proxy URLs and local filenames.
    for code, pattern in (
        ("disk", r"no space left|disk quota exceeded"),
        ("permission", r"permission denied|read-only file system"),
        ("certificate", r"certificate_verify_failed|certificate verify failed|sslerror"),
        ("proxy", r"proxyerror|proxy authentication|tunnel connection failed"),
        ("network", r"connection refused|failed to establish|network is unreachable|name resolution|nodename nor servname|temporary failure resolving|connection reset|read timed out|connecttimeout"),
        ("hash", r"do not match the hashes|hash mismatch"),
        ("pip", r"no module named pip|no such option: --python"),
        ("wheel", r"no matching distribution|could not find a version|requires a different python"),
        ("binary", r"wrong architecture|incompatible architecture|symbol not found|cannot open shared object"),
    ):
        if re.search(pattern, log, re.I):
            return code
    return ""


def explain(exc):
    reason = {
        "disk": "磁盘空间或配额不足，请清理后重试",
        "permission": "无法写入插件环境，请检查用户目录权限",
        "certificate": "TLS 证书验证失败，请检查证书链或使用离线依赖包",
        "proxy": "代理连接失败，请检查启动 WorkSwarm 时的代理设置",
        "network": "无法连接依赖源，请检查网络或使用离线依赖包",
        "hash": "下载文件与锁定的 SHA-256 不符，已停止安装",
        "pip": "无法使用 pip，请使用含 venv 和 ensurepip 的 Python 3.12",
        "wheel": "未找到匹配的锁定二进制包，请检查 Python 版本、架构和依赖源",
        "binary": "二进制依赖加载失败，请检查 Python 架构与系统库",
        "isolation": "专用虚拟环境校验失败",
        "unsafe_directory": "环境目录或标记为符号链接，已停止安装",
        "venv": "无法创建专用环境，请检查 Python 的 venv 支持",
        "wheels": "安装依赖失败，请检查 pip、PyPI 连接或离线包",
        "timeout": "安装或自检超时，请检查网络或使用离线依赖包",
        "probe": "入口或依赖导入失败，请检查插件完整性与 Python 架构",
        "python": "数值包需匹配 Python 版本，建议用 Python 3.12 手动安装",
    }
    code = str(exc)
    if isinstance(exc, PermissionError):
        code = "permission"
    elif isinstance(exc, subprocess.TimeoutExpired):
        code = "timeout"
    elif isinstance(exc, OSError) and exc.errno in (28, 122):
        code = "disk"
    elif code not in reason:
        code = "runtime"
    return f"{reason.get(code, '环境准备失败，请在工具与资源中重新自检')}（{code} · Python {platform.python_version()} · {platform.machine()}）"


def run(cmd, limit=30):
    # No model credentials, Python search paths, pip options or index overrides.
    clean = {
        k: v
        for k, v in os.environ.items()
        if k.upper()
        in {
            "HOME",
            "USERPROFILE",
            "PATH",
            "SYSTEMROOT",
            "WINDIR",
            "TEMP",
            "TMP",
            "TMPDIR",
            "LANG",
            "LC_ALL",
            "HTTPS_PROXY",
            "HTTP_PROXY",
            "NO_PROXY",
            "SSL_CERT_FILE",
        }
    }
    clean["PIP_CONFIG_FILE"] = os.devnull
    _last.reason = ""
    try:
        result = subprocess.run(
            cmd, env=clean, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE, timeout=limit,
        )
    except subprocess.TimeoutExpired:
        _last.reason = "timeout"
        return False
    if result.returncode:
        _last.reason = classify(result.stderr[-32768:].decode(errors="replace"))
        return False
    return True


def failure(stage):
    return RuntimeError(getattr(_last, "reason", "") or stage)


def works(exe, dataset=False):
    return Path(exe).is_file() and run(
        [str(exe), "-I", str(HERE / "runtime_env.py"), "dataset" if dataset else "probe"]
    )


def manual_directory(root):
    digest = hashlib.sha256(LOCK.read_bytes() + DATA_LOCK.read_bytes()).hexdigest()[:16]
    return root / "venvs" / ("manual-" + digest)


def selected_dataset(root):
    # No executable path is accepted from an experiment or a workspace file.
    manual = manual_directory(root)
    if not (manual.is_symlink() or manual.parent.is_symlink()
            or (manual / ".verified").is_symlink()) and (manual / ".verified").is_file():
        return manual
    return directory(root, sys.executable, True)


def prepare_dataset(root):
    manual = manual_directory(root)
    if selected_dataset(root) == manual and works(interpreter(manual), dataset=True):
        return interpreter(manual)
    prepare(root, dataset=True)
    return interpreter(directory(root, sys.executable, True))


def prepare(root, host=sys.executable, *, dataset=False, manual=False, wheelhouse=None):
    if manual and not dataset:
        raise ValueError("manual installs require dataset=True")
    env = manual_directory(root) if manual else directory(root, host, dataset)
    _last.reason = ""
    def verified(exe):
        return works(exe, dataset=True) if dataset else works(exe)
    exe = interpreter(env)
    marker = env / ".verified"
    with install_lock(root):
        if env.is_symlink() or env.parent.is_symlink() or marker.is_symlink():
            raise RuntimeError("unsafe_directory")
        if marker.is_file() and verified(exe):
            return "private"
        if not dataset and not marker.exists() and works(host):
            return "host"
        if dataset and not (3, 10) <= sys.version_info[:2] <= (3, 13):
            raise RuntimeError("python")
        marker.unlink(missing_ok=True)
        # A partial previous install can be repaired in the same private prefix.
        if not run([host, "-I", "-m", "venv", "--without-pip", str(env)]):
            raise failure("venv")
        if not run(
            [str(exe), "-I", "-c", "import sys; assert sys.prefix != sys.base_prefix"]
        ):
            raise RuntimeError("isolation")
        if run([str(exe), "-I", "-m", "ensurepip", "--upgrade"], 60):
            pip = [str(exe), "-I", "-m", "pip", "--isolated"]
        else:
            pip = [host, "-I", "-m", "pip", "--isolated", "--python", str(exe)]
        if not run(
            pip
            + [
                "install",
                "--no-input",
                "--disable-pip-version-check",
                *(["--no-index", "--find-links", str(wheelhouse)] if wheelhouse else
                  ["--index-url", "https://pypi.org/simple"]),
                "--only-binary=:all:",
                "--require-hashes",
                "--force-reinstall",
                "--retries",
                "2",
                "--timeout",
                "15",
                "-r",
                str(LOCK),
                *(["-r", str(DATA_LOCK)] if dataset else []),
            ],
            600 if dataset else 180,
        ):
            raise failure("wheels")
        if not verified(exe):
            raise failure("probe")
        marker.write_text(str(int(time.time())), encoding="ascii")
        return "private"


if __name__ == "__main__":
    if sys.argv[1:2] == ["install-dataset"]:
        import argparse
        parser = argparse.ArgumentParser()
        parser.add_argument("--wheelhouse", type=Path)
        args = parser.parse_args(sys.argv[2:])
        if args.wheelhouse and not args.wheelhouse.is_dir():
            parser.error("请指定本机 wheel 文件夹")
        root = Path.home() / ".local" / "share" / "science.discovery.native"
        try:
            prepare(root, dataset=True, manual=True,
                    wheelhouse=args.wheelhouse.resolve() if args.wheelhouse else None)
        except Exception as exc:
            sys.exit(explain(exc))
        print("数值环境已通过自检", interpreter(manual_directory(root)))
        sys.exit(0)
    verify()
    if sys.argv[1:] == ["dataset"]:
        import numpy, pandas, scipy, sklearn  # noqa: F401
