import unittest
from package.plugins.research import conversation, lab, report_refs


class ReportRefs(unittest.TestCase):
    def setUp(self):
        self.branch = dict(name="主问题", notes=["record", "42 · A paper"],
                           citations={"42 · A paper": dict(identifier="42", title="A paper")})
        self.state = dict(mode="report", branches=[self.branch], active=0, versions=[])
        lab.save(self.state, "initial", "data")
        frozen = report_refs.capture(self.state)
        lab.save(self.state, "write", "[evidence2] [artifact1]")
        self.report = self.state["versions"][-1]
        self.report.update(frozen)

    def test_shortcuts_preserve_citation_order_and_ignore_code(self):
        r = self.report
        r["text"] = (r"`[evidence1]` ![evidence1](a) \[evidence1] [evidence1](a) "
                     r"[artifact1] [unknown] [evidence2] [artifact1]")
        r["sha"] = lab.digest(r["text"])
        links = report_refs.shortcuts(self.state, r)
        self.assertEqual([x["label"] for x in links], ["artifact1", "evidence2"])
        self.assertEqual(links[1]["title"], "A paper")
        self.assertFalse(report_refs.shortcuts(dict(self.state, mode="off"), r))
        self.assertFalse(report_refs.shortcuts(self.state, dict(r, branch=2)))
        self.assertFalse(report_refs.shortcuts(self.state, dict(r, sha="bad")))
        self.state["versions"][0]["text"] = "changed"
        self.assertEqual(report_refs.shortcuts(self.state, r), [links[1]])

    def test_repeat_shortcut_uses_new_ticket_and_stale_actions_fail(self):
        from package.plugins.research import extension as ui
        s = self.state
        key = report_refs.shortcuts(s, self.report)[0]["key"]
        self.assertTrue(ui.update(s, key, None))
        old = s["reader"]
        self.assertTrue(ui.update(s, key, None))
        self.assertEqual(old["focus"], s["reader"]["focus"])
        self.assertNotEqual(old["ticket"], s["reader"]["ticket"])
        lab.save(s,"another","Different report")
        self.assertFalse(ui.update(s,key,None))

    def test_graph_separates_citations_from_snapshot_even_after_exit(self):
        from package.plugins.research import memory
        self.report["citations"][0]["url"] = "https://example.org"
        self.state.update(mode="off", active=0)
        self.branch["notes"].clear()
        graph = memory.project(memory.snapshot(self.state))
        node = next(n for n in graph["nodes"] if n["key"] == "v2")
        self.assertEqual(node["referenceCount"], 2)
        self.assertIn(["v2", "v1", "引用成果"], graph["edges"])
        self.assertIn(["v2", "e"+lab.digest("42 · A paper"), "引用证据"], graph["edges"])
        self.assertIn(["v2", "e"+lab.digest("record"), "证据快照"], graph["edges"])
        self.assertNotIn(["v2","v1","输入版本"], graph["edges"])

    def test_graph_sourcefile_and_report_aliases_do_not_shift(self):
        from package.plugins.research import memory
        self.report["citations"][0]["url"] = "https://example.org"
        self.state["versions"][0].update(file="uploads/x.txt",source_mime="text/plain")
        self.report["inputs"][0]["sourcefile"] = True
        self.report["text"] = "[sourcefile1] [sourcefile1] `[evidence1]` [artifact1]"
        self.report["sha"] = lab.digest(self.report["text"])
        graph = memory.project(memory.snapshot(self.state))
        self.assertEqual(next(n for n in graph["nodes"] if n["key"] == "v1")["kind"], "来源文件")
        self.assertEqual([e for e in graph["edges"] if e[-1].startswith("引用")],
                         [["v2","v1","引用文件"]])
        self.state["versions"][0]["text"] = "tampered"
        graph = memory.project(memory.snapshot(self.state))
        self.assertFalse(any(e[-1].startswith("引用") for e in graph["edges"]))

    def test_graph_disregards_old_or_partial_reports(self):
        from package.plugins.research import memory
        self.report["citations"][0]["url"] = "https://example.org"
        for patch in [dict(reference_schema=None),dict(cut=True),dict(sha="bad")]:
            current = dict(self.state, versions=[self.state["versions"][0],dict(self.report,**patch)])
            graph = memory.project(memory.snapshot(current))
            self.assertFalse(any(e[-1].startswith("引用") for e in graph["edges"]))
            self.assertFalse(any("referenceCount" in n for n in graph["nodes"]))

    def refs(self):
        return report_refs.reader(self.state, self.report)["references"]

    def test_removal_preserves_original_numbering(self):
        conversation.local(self.state, "撤回证据 1")
        self.assertEqual(self.branch["notes"], ["42 · A paper"])
        self.assertEqual(self.refs()[1]["paper"]["title"], "A paper")
        self.assertIsNone(self.refs()[0]["paper"])
        self.assertEqual(self.refs()[1]["label"], "evidence2")
        conversation.local(self.state, "撤回证据 1")
        self.assertFalse(conversation.accepted(self.state))
        self.assertEqual(self.refs()[1]["paper"]["title"], "A paper")
        self.assertIn("没有", conversation.local(self.state, "撤回证据 3"))

    def test_pinned_input_survives_new_version(self):
        lab.save(self.state, "third", "later")
        self.assertEqual(self.refs()[2]["text"], "data")
        self.assertEqual(self.refs()[2]["version"], 1)
        self.assertEqual(self.refs()[2]["sha"], lab.digest("data"))
        self.assertEqual(report_refs.labels(self.report)["artifact1"], dict(version=1))

    def test_fail_closed(self):
        source = self.state["versions"][0]
        for k, val in [("text", "modified"), ("sha", "different"), ("cut", True), ("branch", 2)]:
            old = source[k]
            source[k] = val
            self.assertIn("error", self.refs()[2])
            self.assertNotIn("text", self.refs()[2])
            source[k] = old
        self.state["versions"].pop(0)
        self.assertIn("error", self.refs()[2])

    def test_legacy_and_local_files(self):
        self.report.pop("reference_schema")
        self.assertFalse(report_refs.reader(self.state, self.report)["inline"])
        self.report["file"] = "output.txt"
        self.assertIsNone(report_refs.reader(self.state, self.report))

    def test_facts_use_only_active_branch(self):
        self.state["versions"][0]["branch"] = 1
        data = conversation.facts(self.state)
        self.assertEqual(data["references"]["artifact1"], dict(version=2))
        self.assertNotIn("artifact2", data["references"])

    def test_scoped_report_data(self):
        turn = dict(mode="report", state=self.state, ix=0, report_refs=report_refs.capture(self.state))
        result = report_refs.material(turn)["references"]
        self.assertEqual(result["evidence2"]["metadata"]["title"], "A paper")
        self.assertEqual(result["artifact1"]["excerpt"], "data")
        for diff in (dict(mode="off"), dict(ix=1), dict(job_kind="local"), dict(report_refs=None)):
            self.assertIn("error", report_refs.material({**turn, **diff}))

    def test_packet_pins_each_reports_own_sources(self):
        conversation.local(self.state, "撤回证据 1")
        snapshot = report_refs.capture(self.state)
        lab.save(self.state, "later", "later [artifact2]")
        latest = self.state["versions"][-1]
        latest.update(snapshot)
        packet = report_refs.packet(self.state, latest)
        self.assertEqual(set(packet["linked"]), {1, 2})
        self.assertEqual(packet["references"][0]["text"], "42 · A paper")
        self.assertEqual(packet["linked"][2]["references"][0]["text"], "record")
        self.report["text"] = "changed"
        packet = report_refs.packet(self.state, latest)
        self.assertEqual(set(packet["linked"]), {1})
        self.assertIn("error", packet["references"][-1])

    def test_packet_never_traverses_wrong_branch_or_forward_edges(self):
        self.report["inputs"].append(dict(id=2, sha=self.report["sha"]))
        self.state["versions"][0]["branch"] = 1
        packet = report_refs.packet(self.state, self.report)
        self.assertFalse(packet["linked"])
        self.assertTrue(all("error" in row for row in packet["references"][-2:]))

    def ask(self, index):
        self.state.update(source_index=index, page="versions", detail="sources")
        *_, token = report_refs.selected(self.state, self.report)
        self.assertTrue(report_refs.change(self.state, "source_ask_" + token))
        return "source_remove_" + self.state["source_confirmation"]["nonce"]

    def test_native_remove_does_not_use_report_position(self):
        from copy import deepcopy
        original = deepcopy(self.state["versions"])
        conversation.local(self.state, "撤回证据 1")
        key = self.ask(1)
        self.assertTrue(report_refs.change(self.state, "source_cancel"))
        self.assertFalse(report_refs.change(self.state, key))
        self.assertEqual(len(self.branch["notes"]), 1)
        key = self.ask(1)
        self.assertTrue(report_refs.change(self.state, key))
        self.assertFalse(self.branch["citations"])
        self.assertEqual(self.state["versions"], original)
        self.assertEqual(self.refs()[1]["live"], "missing")
        self.assertFalse(report_refs.change(self.state, key))

    def test_same_text_new_memory_is_not_target_of_old_card(self):
        key = self.ask(0)
        lab.withdraw(self.branch, 0)
        lab.remember(self.branch, "record")
        self.branch["notes"].reverse()
        self.assertFalse(report_refs.change(self.state, key))
        self.assertEqual(self.refs()[0]["live"], "missing")
        lab.save(self.state, "next", "reply")
        self.assertEqual(report_refs.reader(self.state, self.state["versions"][-1])[
            "references"][0]["live"], "present")

    def test_stale_selection_branch_expiry_and_duplicates(self):
        key = self.ask(0)
        self.state["source_confirmation"]["expires"] = 0
        self.assertFalse(report_refs.change(self.state, key))
        key = self.ask(0)
        self.branch["notes"].reverse()
        self.assertFalse(report_refs.change(self.state, key))
        key = self.ask(0)
        self.state["active"] = 1
        self.assertFalse(report_refs.change(self.state, key))
        self.state["active"] = 0
        key = self.ask(0)
        self.branch["notes"].append("record")
        self.assertFalse(report_refs.change(self.state, key))
        self.assertEqual(self.refs()[0]["live"], "ambiguous")
        self.assertEqual(self.branch["notes"].count("record"), 2)


