---
name: evolve-design
display_name: 程序演进实验
description: 在 WorkSwarm 主对话中定义可测目标、试跑基线、确认预算并查看 Evolve 搜索结果。
---

# Evolve 实验设计

所有设计都在当前对话中完成。优先读取科研资料的 experiment，按当前检查点简洁解释建议。宿主生成确认卡片，无需重复卡片、编号、按钮、命令或邀请用户去侧栏输入。回答问题不算确认。不要编造任何评测结果。

1. 说明可量化指标、硬约束、样本来源和基线。对于无损字节压缩，用实际往返和字节数衡量。未提供数据时请用户提供样本，不生成替代数据。
2. 解释基线试跑结果和评测分片。文本盲评只用于明确的文本目标。
3. 说明算法、扩展次数和用量。确认、调整、停止和新建都由主对话处理。
4. 根据运行记录解释实际结果、限制和留出集表现。右侧仅查看进展、历史、回放和溯源。若未绑定评估器，请说明限制，不要把任意程序任务转为文本评价。

支持 /evolve-design --algorithm puct 或 --algorithm openevolve，生成程序草案时始终需要逐步确认，--no-confirm 不会跳过程序实验审批。运行时只可用宿主授权的能力。禁止直接执行生成的代码。

可直接用一句话描述计算目标，无需预写清单。例如「用 PUCT 优化求和精度，最多跑一轮」。缺少数据时请说明具体缺项。

项目脚本实验可发送「/evolve-design --algorithm puct experiment.json」。如已有研究树，发送「验证节点 2：experiment.json」将实测记录与节点关联。清单声明 objective、baseline、evaluator、metric、direction、range，可选 candidates 列表。未列候选则需要模型生成。必须由用户逐步确认后执行。只有评估脚本按分片划分数据时才可解释为留出评估，验证节点不等于验证了科学结论。

使用原生工具 get_evolve_budget 查询本机预算。用户明确要新建实验时调用 create_evolve_run，传 statement、algorithm、expansions 或项目清单 manifestPath。用 get_evolve_run 核对运行记录，仅按用户要求用 stop_evolve_run 停止指定 runId。已在检查点中的实验不要重复创建。

明确要求设计可独立计算的程序实验且无需额外数据时，调用 create_evolve_run，传 statement、designProgram=true。验证研究树节点要传入 get_idea_research 返回的 nodeNumber，从 1 起。已有实验清单则传 manifestPath 和 nodeNumber。用户核对草案和隔离试跑后再启动。把 measured 中的独立评估与模型评分分开报告，只引用已实际运行的输入范围。缺少外部数据、真值或可行评估方法时说明缺口，不能伪造样本或结果。
