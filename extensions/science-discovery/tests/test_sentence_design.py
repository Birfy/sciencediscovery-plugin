"""Exercise the native Evolve design dispatch, without invoking a network."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from package.plugins.research import composer, design, experiment, lab


class SentenceDesign(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.s = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
        self.goal = "优化求和算法，降低舍入误差，最多2次扩展"
        self.result = dict(contract="sum", baseline="def total(xs): return sum(xs)",
                           evaluator='import candidate\n# SCIENCE_AGENT_SHARDS SCIENCE_AGENT_RESULT mae',
                           metric="mae", direction="minimize", bounds=[0, 100])

    def test_intent(self):
        for text in ("帮我用 PUCT 优化函数", "使用OpenEvolve改进求和", "请用 evolve-design 设计积分实验"):
            self.assertTrue(composer.evolve_request(text))
        for text in ("优化函数", "用PUCT优化行不行？", "用PUCT优化是什么意思", "我想了解 Evolve", "不要启动实验"):
            self.assertFalse(composer.evolve_request(text))
        self.assertEqual(composer.flattened_entry("evolve-design帮我优化程序",self.s),"evolve-design")

    async def test_skill_supplies_design_workflow(self):
        pkg = design.__package__
        with (patch(pkg+".assist.session_model", AsyncMock(return_value="test")),
              patch(pkg+".assist.configured_model",return_value={}),
              patch(pkg+".runtime_client.model_answer",AsyncMock(return_value=dict(content=json.dumps(self.result)))) as model):
            for q, skills, alg in (("evolve-design"+self.goal,["evolve-design"],"puct"),
                                  ("/evolve-design --no-confirm --algorithm openevolve "+self.goal,[],"openevolve"),
                                  ("帮我用 OpenEvolve "+self.goal,["evolve-design"],"openevolve")):
                s = dict(mode="off", active=0, branches=[dict(name="Q", notes=[])])
                self.assertTrue(await experiment.message(s,q,skills,None))
                d=s["design"]
                self.assertEqual((d["status"],d["step"],d["rounds"],d["algorithm"]),("design",1,2,alg))
                self.assertFalse(d["auto"] or d.get("job"))
                prompt=model.await_args.args[1][0]["content"]
                self.assertIn("Evolve 实验设计",prompt)
                self.assertEqual(lab.digest(prompt.split("\n\nYou are the design stage")[0]),d["skillSha"])

    async def test_limits_and_ordinary_conversation(self):
        with patch.object(design,"generate",AsyncMock()) as generate:
            self.assertFalse(await experiment.message(self.s,self.goal,[],None))
            await experiment.message(self.s,"/evolve-design 优化求和，41次扩展",[],None)
            generate.assert_not_awaited()
            self.assertIn("40",self.s["design"]["error"])

    def test_spoken_search_budget(self):
        for text, n in (("最多跑一轮", 1), ("最多 1 轮", 1), ("最多一次扩展", 1),
                        ("运行两轮", 2), ("上限为 4 个候选", 4), ("跑十一轮搜索", 11),
                        ("扩展 二十一 次", 21), ("四十次扩展", 40), ("求解 10 轮比赛", 3),
                        ("最多两轮，搜索2次", 2)):
            with self.subTest(text=text):
                self.assertEqual(experiment.program_options(text, {})["rounds"], n)

    async def test_invalid_budget_no_request(self):
        with patch.object(design, "generate", AsyncMock()) as generate:
            for text in ("最多一轮，运行两轮", "跑四十一轮", "零次扩展", "搜索1到2次",
                         "扩展 1.5 次", "最多跑-1轮", "1–3次扩展"):
                with self.subTest(text=text):
                    await experiment.message(self.s, "/evolve-design 优化求和，"+text, [], None)
                    generate.assert_not_awaited()
                    self.assertIn("唯一", self.s["design"]["error"])

    def test_cost_questions_stay_local(self):
        from package.plugins.research import extension as ui
        for q in ("用 PUCT 优化函数会花多少钱", "用 OpenEvolve 优化求和要扣费吗？",
                  "用 PUCT 优化求和会消耗多少 token？", "用 PUCT 优化会收费吗？"):
            with self.subTest(q=q):
                self.assertFalse(composer.evolve_request(q))
                for skills in ([], ["evolve-design"]):
                    self.assertIn("没有创建", ui.entry_guide(self.s, q, skills))
        self.assertNotIn("design", self.s)

    def test_no_evaluator_material_in_candidate_prompt(self):
        from types import SimpleNamespace
        from package.plugins.research import programs
        from package.plugins.research.sciencediscovery_evolve.script_domain import script_domain
        task=dict(objective="Goal\nPRIVATE_CONTRACT",draft=dict(contract="PRIVATE_CONTRACT"),
                  metric="mae",direction="minimize",bounds=[0,1])
        self.assertEqual(programs.writer_goal(task),"Goal")
        parent=SimpleNamespace(code="def f(x): return x",metrics={},error="PRIVATE_FEEDBACK")
        for header in ('"""PRIVATE_DOC"""\n', ''):
            script=header+"def oracle(x): return 'PRIVATE_CODE'"
            domain=script_domain(scorecard=programs.card(task,script),script=script,
                                 statement=programs.writer_goal(task),capability=None)
            prompt=domain.prompt(parent)
            self.assertNotIn("PRIVATE",prompt)
            for v in ("def f(x)","mae","minimize","Goal"):
                self.assertIn(v,prompt)

    def test_question_or_request(self):
        from package.plugins.research import extension
        for q,names in (("用 PUCT 优化这个算法会自动运行吗？",[]),
                        ("evolve-design帮我优化求和，需要我准备清单吗？",["evolve-design"]),
                        ("请用 OpenEvolve 改进求和，先别执行。",[])):
            self.assertIn("没有创建",extension.entry_guide(self.s,q,names))
            self.assertNotIn("design",self.s)
        self.assertTrue(composer.evolve_request("用 PUCT 优化函数，不要执行网络请求"))

    async def test_missing_input_is_not_a_trial(self):
        pkg=design.__package__
        with (patch(pkg+".assist.session_model",AsyncMock(return_value="test")),
              patch(pkg+".assist.configured_model",return_value={}),
              patch(pkg+".runtime_client.model_answer",AsyncMock(side_effect=[
                  dict(content='{"missing":"需要真实观测"}'),dict(content=json.dumps(self.result))
              ])) as model):
            await experiment.message(self.s,"/evolve-design --algorithm openevolve "+self.goal,[],None)
            d=self.s["design"]
            self.assertIn("补充条件",d["error"])
            from package.plugins.research import extension as ui
            token = ui.checkpoint_token(d)
            run_id = d["id"]
            self.assertTrue(experiment.summary(d)["needsInput"])
            self.assertNotIn("job",d)
            self.assertFalse(await experiment.message(self.s,"确认并启动",[],None))
            self.assertTrue(await experiment.message(self.s,"补充条件：按数学定义计算",[],None))
            self.assertIn(self.goal,model.await_args.args[1][1]["content"])
            d=self.s["design"]
            self.assertEqual((d["algorithm"],d["rounds"],d["step"]),("openevolve",2,1))
            self.assertEqual(experiment.summary(d)["runId"],run_id)
            self.assertFalse(experiment.summary(d)["needsInput"])
            self.assertNotEqual(ui.checkpoint_token(d),token)
            self.assertFalse(d.get("auto") or d.get("job"))

    async def test_repeat_conditions_with_skill_keep_id_and_ignore_unauthorized_replies(self):
        from package.plugins.research import extension as ui
        pkg = design.__package__
        missing = dict(content='{"missing":"还缺少输入"}')
        with (patch(pkg+".assist.session_model",AsyncMock(return_value="test")),
              patch(pkg+".assist.configured_model",return_value={}),
              patch(pkg+".runtime_client.model_answer",AsyncMock(side_effect=[
                  missing, missing, TimeoutError(), dict(content=json.dumps(self.result))
              ])) as model):
            await experiment.message(self.s,"/evolve-design --algorithm openevolve "+self.goal,[],None)
            run = self.s["design"]["id"]
            self.assertIn("等待补充条件", str(ui.composer_controls(self.s)))
            self.assertNotIn("检查点 1/4", str(ui.composer_controls(self.s)))
            for question in ("补充条件：", "补充条件：需要我先确认吗？"):
                self.assertIn("未调用模型",ui.entry_guide(self.s,question,[]))
            self.s["active"]=1
            self.assertIn("未提交",ui.entry_guide(self.s,"补充条件：切换",[]))
            self.assertFalse(await experiment.message(self.s,"补充条件：切换",[],None))
            self.s["active"]=0
            self.assertEqual(model.await_count,1)
            q="evolve-design补充条件：只比较数值误差"
            self.assertEqual(composer.flattened_entry(q,self.s),"evolve-design")
            self.assertTrue(await experiment.message(self.s,q,["evolve-design"],None))
            self.assertEqual(self.s["design"]["id"],run)
            await experiment.message(self.s,"补充条件：超时",[],None)
            self.assertEqual(self.s["design"]["id"],run)
            self.assertNotIn("超时",self.s["design"]["missingGoal"])
            await experiment.message(self.s,"补充条件：按给定定义计算",[],None)
            final=self.s["design"]
            self.assertEqual((final["id"],final["algorithm"],final["rounds"]),(run,"openevolve",2))
            self.assertIn("只比较数值误差",final["objective"])
            self.assertNotIn("超时",final["objective"])
            self.assertFalse(final["auto"])
            self.assertNotIn("job",final)
            self.assertIn("未提交",ui.entry_guide(self.s,"补充条件：重复",[]))
            self.assertEqual(model.await_count,4)

    def test_explicit_node_target(self):
        from package.plugins.research import extension
        self.s["branches"][0].update(focus=2)
        for q,skills,index in [
            ("用 PUCT 验证当前节点",[],3),
            ("evolve-design验证节点 02：降低误差",["evolve-design"],2),
            ("/evolve-design --algorithm openevolve 检验研究树节点 #1",[],1),
            ("验证这个节点，优化耗时",[],3),
            ("自动验证节点 4",[],4),
        ]:
            self.assertEqual(experiment.node_target(self.s,q,skills)[0],index)
            self.assertIn("还没有",extension.entry_guide(self.s,q,skills))
        for text in ("验证节点 3 怎么用？","验证节点的假设是什么？","这个节点可靠吗","用 PUCT 验证当前节点会扣费吗？","验证节点 2：不要执行。"):
            self.assertIsNone(experiment.node_target(self.s,text,[]))
        self.assertEqual(composer.flattened_entry("evolve-design验证当前节点",self.s),"evolve-design")

    def tree(self):
        self.s.update(mode="tree")
        self.s["branches"][0].update(focus=0,research=dict(
            id="tree", version=1, nodes=[dict(id="root",hypothesis="root"),dict(id="second",hypothesis="hypothesis")]))
        return self.s["branches"][0]

    async def test_node_skill_maps_to_draft_and_keeps_existing_manifest(self):
        branch=self.tree()
        pkg=design.__package__
        with (patch(pkg+".assist.session_model",AsyncMock(return_value="test")),
              patch(pkg+".assist.configured_model",return_value={}),
              patch(pkg+".runtime_client.model_answer",AsyncMock(return_value=dict(content=json.dumps(self.result)))) as model,
              patch(pkg+".programs.load",AsyncMock(return_value=({"objective":"local","input":"test.json","rounds":1},[]))) as load):
            await experiment.message(self.s,"evolve-design用 OpenEvolve 验证节点 2：优化求和，2次扩展",["evolve-design"],None)
            d=self.s["design"]
            self.assertEqual((d["step"],d["algorithm"],d["rounds"],d["link"]["node"],branch["focus"]),(1,"openevolve",2,"second",1))
            self.assertIn("hypothesis",model.await_args.args[1][1]["content"])
            load.assert_not_awaited()
            await experiment.message(self.s,"/evolve-design --algorithm puct 验证节点 1：test.json",[],None)
            load.assert_awaited_once_with(None,"test.json")
            self.assertEqual(self.s["design"]["link"]["node"],"root")
            self.assertEqual(model.await_count,1)

    async def test_missing_node_cannot_transfer_to_new_tree(self):
        branch=self.tree()
        pkg=design.__package__
        with (patch(pkg+".assist.session_model",AsyncMock(return_value="test")),
              patch(pkg+".assist.configured_model",return_value={}),
              patch(pkg+".runtime_client.model_answer",AsyncMock(return_value=dict(content='{"missing":"missing data"}'))) as model):
            await experiment.message(self.s,"用 PUCT 验证节点 2",[],None)
            self.assertEqual(self.s["design"]["link"]["node"],"second")
            branch["research"]["id"]="different"
            await experiment.message(self.s,"补充条件：限于数学测试",[],None)
            self.assertIn("已变化",self.s["design"]["error"])
            self.assertEqual(model.await_count,1)