class SourceFiles(unittest.TestCase):
    def test_file_aliases_are_local_to_a_report_and_frozen(self):
        from package.plugins.research import report_files
        s = dict(mode="report", branches=[dict(name="主问题", notes=[])], active=0, versions=[])
        report_files.freeze(s, "uploads/a.txt", "January")
        lab.save(s, "answer", "intermediate")
        report_files.freeze(s, "uploads/a.txt", "February")
        saved = report_refs.capture(s)
        self.assertEqual(report_refs.labels(saved), {
            "sourcefile1":{"version":1}, "artifact1":{"version":2}, "sourcefile2":{"version":3}})
        turn = dict(state=s, ix=0, mode="report", report_refs=saved)
        refs = report_refs.material(turn)["references"]
        self.assertEqual(refs["sourcefile1"]["filename"], "uploads/a.txt")
        self.assertEqual(refs["sourcefile1"]["excerpt"], "January")
        self.assertEqual(refs["sourcefile2"]["excerpt"], "February")
        lab.save(s, "report", "[sourcefile1] and [sourcefile2]")
        report = s["versions"][-1]
        report.update(saved)
        def first():
            return report_refs.packet(s, report)["references"][0]
        self.assertEqual(first()["kind"], "sourcefile")
        self.assertEqual(first()["mime"], "text/plain")
        s["versions"][0]["text"] = "replacement"
        self.assertIn("error", first())
        self.assertNotIn("text", first())
        del s["versions"][0]
        self.assertIn("error", first())
        self.assertNotIn("text", first())

    def test_legacy_file_input_keeps_artifact_number(self):
        s = dict(mode="report", branches=[dict(name="主问题", notes=[])], active=0, versions=[])
        lab.save(s, "initial", "data", source="generated.txt")
        saved = report_refs.capture(s)
        self.assertEqual(report_refs.labels(saved), {"artifact1":{"version":1}})

    def test_upload_rejects_unsafe_names_links_and_other_sessions(self):
        import tempfile, os
        from pathlib import Path
        from package.plugins.research.report_files import uploaded_text
        if os.open not in os.supports_dir_fd or not hasattr(os, "O_NOFOLLOW"):
            self.skipTest("local uploads require directory descriptors")
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)/"web_here"/"uploads"
            p.mkdir(parents=True)
            (p/"data.txt").write_text("ok")
            self.assertEqual(uploaded_text(root, "web_here", "data.txt"), "ok")
            (p/"alias.txt").symlink_to("data.txt")
            (Path(root)/"web_link").symlink_to(p.parent, target_is_directory=True)
            for sid, file in (("web_here","alias.txt"), ("web_other","data.txt"),
                              ("web_link","data.txt"), ("web_here","../uploads/data.txt"),
                              ("web_here",str(p/"data.txt")), ("web_here","hidden.py"),
                              ("../web_here","data.txt")):
                with self.assertRaises((ValueError, OSError)):
                    uploaded_text(root, sid, file)
