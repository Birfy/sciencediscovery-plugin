"""Exercise resource retry and revision changes with a graph exported from Desktop."""
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit
import zipfile
from playwright.sync_api import sync_playwright, expect


def main(archive, snapshot):
    from collections import Counter
    calls = Counter()
    errors = []
    graph = json.loads(Path(snapshot).read_text())
    assert graph["nodes"] and graph["edges"]
    response = "receiveGraph(" + json.dumps(json.dumps(graph)) + ");"
    with zipfile.ZipFile(archive) as package:
        files = {name: package.read("plugins/research/assets/" + name)
                 for name in ("memory.html", "memory.css", "memory.js")}
    base = "https://reader.invalid/assets/memory.html"
    def resource(route):
        path = urlsplit(route.request.url).path
        name = path.split("/")[-1]
        if name in files:
            return route.fulfill(body=files[name], content_type={
                "html":"text/html", "css":"text/css", "js":"application/javascript"
            }[name.split(".")[-1]])
        if name != "sd-memory-data.js":
            return route.abort()
        revision = path.split("/")[-2]
        calls[revision] += 1
        if (revision == "A"*43 or
                revision == "B"*43 and calls[revision] == 1 or
                revision == "C"*43 and calls[revision] <= 4):
            return route.abort("connectionfailed")
        return route.fulfill(body=response, content_type="application/javascript")

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        page = browser.new_page(viewport={"width":360, "height":620})
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",resource)
        stats = page.locator("#stats")
        page.goto(base+"#"+"A"*43)
        expect(stats).to_contain_text("加载重试中")
        page.goto(base+"#"+"B"*43)
        expect(stats).to_contain_text("全图")
        assert calls["A"*43] == 1 and calls["B"*43] == 2
        page.goto(base+"#"+"C"*43)
        expect(stats).to_contain_text("显示上次记录",timeout=9000)
        assert calls["C"*43] == 4
        assert page.locator("main").is_visible()
        page.locator("#stats button").click()
        expect(stats).to_contain_text("全图")
        assert calls["C"*43] == 5
        page.goto(base+"#short")
        expect(stats).to_contain_text("更新失败")
        assert sum(calls.values()) == 8 and not errors
        browser.close()
    print("Superseded revision, retries, manual recovery and invalid revision OK")


if __name__ == "__main__":
    main(*sys.argv[1:])
