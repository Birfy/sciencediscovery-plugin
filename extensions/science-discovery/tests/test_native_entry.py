import unittest
from types import SimpleNamespace
from jiuwenswarm.extensions_v2.webui.schema import validate_root
from package.plugins.research import extension as ui, memory


class NativeEntry(unittest.TestCase):
    def setUp(self):
        self.state = ui.unpack(SimpleNamespace(exists=False))

    def test_linked_board_surfaces_manifest_goal_before_long_hypothesis(self):
        hypothesis = "非常长的假设" * 100
        for sep in (" · ", "\n"):
            d = dict(objective=hypothesis + sep + "测量分组误差",
                     link=dict(number=9, hypothesis=hypothesis))
            heading = str(ui.experiment_heading(d))
            self.assertIn("研究树 · 节点 9", heading)
            self.assertLess(heading.index("测量分组误差"), heading.index("非常长"))
            self.assertNotIn(hypothesis, heading)
            self.assertEqual(d["objective"], hypothesis + sep + "测量分组误差")
        self.assertIn("普通实验", str(ui.experiment_heading(dict(objective="普通实验"))))

    def test_saved_study_hint_matches_actions_on_upgrade(self):
        self.state.update(shelf=dict(items=[dict(title="A", token="a", info="v1")]),
                          carry_note="选择要接续的研究。")
        empty = str(ui.saved_studies(self.state))
        self.assertIn("恢复研究", empty)
        self.assertIn("不会自动运行", empty)
        self.assertNotIn("接续", empty)
        self.state["branches"][0]["name"] = "B"
        full = str(ui.saved_studies(self.state))
        self.assertIn("新建任务", full)
        self.assertNotIn("carry_load_", full)
        self.assertIn("保存进度", full)
        for q in ("恢复研究 1", "接续研究 1"):
            self.assertEqual(ui.continuity.parse(q), "load:1")
        self.assertIsNone(ui.continuity.parse("恢复研究 11"))
        self.state["carry_note"] = "保存失败"
        self.assertIn("保存失败", str(ui.saved_studies(self.state)))

    def test_scorecard_hash_is_labeled_separately_from_result(self):
        tool = dict(name="mcp_sdresearch_evolve_run", id="abc", sha="aaa")
        self.assertIn("实验编号 abc · 评分规则 aaa", ui.tool_trace_label(tool))
        self.assertEqual(ui.tool_trace_label(dict(name="read", sha="x")), "read · x")

    def test_resources_show_actual_expert_state_not_historical_import_counts(self):
        rows = [
            dict(id="sd-a", installed=True),
            dict(id="a", installed=False, displayName={"zh":"未安装的自定义专家"}),
            dict(id="sd-b", installed=True),
            dict(id="sd-other", installed=True),
        ]
        status = ui.setup_sd.expert_status(rows, ["sd-a", "sd-b", "sd-c"])
        self.assertEqual(status, dict(installed=1, pending=["未安装的自定义专家"], missing=["sd-c"]))
        self.state["page"] = "tools"
        no_data = str(ui.view(ui.PANEL, self.state))
        self.assertIn("暂时无法读取专家状态", no_data)
        self.assertNotIn("已安装 0 项", no_data)
        self.state["_expert_status"] = status
        detail = str(ui.view(ui.PANEL, self.state))
        self.assertIn("已安装 1 项，待安装 1 项", detail)
        self.assertIn("未安装的自定义专家", detail)
        self.assertIn("未找到 1 份模板", detail)

    def test_only_propose_workable_parallelism(self):
        from package.plugins.research import programs
        for rounds in range(1, 41):
            hint = programs.worker_hint(rounds, 1)
            if hint:
                workers = int(hint.split("并行 ")[1].split("」")[0])
                self.assertEqual(programs.parallelism(rounds, workers), workers)
        self.assertFalse(programs.worker_hint(4, 1))
        self.assertIn("并行 2", programs.worker_hint(8, 1))
        self.assertIn("并行 1", programs.worker_hint(8, 2))

    def test_graph_links_an_experiment_only_to_its_actual_node(self):
        self.state["branches"][0]["research"] = dict(id="tree", nodes=[
            dict(id="8", hypothesis="Long context", kind="candidate")])
        anchor = dict(tree="tree", node="8", hypothesis="Long context")
        self.state["design"] = dict(step=3, status="design", id="d", ix=0,
            link=anchor, objective="Long context · Measure error", draft="not for display")
        data = memory.snapshot(self.state)
        self.assertNotIn("not for display", str(data))
        self.assertEqual(data["design"]["objective"], "Measure error")
        link = ["htree-8", "draft-d", "关联实验"]
        self.assertIn(link, memory.project(data)["edges"])
        anchor["tree"] = "other"
        self.assertNotIn(link, memory.project(memory.snapshot(self.state))["edges"])
        self.state["design"]["status"] = "done"
        self.assertNotIn("draft-d", str(memory.project(memory.snapshot(self.state))))

    def test_replay_distinguishes_attempts_from_repeated_program_bodies(self):
        from package.plugins.research import lab, search_service
        def program(i, code):
            return dict(index=i, text=code, parent=0 if i else None, score=1.)
        source = "def f(): return 1"
        nodes = [program(0, source), program(1, '"intro"\n\n' + source),
                 program(2, 'def f(): return 2'), program(3, "def f(): return 2"),
                 program(4, "def f(): return 'x'"), program(5, "def f(): return 'y'")]
        job = dict(index=0, id="r", winner=0, objective="H · Compute error",
                   link=dict(number=7, hypothesis="H"), version=3, method="puct",
                   metric="mae", direction="minimize", nodes=nodes)
        self.assertEqual(lab.repeated_programs(job), {1:0, 3:2})
        self.assertEqual(lab.repeated_programs(dict(job, holdout={})), {})
        run = search_service.replay(dict(method="puct", judged=[job]))
        self.assertEqual(run["displayGoal"], "Compute error")
        self.assertEqual(run["sourceNode"], 7)
        self.assertEqual(run["items"][1]["repeatOf"], 0)
        self.assertEqual(len(run["items"]), len(nodes))
        self.assertNotIn("repeatOf", nodes[1])
        self.assertEqual(nodes[1]["text"], '"intro"\n\n' + source)
        self.assertIn("v3 · PUCT · 节点 7", str(ui.experiment_history_row(job)))

    def test_experiment_graph_describes_real_test_only(self):
        job = dict(id="r", method="open", objective="H · Predict", nodes=[], metric="mae",
                   link=dict(tree="r",node="4",number=5,hypothesis="H"))
        version = dict(id=1, branch=0, path=["root"], text="Test", time="now", sha="hash",
                       sources=[], judgment=job)
        self.state["versions"]=[version]
        def output():
            return next(n for n in memory.project(memory.snapshot(self.state))["nodes"] if n["key"]=="v1")
        self.assertNotIn("measurement", output())
        job["test"]=[2,1]
        node=output()
        self.assertEqual(node["experiment"],"OpenEvolve · 节点 5")
        self.assertEqual(node["goal"],"Predict")
        self.assertIn("2 → 1",node["measurement"])

    def test_graph_run_is_bound_to_frozen_files_and_matching_receipt(self):
        def result(i, provider):
            job = dict(id=str(i), method="puct", provider=provider, scorecard="hash",
                       files={"cars.csv": str(i)*64, "unknown": None}, winner=0, metric="mae",
                       nodes=[dict(index=0, sha="a"*64, score=0.5, gateValue=1.0)])
            tool = dict(name="mcp_sdresearch_evolve_run", id=str(i), sha="hash")
            return dict(id=i, branch=0, path=["root"], text="x", time="now", sha="hash",
                        sources=[], tools=[tool], judgment=job, model="项目候选" if i==1 else "model-A")
        versions = [result(1,"project"),result(2,"model")]
        self.state["versions"]=versions
        g=memory.project(memory.snapshot(self.state))
        self.assertEqual([n["title"] for n in g["nodes"] if n["kind"]=="模型"], ["model-A"])
        self.assertIn(["run-2","mmodel-A","模型"],g["edges"])
        inputs=[n for n in g["nodes"] if n["kind"]=="输入文件"]
        self.assertEqual(len(inputs),2)
        for i,node in enumerate(inputs,1):
            self.assertIn(str(i)*64,node["detail"])
            self.assertIn([node["key"],"run-"+str(i),"登记输入"],g["edges"])
            self.assertIn(["run-"+str(i),"v"+str(i),"生成"],g["edges"])
        self.assertIn("基线 · mae 1",str(g["nodes"]))
        versions[0]["tools"][0]["sha"]="different"
        versions[1]["tools"][0]["id"]="wrong-run"
        self.assertNotIn("登记输入",str(memory.project(self.state)))

    def test_graph_local_codec_uses_sample_digest_without_model(self):
        job=dict(id="c",method="open",provider="local",sample="text.txt",holdout={},
                 probe=dict(sha="a"*64),nodes=[],scorecard="hash",calls=0)
        self.state["versions"]=[dict(id=1,branch=0,path=["root"],text="x",time="now",
            sha="hash",sources=[],judgment=job,model="本地参数搜索",
            tools=[dict(name="mcp_sdresearch_evolve_run",id="c",sha="hash")])]
        g=memory.project(self.state)
        self.assertFalse(any(n["kind"]=="模型" for n in g["nodes"]))
        self.assertTrue(any(n["title"]=="text.txt" and "a"*64 in n["detail"] for n in g["nodes"]))

    def test_idle_slot_stays_empty_even_for_a_legacy_picker(self):
        for picker in (None, "choose", "phases", "carry"):
            self.state["picker"] = picker
            self.assertFalse(ui.composer_controls(self.state).children)
        self.state.pop("picker")
        panel = str(ui.view(ui.PANEL, self.state))
        for name in ("程序演进实验", "研究思路树", "已保存的研究"):
            self.assertIn(name, panel)

    def test_all_modes_have_valid_native_controls_before_first_task(self):
        for mode in ui.MODES:
            ui.update(self.state, "pick_" + mode, None)
            for picker in (None, "carry"):
                self.state["picker"] = picker
                for slot in (ui.BAR, ui.PANEL):
                    with self.subTest(mode=mode, picker=picker, slot=slot):
                        self.assertTrue(validate_root(ui.view(slot, self.state)).ok)

    def test_graph_includes_unpublished_work_and_omits_draft_code(self):
        b = self.state["branches"][0]
        b["papers"] = {"rows": [dict(identifier="42", title="Paper", url="https://example.org")]}
        b["research"] = dict(id="r", nodes=[
            dict(id="top", hypothesis="A", kind="direction"),
            dict(id="child", hypothesis="B", parentId="top"),
        ])
        self.state["design"] = dict(id="d", objective="Test", ix=0, step=1,
                                    status="design", draft="private code")
        data = memory.snapshot(self.state)
        self.assertNotIn("private code", str(data))
        g = memory.project(data)
        self.assertIn(["hr-top", "hr-child", "展开"], g["edges"])
        self.assertIn(["b0", "draft-d", "实验设计"], g["edges"])
        self.assertEqual(len([x for x in g["edges"] if x[-1] == "检索到"]), 1)
        self.state["design"]["status"] = "done"
        self.assertNotIn("draft-d", str(memory.project(memory.snapshot(self.state))))

    def test_flattened_skill_prefix_can_only_request_a_design(self):
        from package.plugins.research import composer, experiment
        for message in ("idea-tree-team是什么？", "idea-tree-team", "evolve-design --no-confirm",
                        "evolve-design：--no-confirm 改写内容", "提及evolve-design改写文本",
                        "evolve-design怎么用", "evolve-design确认并启动"):
            self.assertIsNone(composer.flattened_entry(message, self.state))
        for message in ("evolve-design改写摘要|原稿", "evolve-design：优化计算步骤"):
            name = composer.flattened_entry(message, self.state)
            self.assertEqual(name, "evolve-design")
            self.assertEqual(experiment.command(message, [name])[1], {})
        self.assertEqual(composer.flattened_entry("idea-tree-team比较两种方法", self.state),
                         "idea-tree-team")
        self.state["design"] = {"status": "design", "step": 2}
        self.assertIsNone(composer.flattened_entry("evolve-design改写摘要", self.state))

    def test_graph_setting_is_account_scoped_and_not_in_saved_studies(self):
        from package.plugins.research import continuity
        ctx = SimpleNamespace(metadata={"user_id": "a"}, session_id="one")
        ops = SimpleNamespace(session_context=ctx)
        pref = ui.graph_setting(ops)
        self.assertEqual(pref.scope, "application")
        ctx.session_id = "two"
        self.assertEqual(pref.key, ui.graph_setting(ops).key)
        ctx.metadata["user_id"] = "b"
        self.assertNotEqual(pref.key, ui.graph_setting(ops).key)
        self.assertNotIn("_graph_off", continuity.KEEP)

    def test_graph_setting_hides_check_when_off(self):
        self.state.update(page="tools", _graph_result=ui.text("probe verdict"))
        for disabled in (True, False):
            self.state["_graph_off"] = disabled
            panel = ui.view(ui.PANEL, self.state)
            self.assertTrue(validate_root(panel).ok)
            self.assertEqual("probe verdict" in str(panel), not disabled)
            self.assertEqual("graph_enable" in str(panel), disabled)
            self.assertEqual("graph_probe" in str(panel), not disabled)

    def test_registered_topic_has_one_compact_launch_row_and_accurate_board(self):
        from package.plugins.research import conversation
        s = self.state
        conversation.prepare(s, "研究树：日影与太阳高度有何关系？请只登记课题。", [])
        bar = ui.composer_controls(s)
        panel = ui.view(ui.PANEL, s)
        self.assertTrue(validate_root(bar).ok and validate_root(panel).ok)
        self.assertNotIn("日影", str(bar))
        self.assertIn("it_once_" + ui.study_token(s), str(bar))
        self.assertIn("待启动", str(panel))
        self.assertNotIn("选择技能", str(panel))
        self.assertIn("日影", str(panel))
        ui.update(s, "pick_off", None)
        self.assertFalse(ui.composer_controls(s).children)
        self.assertNotIn("待启动", str(ui.view(ui.PANEL, s)))

    def test_tree_sources_use_frozen_citations_only(self):
        from package.plugins.research import ideas, conversation
        s = self.state
        b = s["branches"][0]
        paper = dict(identifier="10.1234/saved", url="https://doi.org/10.1234/saved",
                     title="Saved record", source="crossref")
        b['papers'] = dict(rows=[paper])
        conversation.save_paper(s, 0)
        conversation.prepare(s, "研究树：问题？请只登记课题。", [])
        r = b["research"] = ideas.start(ideas.plan(s), "test")
        b["notes"].clear()
        b["papers"] = dict(rows=[dict(paper, identifier="2", title="Later record")])
        graph = memory.project(memory.snapshot(s))
        record = next(n for n in graph["nodes"] if n["title"]=="Saved record")
        self.assertEqual([x for x in graph["edges"] if x[-1]=="研究材料"],
                         [[record["key"], "h"+r["id"]+"-ROOT", "研究材料"]])
        for unavailable in ("", "not json", "[]", '{"citations":null}'):
            r["materials"] = unavailable
            self.assertNotIn("研究材料", str(memory.project(memory.snapshot(s))))

    def test_early_stop_distinguishes_completed_rounds_from_requested_rounds(self):
        from package.plugins.research import ideas
        r = dict(status="completed", reason="No new legal candidate fits the remaining tree limits",
                 round=1, settings={"maxRounds":2}, version=2)
        self.assertIn("节点数", ideas.early_stop(r))
        self.assertIn("v2", ideas.early_stop(r))
        for status in ("paused", "ended", "interrupted"):
            self.assertFalse(ideas.early_stop(dict(r, status=status)))
        self.assertFalse(ideas.early_stop(dict(r, round=2)))
        self.assertNotIn("private", ideas.early_stop(dict(r, reason="private model text")))
