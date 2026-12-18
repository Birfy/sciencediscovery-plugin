import unittest

from package.plugins.research import composer, conversation, setup_sd
from package.plugins.research.literature.identifiers import exact_doi, doi_matches


class ExactDoi(unittest.TestCase):
    def test_all_eight_mcp_authors_survive_version_and_csl(self):
        from package.plugins.research import evidence, lab
        names=["author-"+str(i) for i in range(8)]
        row=dict(title="Research",year="2017",authors=names,identifier="1706.03762v7",
                 url="https://arxiv.org/abs/1706.03762v7",source="arxiv")
        result=setup_sd.paper_records(dict(structuredContent=dict(records=[row])),
                                      "1706.03762v7","arxivid",1)
        snapshot=lab.literature_snapshot([result])
        files={name: rows for name, rows, _ in evidence.reference_lists([dict(id=1,literature=snapshot)])}
        ref=files["references/v0001-retrieved.csl.json"][0]
        self.assertEqual([n["literal"] for n in ref["author"]],names)
        self.assertIn("author-2 等",composer.identifier_reply("arxivid",row["identifier"],result))

    def test_arxiv_exact_version_or_base_requires_matching_link(self):
        from package.plugins.research.literature.identifiers import arxiv_matches
        def row(uid):
            return dict(identifier=uid,url="https://arxiv.org/abs/"+uid)
        a,b=row("1706.03762v2"),row("1706.03762v3")
        data=[a,b,dict(a,url=b["url"]),row("1706.03763v2")]
        self.assertEqual(arxiv_matches(data,"arXiv:1706.03762v2"),[a])
        self.assertEqual(arxiv_matches(data,"1706.03762"),[a,b])
        self.assertFalse(arxiv_matches(data,"1706.03762v7"))
        self.assertEqual(arxiv_matches([row("math/0309136v1")],"math/0309136"),[row("math/0309136v1")])

    def test_direct_identifier_does_not_render_external_links_from_metadata(self):
        item=dict(title="title\n`[click](https://invalid.example)",source="crossref",year="2015",
                  identifier="10.1234/test",url="https://invalid.example/")
        record=dict(rows=[item])
        reply=composer.identifier_reply("doi",item["identifier"],record)
        self.assertEqual(reply.count("`"),8)
        self.assertIn("[打开原始记录](https://doi.org/10.1234/test)",reply)
        self.assertIsNone(composer.identifier_reply("all","Deep learning",record))

    def test_chip_preserves_source_and_search_terms(self):
        for prefix, chips in (
            ("literature-searcher：", ["literature-searcher"]),
            ("sd-literature-searcher\u200b：", ["sd-literature-searcher"]),
            ("文献调研：", []), ("/literature-searcher ", []), ("", []),
        ):
            query = prefix + "查文献 doi：10.1234/AbC"
            stage, body = conversation.specify(query, chips)
            self.assertEqual(composer.lookup_command(query, stage, body), ("doi", "10.1234/AbC"))

    def test_no_implicit_public_query_for_notes(self):
        for query in ("如何使用查文献 doi：10.1234/a", "仅阅读项目文档", "查文献：a\n其他信息"):
            self.assertIsNone(composer.lookup_command(query, "literature", query))
        self.assertIsNone(composer.lookup_command("研究树：查文献：主题", "tree", "查文献：主题"))

    def test_exact_identifier_not_topic(self):
        self.assertEqual(exact_doi("DOI: HTTPS://DOI.ORG/10.1234/AbC"), "10.1234/AbC")
        rows = [dict(doi="10.1234/abc"), dict(identifier="123", url="https://doi.org/10.1234/ABC"),
                dict(doi="10.1234/abc", identifier="10.1234/ab"), dict(identifier="456")]
        self.assertEqual(doi_matches(rows, "10.1234/ABC"), rows[:2])
        for topic in ("papers about 10.1234/ABC", "10.1234/ABC and related work"):
            self.assertIs(doi_matches(rows, topic), rows)

    def test_desktop_filters_old_worker_before_limiting_or_saving(self):
        rows = [dict(identifier="10.1234/"+name, title=name, url="https://doi.org/10.1234/"+name)
                for name in ("wrong", "correct")]
        data = dict(structuredContent=dict(records=rows))
        papers = setup_sd.paper_records(data, "10.1234/CORRECT", "all", 1)
        self.assertEqual([row["title"] for row in papers["rows"]], ["correct"])
        self.assertEqual(setup_sd.paper_records(data, "10.1234/none", "all", 1)["rows"], [])

    def test_saved_paper_has_live_source_without_rewriting_earlier_report(self):
        from package.plugins.research import memory, lab
        paper = dict(title="Deep learning", identifier="10.1038/nature14539", source="crossref",
                     doi="10.1038/nature14539", url="https://doi.org/10.1038/nature14539")
        state = dict(mode="literature", active=0, branches=[dict(name="Topic",notes=[],
                     papers=dict(query=paper["doi"], source="doi", rows=[paper]))])
        lab.save(state, "a", "One paper")
        conversation.save_paper(state, 0)
        state["branches"][0].pop("papers")
        graph = memory.project(memory.snapshot(state))
        self.assertEqual([e[-1] for e in graph["edges"]].count("题录来源"), 1)
        self.assertNotIn("证据快照", [e[-1] for e in graph["edges"]])
        self.assertEqual(state["versions"][0]["sources"], [])
        state["branches"][0]["notes"].clear()
        self.assertNotIn("题录来源", str(memory.project(memory.snapshot(state))))
