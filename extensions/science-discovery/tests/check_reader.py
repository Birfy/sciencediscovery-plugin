"""Run the bundled structure reader with WebGL unavailable (requires Playwright)."""
import json
from pathlib import Path
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright

sample = Path(sys.argv[2])
content = sample.read_text(encoding="utf-8")
count = sum(line.startswith(("ATOM  ", "HETATM")) for line in content.splitlines())
assert count > 0
with zipfile.ZipFile(sys.argv[1]) as archive, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=["--disable-3d-apis"])
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    payload = json.dumps(dict(name=sample.name, content=content)).replace("<", r"\u003c")
    page.set_content(f'<div id="root"></div><script type="application/json" id="data">{payload}</script>')
    # Chromium builds with SwiftShader may ignore launch switches.
    page.evaluate("""() => {
        window.OffscreenCanvas = undefined;
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
            if (kind.includes("webgl")) return null;
            return original.call(this,kind,...args);
        };
    }""")
    assets = "plugins/research/assets/"
    page.add_style_tag(content=archive.read(assets+"reader.css").decode())
    for name in ("3Dmol.js", "reader.js"):
        page.add_script_tag(content=archive.read(assets+name).decode())
    canvas = page.locator(".stage canvas[aria-label]")
    canvas.wait_for(timeout=5000)
    page.wait_for_function("""() => {
        const c = document.querySelector('.stage canvas');
        return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x);
    }""", timeout=5000)
    assert f"{count:,} 个原子" in page.locator("body").inner_text()
    original = canvas.screenshot()
    box = canvas.bounding_box()
    page.mouse.move(box["x"]+60,box["y"]+80)
    page.mouse.down()
    page.mouse.move(box["x"]+150,box["y"]+120,steps=6)
    page.mouse.up()
    assert original != canvas.screenshot()
    page.get_by_text("居中", exact=True).click()
    assert original == canvas.screenshot()
    assert not errors, errors
    print(sample.name, count, "atoms, rotation and reset OK")
    browser.close()
