"""Check the viewer with the 7-node research run from the desktop audit.

Run with a package built from this checkout and the corresponding proof/graph.json.
This is a layout regression check, not a substitute for the desktop test.
"""
import json
from pathlib import Path
import shutil
import sys
import zipfile

from playwright.sync_api import sync_playwright


def main():
    root = Path(__file__).resolve().parents[1]
    with zipfile.ZipFile(sys.argv[1]) as package:
        for path in ("memory.py", "assets/memory.css", "assets/memory.js", "assets/memory.html"):
            entry = f"plugins/research/{path}"
            assert package.read(entry) == (root / "package" / entry).read_bytes()
    sys.path.insert(0, str(root))
    from package.plugins.research import memory

    graph = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
    document = memory.html({}, graph)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for width, height, scheme in [(774,882,"light"), (360,620,"dark"), (960,600,"dark")]:
            page = browser.new_page(viewport={"width":width,"height":height}, color_scheme=scheme)
            page.route("**/*", lambda route: route.abort())
            errors = []
            page.on("pageerror", lambda message: errors.append(str(message)))
            page.set_content(document)
            el = page.locator
            assert el(".hypothesis").count() == 6
            el("#edges").scroll_into_view_if_needed()
            assert el("#back").bounding_box()["y"] > 0
            assert el("body").bounding_box()["height"] <= height
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            item = el(".hypothesis").last
            item.scroll_into_view_if_needed()
            before = item.bounding_box()["y"]
            item.click()
            assert "节点 07" in el("article .tag").inner_text()
            el("#back").click()
            assert abs(item.bounding_box()["y"]-before) < 2
            el("#kind").select_option("假设")
            el("#query").fill("节点 07")
            assert el("#matches button").count() == 1
            el("#matches button").click()
            assert "评审分 7.9" in el("article").inner_text()
            # Refresh after drilling down. The selected node and history
            # must resolve against the new graph, not the previous snapshot.
            revised=json.loads(memory.presentation({}, graph))
            selected=next(n for n in revised["nodes"] if n.get("treeNumber")==7)
            selected.pop("reviewScore")
            for count in range(4):
                selected.update(reviews=count,reviewTotal=3)
                page.evaluate("v=>updateGraph(v)",revised)
                status=el("article .review-status")
                assert status.is_visible()
                assert status.inner_text()==f"已评审 {count} / 3"+(" · 待汇总" if count==3 else "")
                assert "评审分" not in el("article").inner_text()
                assert "节点 07" in el("article .tag").inner_text()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            selected["reviewScore"]=6.25
            page.evaluate("v=>updateGraph(v)",revised)
            assert "节点 07" in el("article .tag").inner_text()
            assert "模型评审分 6.25" == el("article .review-status").inner_text()
            assert "待汇总" not in el("article").inner_text()
            el("#back").click()
            assert el("#kind").input_value()=="假设" and el("#query").input_value()=="节点 07"
            el("#home").click()
            assert not el("#kind").input_value() and not el("#query").input_value()
            el("#query").fill("#5")
            assert el("#matches button").count()==1 and "节点 05" in el("#matches button").inner_text()
            el("#query").fill("节点 99")
            assert "没有匹配节点" in el("#matches").inner_text()
            el("#query").fill("#7")
            el("#matches button").click()
            revised["nodes"].remove(selected)
            revised["edges"]=[e for e in revised["edges"] if selected["key"] not in e[:2]]
            page.evaluate("v=>updateGraph(v)",revised)
            assert el("#back").is_disabled() and not el("#query").input_value()
            assert el(".hypothesis").count()==5
            el("#query").fill("#5")
            revised["scope"]=["@project",0]
            page.evaluate("v=>updateGraph(v)",revised)
            assert not el("#query").input_value()
            assert not errors, errors
            print(width, height, scheme, "OK")
            page.close()
        browser.close()


if __name__ == "__main__":
    main()
