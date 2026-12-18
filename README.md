# sciencediscovery-plugin

| 目录 | 类型 | 适用版本 |
| --- | --- | --- |
| [ScienceDiscovery 科研工作区](extensions/science-discovery/) | 系统插件，集成主会话、研究树、Evolve、成果与预览 | WorkSwarm 0.2.11.beta1 |
| [文献调研](plugins/literature-review/) | Agent 插件，提供四个文献技能 | JiuwenSwarm v0.2.10 |

## 构建 ScienceDiscovery 系统插件

```bash
cd extensions/science-discovery
python3 build.py
```

在 WorkSwarm 的扩展页上传生成的 `ScienceDiscovery-<版本>.zip`。macOS 14+ 可用 `build_offline.py` 构建内置 Python 和科学计算库的系统插件，分别提供 Apple Silicon 与 Intel 版。安装方法、运行限制及验证步骤见[系统插件说明](extensions/science-discovery/README.md)。

## 文献调研插件

插件包在 `plugins/literature-review/`，按 openJiuwen-ai/agent-plugin 的 plugin 规范组织。里面有三个从 openJiuwen-ai/sciencediscovery 原样拷贝的技能，以及一个只负责串联它们的 `literature-review` 技能：

- `literature-searcher`：通过当前会话里的文献 MCP 检索并去重，产出 `literature_sources.json`。
- `evidence-extractor`：从文献包抽取带引用的证据，产出 `evidence_items.json`。
- `report-writer`：根据给定的领域总结写报告。
- `literature-review`：单 Agent 下按上面的顺序执行。证据抽取之后，只用证据包写一份知识总结，交给 `report-writer`。

来源提交记录在 `SOURCES.lock.json`。从 ScienceDiscovery 检出同步：

```bash
python3 scripts/sync_from_sd.py /path/to/sciencediscovery
```

## 试点前提

文献检索只走会话里已启用的文献 MCP。这个插件依赖 ScienceDiscovery 的 biomed 连接器（PubMed、arXiv、Europe PMC），连接器不打进插件包，也不另做一套插件。试点时把 biomed 连接器一起装到 JiuwenSwarm v0.2.10。会话里如果仍然没有文献 MCP，检索会停下来并报告缺口。

原生 v0.2.10 上有两处宿主缺口，不记为试点失败：`report-writer` 在需要溯源时要求使用 graph identities；在要求时会调用 `declare_artifact`。如果只能把报告落成普通文件，或拿不到 graph identities，就按宿主缺口记录。

验收分两层：先看能否产出去重后的 `literature_sources.json`，再看能否交出带引用的报告。对照任务用 DRB-59。
