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
