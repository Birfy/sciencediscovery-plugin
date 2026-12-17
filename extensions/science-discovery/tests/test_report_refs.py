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
