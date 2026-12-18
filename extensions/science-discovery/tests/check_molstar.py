"""Run the ZIP's offline viewers on an actual single-model PDB (1UBQ recommended)."""
import asyncio
from pathlib import Path
import shutil
import sys
import tempfile
from types import SimpleNamespace
import zipfile

from playwright.sync_api import sync_playwright

archive = zipfile.ZipFile(sys.argv[1])
sample = Path(sys.argv[2])
content = sample.read_text(encoding="utf-8")
count = sum(row.startswith(("ATOM  ", "HETATM")) for row in content.splitlines())
assert count > 0
package = tempfile.TemporaryDirectory()
for item in archive.infolist():
    if item.filename.startswith("plugins/research/"):
        archive.extract(item, package.name)
sys.path.insert(0, str(Path(package.name) / "plugins"))
from research import diagram


class ResourceDirectory:
    def __init__(self, path):
        self.path = path
        self.resource_id = "reader"

    async def create_resource_dir(self):
        return self

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        pass

    async def asset_url(self, file, resource_id=None):
        return "http://localhost/" + file


def serve(route):
    url = route.request.url
    if url == "http://localhost/index.html":
        return route.fulfill(content_type="text/html; charset=utf-8", body=html)
    name = url.removeprefix("http://localhost/")
    if name not in ("reader.js", "reader.css", "3Dmol.js", "molstar.css") and name not in parts:
        failures.append(name)
        return route.abort()
    loaded.append(name)
    mime = "text/javascript" if name.endswith(".js") else "text/css"
    route.fulfill(content_type=mime, body=archive.read("plugins/research/assets/" + name))


with tempfile.TemporaryDirectory() as tmp:
    ui = ResourceDirectory(Path(tmp))
    asyncio.run(diagram.reader(SimpleNamespace(ui=ui), dict(content=content, name=sample.name)))
    html = (ui.path / "index.html").read_bytes()
with package, archive, sync_playwright() as pw:
    parts = [Path(i.filename).name for i in archive.infolist() if "/molstar-" in i.filename and i.filename.endswith(".js")]
    assert parts and all(i.file_size <= 1024 * 1024 for i in archive.infolist() if "/assets/" in i.filename)
    loaded, failures = [], []
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), headless="--headed" not in sys.argv[4:], args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 780, "height": 720}, locale="zh-CN")
    page.set_default_timeout(45000 if len(sys.argv) > 3 else 12000)
    page.route("**/*", serve)
    page.on("pageerror", lambda exc: failures.append(str(exc)[:160]))
    page.goto("http://localhost/index.html")
    open_view = page.get_by_role("button", name="Mol*", exact=True)
    open_view.wait_for()
    assert not set(parts).intersection(loaded) and "molstar.css" not in loaded
    for method in ["Escape", "button"]:
        open_view.click()
        head = page.locator(".molstar-head")
        head.get_by_text(sample.name, exact=True).wait_for()
        page.wait_for_function(
            "n => document.querySelector('.molstar-head-meta')?.innerText.includes(String(n))",
            arg=count,
        )
        print(head.inner_text(), method, flush=True)
        page.locator(".molstar-canvas canvas").first.wait_for()
        if method == "Escape":
            page.keyboard.press("Escape")
        else:
            page.locator(".molstar-close").click()
        head.wait_for(state="detached")
        page.locator(".stage canvas").first.wait_for()
    # Optional real CIF Core sample. A symmetry-expanded Mol* unit cell can
    # contain multiple copies of the same physical sites.
    if len(sys.argv) > 3:
        crystal = Path(sys.argv[3])
        page.locator('input[type=file]').set_input_files(crystal)
        meta = page.locator(".molstar-head-meta")
        meta.filter(has_text="个位置（可重合）").wait_for()
        print("automatic unit cell", meta.inner_text(), flush=True)
        page.locator(".molstar-close").click()
        page.get_by_text("个输入位点", exact=False).first.wait_for()
        page.get_by_role("button", name="查看晶胞", exact=True).click()
        meta.filter(has_text="个位置（可重合）").wait_for()
        page.keyboard.press("Escape")
        meta.wait_for(state="detached")
        page.locator('input[type=file]').set_input_files(sample)
        open_view.wait_for()
        assert not page.locator("dialog.inspect").count()
    assert all(loaded.count(n) == 1 for n in parts + ["molstar.css"]), loaded
    assert not failures, failures
    browser.close()
    print("Mol* lazy loading, atom count, close and reopen OK")
