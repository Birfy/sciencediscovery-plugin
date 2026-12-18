"""Graph presentation must not promote tentative scores or rewrite relations."""
import unittest

from package.plugins.research import memory


class ReviewOverview(unittest.TestCase):
    def graph(self, status, score):
        study = dict(id="trial", template={"assessors": [{"id": "a"}, {"id": "b"}]}, nodes=[
            dict(id="ROOT", hypothesis="direction", kind="direction"),
            dict(id="N", hypothesis="x</script><svg>", parentId="ROOT", kind="candidate",
                 stages={"design": {}, "a": {"score": 4}}, status=status, score=score)
        ])
        return memory.project(dict(branches=[dict(name="topic", research=study, notes=[])]))

    def test_first_level_edges_and_reviews(self):
        graph = self.graph("running", 6)
        self.assertEqual(graph["edges"], [["b0","htrial-ROOT","研究树"],["htrial-ROOT","htrial-N","展开"]])
        n = graph["nodes"][-1]
        self.assertEqual([x.get("treeNumber") for x in graph["nodes"]], [None,1,2])
        self.assertEqual((n["reviews"],n["reviewTotal"]), (1,2))
        self.assertNotIn("reviewScore", n)
        self.assertNotIn("x</script><svg>", memory.html({}, graph))

    def test_completed_scores_only(self):
        for score in (True, None, "5", -1, 11, float("nan")):
            self.assertNotIn("reviewScore", self.graph("done",score)["nodes"][-1])
        self.assertEqual(self.graph("done",7.6)["nodes"][-1]["reviewScore"],7.6)


class GraphPublication(unittest.IsolatedAsyncioTestCase):
    async def test_revision_url_only_contains_the_resource_handle(self):
        import json
        from types import SimpleNamespace
        from unittest.mock import AsyncMock, patch
        from package.plugins.research import diagram
        state = dict(reader="@memory", active=2, idea_live=dict(token="private"))
        chart = dict(nodes=[dict(key="b0", title="</script>中文\u2028注释")], edges=[])
        value = memory.presentation(state,chart)
        shell = "/extension-assets/A/graph/memory.html"
        ops = SimpleNamespace(ui=SimpleNamespace(asset_url=AsyncMock(return_value=shell)))
        key = "a"*43
        with patch.object(diagram, "publish_html", new_callable=AsyncMock) as store:
            store.return_value = ("/index.html",key)
            self.assertEqual(await memory.publish(ops,value),(shell+"#"+key,key))
        ops.ui.asset_url.assert_awaited_once_with("memory.html")
        script = store.await_args.args[2]["sd-memory-data.js"]
        self.assertNotIn("private",script)
        self.assertNotIn("</script>",script)
        self.assertEqual(json.loads(json.loads(script[len("receiveGraph("):-2])),
                         dict(chart,scope=["@memory",2],studying=True))
