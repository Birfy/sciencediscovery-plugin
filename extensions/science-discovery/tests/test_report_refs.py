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
