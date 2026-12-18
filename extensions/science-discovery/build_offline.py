"""Build an offline desktop extension. Only the release builder needs network access."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import zipfile

BASE = Path(__file__).resolve().parent
RESEARCH = BASE / "package/plugins/research"
PYTHON = {
    "arm64": ("aarch64-apple-darwin", "608715a9847420a9928bdf8d2fb8138b85fdd688880a5f957c25513160597255"),
    "x86_64": ("x86_64-apple-darwin", "c6383b7e07bfda82bde259e716b1a66b57e794601bc883c4a60a14d5685fa995"),
    "linux": ("x86_64-unknown-linux-gnu", "482ab7e324d42b0701f9ae88a8a86e9591b84a9a89d69e91d760796474609aad"),
}
# PyPI no longer publishes Intel macOS wheels for supported cryptography releases.
INTEL = {
    "cryptography-50.0.1-py312h6b03e6b_0.conda": "aaf52c68695aa81c68946d07f8c7e2899ca25e441ab6643e8884c715c4b91ef3",
    "openssl-3.5.10-hcf23c39_0.conda": "b97cefd33152d7d6b5444a7a2fd0a35f9199168cbf5a81fed21bffdd18e24ec2",
}
SITE = "lib/python3.12/site-packages/"
LIMIT = 32 * 1024**2


def fetch(path, digest, url=None):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        if url is None:
            name, version = path.name.split("-")[:2]
            with urllib.request.urlopen(f"https://pypi.org/pypi/{name}/{version}/json", timeout=60) as f:
                url = next(x["url"] for x in json.load(f)["urls"] if x["filename"] == path.name)
        with urllib.request.urlopen(url, timeout=120) as f:
            data = f.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(path)
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(path)
    return path


def intel_libs(path):
    with zipfile.ZipFile(path) as z:
        for name in sorted(z.namelist()):
            if not name.endswith(".tar.zst"):
                continue
            raw = subprocess.run(["zstd", "-dc"], input=z.read(name), stdout=subprocess.PIPE, check=True)
            with tarfile.open(fileobj=io.BytesIO(raw.stdout)) as tar:
                for item in tar:
                    if not item.isfile() or item.name.endswith(".pyc"):
                        continue
                    key = item.name
                    if key.startswith("info/licenses/"):
                        key = "licenses/" + path.stem + "/" + Path(key).name
                    elif not (key.startswith(SITE) or key in ("lib/libssl.3.dylib", "lib/libcrypto.3.dylib")):
                        continue
                    yield key, tar.extractfile(item).read()


def inputs(arch, cache, inventory):
    target, digest = PYTHON[arch]
    url = ("https://releases.astral.sh/github/python-build-standalone/releases/download/"
           f"20261215/cpython-3.12.16%2B20261215-{target}-install_only_stripped.tar.gz")
    inventory[url] = digest
    with tarfile.open(fetch(cache / (target + ".tar.gz"), digest, url)) as tar:
        for item in tar:
            if item.isfile() and item.name.startswith("python/"):
                key = item.name[7:]
                if key.startswith("share/terminfo/"):
                    continue
                data = tar.extractfile(item).read()
                if key == "bin/python3.12":
                    yield "bin/python", data
                yield key, data
    if arch == "x86_64":
        for name, digest in INTEL.items():
            url = "https://conda.anaconda.org/conda-forge/osx-64/" + name
            inventory[url] = digest
            yield from intel_libs(fetch(cache / name, digest, url))
    locks = json.loads((BASE / "offline-wheels.json").read_text())
    hashes = "".join((RESEARCH / f"{key}-requirements.txt").read_text() for key in ("runtime", "dataset"))
    for name, digest in sorted((locks["common"] | locks[arch]).items()):
        if "sha256:" + digest not in hashes:
            raise ValueError("Wheel outside dependency lock: " + name)
        inventory[name] = digest
        with zipfile.ZipFile(fetch(cache / ("wheels-" + arch) / name, digest)) as z:
            for item in z.infolist():
                if item.is_dir():
                    continue
                if ".data/" in item.filename or item.filename.endswith(".pth"):
                    raise ValueError("Wheel needs explicit installation rules: " + name)
                yield SITE + item.filename, z.read(item)


def write(z, name, data, stored=False):
    info = zipfile.ZipInfo(name)
    info.create_system = 3
    info.external_attr = 0o100644 << 16
    z.writestr(info, data, zipfile.ZIP_STORED if stored else zipfile.ZIP_DEFLATED, compresslevel=6)


def layers(arch, cache, folder):
    inventory = {}
    seen = set()
    paths = []
    z = None
    try:
        for key, data in inputs(arch, cache, inventory):
            if key.casefold() in seen or key.startswith("/") or ".." in key.split("/") or "\\" in key:
                raise ValueError(key)
            seen.add(key.casefold())
            if z is None or (z.fp.tell() + len(data) > LIMIT - 1024**2 and z.filelist):
                if z:
                    z.close()
                paths.append(folder / f"runtime-{len(paths):02}.zip")
                z = zipfile.ZipFile(paths[-1], "w")
            write(z, key, data)
    finally:
        if z:
            z.close()
    if "bin/python" not in seen or any(p.stat().st_size > LIMIT for p in paths):
        raise ValueError("Unsupported distribution or oversized layer")
    index = dict(system="Linux" if arch == "linux" else "Darwin",
                 machine="x86_64" if arch == "linux" else arch, python="3.12.16",
                 files=len(seen), sources=inventory,
                 layers={p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in paths})
    content = json.dumps(index, sort_keys=True, indent=2).encode()
    (folder / "index.json").write_bytes(content)
    return hashlib.sha256(content).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("arch", choices=PYTHON)
    parser.add_argument("--cache", type=Path, required=True)
    args = parser.parse_args()
    version = json.loads((RESEARCH / "manifest.json").read_text())["package"]["version"]
    name = "ScienceDiscovery-" + version
    label = "linux-test" if args.arch == "linux" else "macOS-" + args.arch
    output = BASE / f"{name}-{label}.zip"
    with tempfile.TemporaryDirectory() as d:
        folder = Path(d)
        digest = layers(args.arch, args.cache, folder)
        subprocess.run([sys.executable, str(BASE / "build.py")], check=True)
        with zipfile.ZipFile(BASE / (name + ".zip")) as src, zipfile.ZipFile(output, "w") as dst:
            for item in src.infolist():
                data = src.read(item)
                if item.filename in ("plugins/research/runtime_env.py", "plugins/brand/runtime_env.py"):
                    if data.count(b'BUNDLE = ""') != 1:
                        raise ValueError("Missing offline loader")
                    data = data.replace(b'BUNDLE = ""', f'BUNDLE = "{digest}"'.encode())
                dst.writestr(item, data)
            for path in sorted(folder.iterdir()):
                write(dst, "plugins/research/offline/" + path.name, path.read_bytes(), stored=True)
    print(output.name, output.stat().st_size, hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == "__main__":
    main()
