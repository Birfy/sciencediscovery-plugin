"""Generate offline viewer notices from esbuild's dependency inventory."""
import json
from pathlib import Path
import re
import sys

def packages(name):
    result = {}
    meta = json.loads(Path(name + "-meta.json").read_text())
    for source in meta["inputs"]:
        match = re.match(r"(.+node_modules/((?:@[^/]+/)?[^/]+))/", source)
        if match:
            package = (Path(sys.argv[1]) / match[1]).resolve()
            result[(match[2], json.loads((package / "package.json").read_text())["version"])] = package
    return result

reader = packages("reader")
mol = packages("molstar")
lines = ["# Mol* viewer notices", "", "For shared packages see Reader-Licenses.md.", ""]
for key in sorted(mol.keys() - reader.keys()):
    package = mol[key]
    notices = sorted(f for f in package.iterdir() if f.name.lower().startswith(("license", "copyrightnotice", "notice")) and f.is_file())
    if not notices:
        raise ValueError(f"No license found for {key}")
    lines.extend(["## " + " ".join(key), ""])
    for file in notices:
        lines.extend([file.read_text().strip(), ""])
Path("package/Molstar-Licenses.md").write_text("\n".join(lines))
