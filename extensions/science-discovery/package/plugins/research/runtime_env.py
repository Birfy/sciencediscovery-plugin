"""Standard-library-only MCP environment builder. Never install into WorkSwarm."""

import hashlib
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
    return (
        subprocess.run(
            cmd,
            env=clean,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=limit,
        ).returncode
        == 0
    )


def works(exe, dataset=False):
    return Path(exe).is_file() and run(
        [str(exe), "-I", str(HERE / "runtime_env.py"), "dataset" if dataset else "probe"]
    )


def prepare(root, host=sys.executable, *, dataset=False):
    env = directory(root, host, dataset)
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
        marker.unlink(missing_ok=True)
        # A partial previous install can be repaired in the same private prefix.
        if not run([host, "-I", "-m", "venv", "--without-pip", str(env)]):
            raise RuntimeError("venv")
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
                "--index-url",
                "https://pypi.org/simple",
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
            180,
        ):
            raise RuntimeError("wheels")
        if not verified(exe):
            raise RuntimeError("probe")
        marker.write_text(str(int(time.time())), encoding="ascii")
        return "private"


if __name__ == "__main__":
    verify()
    if sys.argv[1:] == ["dataset"]:
        import numpy, pandas, scipy, sklearn  # noqa: F401
