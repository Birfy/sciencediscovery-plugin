import json
import unittest

from package.plugins.research import ideas, lab, conversation
from package.plugins.research.literature import server
from test_research_package import unpack


class LiteratureTrace(unittest.TestCase):
    def test_excerpt_rejects_malformed_positions(self):
        excerpt = server._openalex_excerpt
        self.assertEqual(excerpt({"b": [1], "a": [2, 0]}), "a b a")
        for value in (None, {}, {"a": [2]}, {"a": [0, 0]}, {"a": [True]},
                      {"a": [0, 1e9]}, {"a": [0, -1]}, {"a": ["0"]}):
            self.assertIsNone(excerpt(value))

    def test_metadata_doi(self):
        result = server.crossref_records([dict(DOI="10.1234/abc")])
        self.assertEqual(server.compact(result)["records"][0]["doi"], "10.1234/abc")

    def test_selection_does_not_rewrite_retrieval(self):
        paper = dict(title="Example", url="https://doi.org/10.1234/abc", year="2021",
                     identifier="10.1234/abc", source="openalex", abstract="excerpt",
                     authors=["A. Example"])
        branch = dict(name="topic", notes=[], retrieved=[paper],
                      lookup=dict(source="all", query="topic", failed=["arxiv"]),
                      papers=dict(rows=[paper]))
        state = dict(branches=[branch], active=0, mode="tree", depth=3,
                     width=1, budget=10)
        record = ideas.start(ideas.plan(state), "model")
        branch["lookup"]["query"] = "changed"
        branch["retrieved"] = []
        snap = json.loads(record["materials"])
        self.assertEqual(snap["retrieved"], [paper])
        self.assertEqual(snap["lookup"]["query"], "topic")
        self.assertEqual(snap["lookup"]["failed"], ["arxiv"])
        lab.save(state, "a", "body")
        state["versions"][0]["literature"] = dict(snap["lookup"], rows=snap["retrieved"])
        conversation.save_paper(state, 0)
        lab.save(state, "b", "next")
        artifacts, files = unpack(state)
        paths = sorted(f for f in files if f.startswith("research/references/"))
        self.assertEqual(paths, ["research/references/v0001-retrieved.csl.json",
                                 "research/references/v0002-selected.csl.json"])
        for path in paths:
            item, = json.loads(files[path])
            self.assertEqual(item["DOI"], paper["identifier"])
            self.assertEqual(item["author"], [{"literal": "A. Example"}])
            self.assertEqual(item["issued"], {"date-parts": [[2021]]})
            self.assertNotIn("abstract", item)
        self.assertEqual(len(artifacts[0]["versions"]), 2)

        self.assertEqual([a["title"] for a in artifacts[1:]],
                         ["v1 检索结果 · Example", "v2 手动收录 · Example"])
        for a, path in zip(artifacts[1:], paths):
            self.assertEqual(a["name"], path)
            record, = a["versions"]
            self.assertEqual(record["sourcePath"], path)
            self.assertEqual(record["objectPath"], lab.digest(files[path].decode()))
            self.assertEqual(record["inputArtifactVersionIds"], [])

    def test_exact_receipts_are_not_revisions_of_other_papers(self):
        state = dict(branches=[dict(name="topic", notes=[])], active=0, mode="literature")
        for index, title in enumerate(("One", "Two", "One")):
            lab.save(state, str(index), title)
            state["versions"][-1].update(
                literature=dict(rows=[dict(title=title)]), model=None, tools=[dict(id="lookup")])
        artifacts, files = unpack(state)
        self.assertEqual([a["title"] for a in artifacts[:3]], ["v1 · One", "v2 · Two", "v3 · One"])
        self.assertEqual(len(artifacts), 6)
        for a in artifacts:
            v, = a["versions"]
            self.assertNotIn("baseVersionId", v)
            self.assertIn(v["sourcePath"], files)

    def test_report_turn_preserves_only_its_own_searches(self):
        state = dict(active=0,mode="report", branches=[dict(
            name="topic",notes=[],papers=dict(query="prior",source="all",rows=[dict(title="prior")]))])
        paper = dict(title="Current", identifier="1", authors=["Author"], abstract="private")
        host = dict(query="topic", source="pubmed", rows=[paper], provider="mcp_a_pubmed_search")
        error = dict(query="topic", source="host", rows=[], error="HTTP 504")
        lab.save(state, "report", "body", lookups=[host,error])
        paper["authors"][0] = "changed"
        snap = state["versions"][0]["literature"]
        self.assertEqual(snap["source"],"multiple")
        self.assertEqual(snap["rows"],[dict(title="Current",identifier="1",authors=["Author"])])
        self.assertEqual(snap["searches"][0]["included"],[1])
        self.assertEqual(snap["searches"][1]["error"],"HTTP 504")
        self.assertEqual(snap["searches"][1]["included"],[])
        state["mode"]="literature"
        lab.save(state,"unrelated","body",lookups=[])
        lab.save(state,"failed","body",lookups=[error])
        self.assertNotIn("literature",state["versions"][1])
        self.assertFalse(state["versions"][2]["literature"]["rows"])
        from package.plugins.research.evidence import reference_lists
        self.assertEqual([x[0] for x in reference_lists(state["versions"])],
                         ["references/v0001-retrieved.csl.json"])

    def test_literature_button_bound_to_the_actual_request(self):
        from package.plugins.research import extension as ui, composer
        self.assertEqual(composer.bibliography("查文献 host：keyword"), ("host","keyword"))
        paper = dict(title="Current", identifier="1", authors=[],year="2025",abstract="test")
        state = dict(active=0, mode="literature", chat_request="first",
                     branches=[dict(name="topic", notes=[], paper_request="first",
                                    papers=dict(source="pubmed", rows=[paper]))])
        self.assertIn(ui.paper_key(state,paper,0), str(ui.chat_card(state)))
        state["chat_request"] = "next"
        self.assertNotIn("Current",str(ui.chat_card(state)))

    def test_multiple_calls_dedup_without_losing_membership(self):
        item = dict(source="arxiv", identifier="1", title="A", doi="10.9876/ABC")
        other = dict(item, identifier="2", source="other", doi="10.9876/abc")
        third = dict(source="other", identifier="1", title="B")
        first = dict(source="arxiv",query="a",rows=[item,third])
        second = dict(source="host",query="b",rows=[third,other])
        snapshot = lab.literature_snapshot([first,second])
        self.assertEqual(snapshot["rows"],[item,third])
        self.assertEqual([x["included"] for x in snapshot["searches"]],[[1,2],[2,1]])
